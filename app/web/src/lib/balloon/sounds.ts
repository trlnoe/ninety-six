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

export const sounds = {
  shot: () => tone(1500, 300, 0.09, "triangle", 0.12),
  /** Rises with every right answer in a row. */
  right: (combo: number) => tone(500 + combo * 35, 1100 + combo * 60, 0.1),
  missed: () => tone(210, 80, 0.22, "sawtooth", 0.12),
  praise: () => {
    tone(523, 540, 0.12, "triangle", 0.15, 0.05);
    tone(784, 800, 0.25, "triangle", 0.15, 0.17);
  },
  won: () => [520, 660, 780].forEach((f, i) => tone(f, f * 1.5, 0.25, "sine", 0.2, i * 0.15)),
  lost: () => [400, 330, 260].forEach((f, i) => tone(f, f * 0.9, 0.25, "triangle", 0.15, i * 0.18)),
};
