/**
 * Reliable playback with the browser's speechSynthesis.
 *
 * Hardened against its known bugs:
 * - voices not loaded on first call (could read English with a Vietnamese voice)
 * - Chrome silently dropping speak() right after cancel()
 * - Chrome garbage-collecting utterances, so `onend` never fires
 * - the engine getting stuck in "paused" after a tab switch
 * - `onend` never firing at all -> a watchdog timer always settles the promise
 * - iOS/Safari blocking speech until the first user gesture (see unlockAudio)
 *
 * Every play resolves exactly once, so sequences (role-play, "play all") never hang.
 */

const PREFERRED_VOICES = [
  /Microsoft (Aria|Jenny|Guy|Ava|Andrew|Emma|Brian).*Natural/i,
  /Google US English/i,
  /Samantha/i,
  /Alex/i,
  /Microsoft (Zira|David|Mark)/i,
];

let voicesReady: Promise<SpeechSynthesisVoice[]> | null = null;
let current: { finish: () => void } | null = null;
// Chrome garbage-collects utterances nothing references, and then never fires onend.
const liveUtterances = new Set<SpeechSynthesisUtterance>();

function supported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function getVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!voicesReady) {
    voicesReady = new Promise((resolve) => {
      const synth = window.speechSynthesis;
      const now = synth.getVoices();
      if (now.length) return resolve(now);
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        const list = synth.getVoices();
        // Some browsers report nothing until later: allow a retry next time.
        if (!list.length) voicesReady = null;
        resolve(list);
      };
      synth.addEventListener("voiceschanged", finish, { once: true });
      setTimeout(finish, 1500);
    });
  }
  return voicesReady;
}

function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const us = voices.filter((v) => v.lang.replace("_", "-").toLowerCase() === "en-us");
  for (const re of PREFERRED_VOICES) {
    const v = us.find((x) => re.test(x.name));
    if (v) return v;
  }
  return us.find((v) => v.localService) ?? us[0] ?? voices.find((v) => v.lang.toLowerCase().startsWith("en"));
}

/** Something is being read aloud, or is about to be. */
export const isSpeaking = (): boolean => current !== null;

/** Stop whatever is being spoken and settle its promise. */
export function stopAudio(): void {
  const c = current;
  current = null;
  if (supported()) window.speechSynthesis.cancel();
  c?.finish();
}

/** Speak `text`; resolves when finished, failed, or timed out. Interrupts anything playing. */
export function playText(text: string, rate = 1): Promise<void> {
  if (!supported() || !text.trim()) return Promise.resolve();
  stopAudio();
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(text);
    let settled = false;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      if (settled) return;
      settled = true;
      if (watchdog) clearTimeout(watchdog);
      liveUtterances.delete(u);
      if (current === entry) current = null;
      resolve();
    };
    const entry = { finish: done };
    current = entry;

    getVoices().then((voices) => {
      if (settled) return;
      u.lang = "en-US";
      u.rate = rate;
      const v = pickVoice(voices);
      if (v) u.voice = v;
      u.onend = done;
      u.onerror = done;
      liveUtterances.add(u);
      // speak() right after cancel() is silently dropped by Chrome: give it a tick.
      setTimeout(() => {
        if (settled) return;
        if (synth.paused) synth.resume();
        synth.speak(u);
        // Speech runs ~150 words/min (400 ms/word) at rate 1; allow a little more, in case
        // onend never comes. Long enough not to cut real speech short.
        const words = text.split(/\s+/).length;
        watchdog = setTimeout(done, 1500 + (words * 420) / rate);
      }, 60);
    });
  });
}

/** Speak texts one after another; returns a cancel function. */
export function playSequence(
  texts: string[],
  { rate = 1, onLine, onDone }: { rate?: number; onLine?: (i: number) => void; onDone?: () => void } = {},
): () => void {
  let cancelled = false;
  (async () => {
    for (let i = 0; i < texts.length; i++) {
      if (cancelled) return;
      onLine?.(i);
      await playText(texts[i], rate);
      // A short gap between turns sounds like a real conversation.
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!cancelled) onDone?.();
  })();
  return () => {
    cancelled = true;
    stopAudio();
  };
}

/**
 * iOS/Safari only allow speech after a user gesture. Called once on the first tap, so
 * later automatic speech (role-play partner lines, listening quiz) is allowed.
 */
export function unlockAudio(): void {
  if (!supported()) return;
  getVoices();
  const warm = new SpeechSynthesisUtterance(" ");
  warm.volume = 0;
  window.speechSynthesis.speak(warm);
}
