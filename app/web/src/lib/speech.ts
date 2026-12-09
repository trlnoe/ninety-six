/** Speech helpers: playback (via lib/audio) + Web Speech API transcript matching. */

import { playSequence, playText } from "./audio";

/** Speak English text (US voice). Fire-and-forget; see lib/audio for the hardening. */
export function speakEnglish(text: string, rate = 0.95): void {
  void playText(text, rate);
}

export function extractMatchedWordIds(
  transcript: string,
  words: { id: string; lemma: string; inflections: string[] }[]
): string[] {
  const normalized = transcript.toLowerCase();
  const tokens = new Set(normalized.match(/[a-z']+/g) ?? []);
  const matched: string[] = [];
  for (const w of words) {
    const forms = [w.lemma.toLowerCase(), ...w.inflections.map((i) => i.toLowerCase())];
    if (forms.some((f) => tokens.has(f) || (f.includes(" ") && normalized.includes(f)))) {
      matched.push(w.id);
    }
  }
  return matched;
}

export function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      return u.pathname.slice(1) || null;
    }
    if (u.hostname.includes("youtube.com")) {
      return u.searchParams.get("v");
    }
  } catch {
    return null;
  }
  return null;
}

/** Speak lines one after another; `onLine(i)` fires as each starts, `onDone` at the end. */
export function speakSequence(
  texts: string[],
  { rate = 0.95, onLine, onDone }: { rate?: number; onLine?: (i: number) => void; onDone?: () => void } = {}
): () => void {
  return playSequence(texts, { rate, onLine, onDone });
}

/** Speak once and resolve when finished. Always resolves, even if audio fails. */
export function speakAndWait(text: string, rate = 0.95): Promise<void> {
  return playText(text, rate);
}
