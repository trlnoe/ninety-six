/** The Balloon Game's sound effects, made with Web Audio: no files to download. */

let ctx: AudioContext | null = null;

function tone(from: number, to: number, seconds: number, type: OscillatorType = "sine", volume = 0.2, delay = 0) {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  const start = ctx.currentTime + delay;
  const pitch = ctx.createOscillator();
  const gain = ctx.createGain();
  pitch.type = type;
  pitch.frequency.setValueAtTime(from, start);
  pitch.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  pitch.connect(gain).connect(ctx.destination);
  pitch.start(start);
  pitch.stop(start + seconds + 0.02);
}

/** Cut off whatever is still sounding or about to. */
export function hush() {
  void ctx?.close();
  ctx = null;
}

export const sounds = {
  shot: () => tone(1500, 300, 0.09, "triangle", 0.12),
  /** Rises with every right answer in a row. */
  right: (combo: number) => tone(500 + combo * 35, 1100 + combo * 60, 0.1),
  missed: () => tone(210, 80, 0.22, "sawtooth", 0.12),
  praise: () => {
    tone(523, 540, 0.12, "triangle", 0.15, 0.05);
    tone(784, 800, 0.25, "triangle", 0.15, 0.17);
  },
  coins: () => [0, 1, 2, 3].forEach((i) => tone(1300 + i * 180, 1700 + i * 180, 0.09, "sine", 0.1, 0.4 + i * 0.08)),
  diamondDue: () => tone(800, 1500, 0.3, "triangle", 0.18, 0.1),
  diamond: () => tone(900, 1800, 0.25),
  heart: () => tone(500, 1000, 0.25),
  bought: () => tone(600, 1200, 0.2, "triangle"),
  /** Swelling up, then the air escaping. */
  pig: () => {
    tone(180, 900, 0.65, "triangle", 0.12);
    tone(420, 60, 1.3, "sawtooth", 0.1, 0.7);
  },
  duck: () => {
    tone(430, 330, 0.1, "square", 0.06);
    tone(430, 300, 0.12, "square", 0.06, 0.13);
    [660, 830, 990].forEach((f, i) => tone(f, f * 1.02, 0.2, "sine", 0.1, 0.3 + i * 0.1));
  },
  /** Clucks, then the chick cheeps. */
  chicken: () => {
    tone(700, 1000, 0.08, "square", 0.05);
    tone(900, 600, 0.14, "square", 0.05, 0.09);
    [2100, 2500, 2200].forEach((f, i) => tone(f, f * 1.25, 0.07, "sine", 0.1, 1.05 + i * 0.13));
  },
  /** Sentence Battle: the Monster bites, and the clock's last seconds. */
  chomp: () => [0, 0.16].forEach((d) => tone(320, 110, 0.1, "square", 0.14, d)),
  tick: () => tone(1250, 1250, 0.035, "square", 0.05),
  won: () => [520, 660, 780].forEach((f, i) => tone(f, f * 1.5, 0.25, "sine", 0.2, i * 0.15)),
  lost: () => [400, 330, 260].forEach((f, i) => tone(f, f * 0.9, 0.25, "triangle", 0.15, i * 0.18)),
};
