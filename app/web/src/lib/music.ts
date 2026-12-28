/**
 * The Games' background music: our own short tunes, played with Web Audio, so there are no files to download
 * and no one else's music. It has its own audio context, apart from the sound effects', and goes quiet while
 * English is being read aloud, so the learner always hears the words.
 */

import { isSpeaking } from "./audio";

export type Tune = "balloon" | "worm" | "zombie";

interface Song {
  bpm: number;
  /**
   * Eighth notes, two beats at a time ("|" between): a note such as C5 or G#4, "-" holds the last one,
   * "." is a rest.
   */
  melody: string;
  /** One chord root for every two beats, played as a bouncing bass. */
  roots: string;
  lead: OscillatorType;
}

// Bouncy and bright, in C major.
const BALLOON: Song = {
  bpm: 138,
  melody: `C5 E5 G5 E5 | A5 G5 E5 . | F5 A5 C6 A5 | G5 - . . | E5 G5 C6 G5 | A5 C6 D6 C6 | B5 G5 D5 F5 | E5 - C5 . |
           F5 - A5 - | G5 E5 C5 . | D5 F5 A5 F5 | G5 - . . | F5 A5 C6 A5 | G5 E5 C5 E5 | D5 G5 B5 D6 | C6 - . .`,
  roots: "C A F G C F G C F C D G F C G C",
  lead: "square",
};

// An adventure in A minor, for the worm.
const WORM: Song = {
  bpm: 126,
  melody: `A4 . C5 E5 | D5 C5 A4 . | F4 A4 C5 F5 | E5 - . . | E5 . G5 E5 | D5 B4 G4 B4 | A4 C5 E5 A5 | G#5 - E5 . |
           A5 G5 E5 C5 | D5 E5 A4 . | F5 E5 C5 A4 | C5 - . . | G5 F5 E5 D5 | B4 . G4 . | A4 E5 A5 E5 | G#5 E5 B4 E5`,
  roots: "A F C G A F G E A D F C G G A E",
  lead: "square",
};

// Creeping and a little spooky, in D minor, for the zombie.
const ZOMBIE: Song = {
  bpm: 112,
  melody: `D5 . F5 . | A5 G#5 A5 . | A#4 D5 F5 . | E5 - . . | D5 F5 A5 D6 | C#6 . A5 . | G5 F5 E5 D5 | C#5 - A4 . |
           F5 E5 D5 . | A5 - F5 . | G5 F5 D5 A#4 | A4 - . . | D5 . F5 . | G5 A#5 A5 G5 | F5 E5 D5 C#5 | D5 - . .`,
  roots: "D A# G A D A# A A D D G A D G A D",
  lead: "triangle",
};

const SONGS: Record<Tune, Song> = { balloon: BALLOON, worm: WORM, zombie: ZOMBIE };

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const pitch = (note: string): number => {
  const [, name, octave] = note.match(/^([A-G]#?)(\d)$/)!;
  return 440 * 2 ** ((NAMES.indexOf(name) + 12 * (Number(octave) + 1) - 69) / 12);
};

/** A note to play: its eighth from the start, how many eighths it lasts, its pitch in hertz. */
interface Note {
  at: number;
  length: number;
  hz: number;
}

function notesOf(melody: string): { notes: Note[]; eighths: number } {
  const steps = melody.split(/[\s|]+/).filter(Boolean);
  const notes: Note[] = [];
  steps.forEach((step, at) => {
    if (step === "-") {
      if (notes.length) notes[notes.length - 1].length++;
    } else if (step !== ".") notes.push({ at, length: 1, hz: pitch(step) });
  });
  return { notes, eighths: steps.length };
}

/** How loud the music is, under the sound effects. */
const VOLUME = 0.08;
/** While English is read aloud. */
const DUCKED = 0.2;
const LOOKAHEAD = 0.15;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let playing: Tune | null = null;
let faster = 1;
let noise: AudioBuffer | null = null;
/** Paused on purpose: a tap must not start it again. */
let held = false;

/** Some browsers (iPhones) start sound only from a tap: if the music could not start, the next tap starts it. */
function startOnTap() {
  const go = () => {
    if (ctx && !held && ctx.state === "suspended") void ctx.resume();
  };
  for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, go, { once: true, capture: true });
}

/** Start the tune, or go on with it if it is the one already playing. Call it from a tap or a key press. */
export function playMusic(tune: Tune): void {
  held = false;
  if (playing === tune && ctx) {
    if (ctx.state === "suspended") {
      void ctx.resume();
      startOnTap();
    }
    return;
  }
  stopMusic();
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  playing = tune;
  faster = 1;
  // A resume that is refused may never settle: wait for a tap as well.
  if (ctx.state === "suspended") {
    void ctx.resume();
    startOnTap();
  }

  const song = SONGS[tune];
  const { notes, eighths } = notesOf(song.melody);
  // Low, but not so low that a phone's speaker loses it.
  const roots = song.roots.split(" ").map((r) => (pitch(`${r}2`) < 80 ? pitch(`${r}3`) : pitch(`${r}2`)));
  let eighth = 0;
  let next = ctx.currentTime + 0.1;
  const audio = ctx;
  timer = setInterval(() => {
    if (audio.state !== "running" || !master) return;
    master.gain.setTargetAtTime(VOLUME * (isSpeaking() ? DUCKED : 1), audio.currentTime, 0.08);
    const step = 60 / song.bpm / 2 / faster;
    while (next < audio.currentTime + LOOKAHEAD) {
      const at = eighth % eighths;
      for (const n of notes) if (n.at === at) lead(audio, n.hz, next, n.length * step * 0.9, song.lead);
      const group = Math.floor(at / 4);
      const half = at % 4;
      // On each beat the bass bounces between the root and its fifth; a kick, then a snare.
      if (half % 2 === 0) bass(audio, roots[group % roots.length] * (half === 0 ? 1 : 1.5), next, step * 1.6);
      if (half === 0) kick(audio, next);
      if (half === 2) drum(audio, next, 1800, 0.35, 0.12);
      drum(audio, next, 7000, 0.12, 0.04);
      next += step;
      eighth++;
    }
  }, 25);
}

/** Hold the music where it is. */
export function pauseMusic(): void {
  held = true;
  if (ctx?.state === "running") void ctx.suspend();
}

export function stopMusic(): void {
  clearInterval(timer);
  void ctx?.close();
  ctx = null;
  master = null;
  playing = null;
}

/** The Monster's last seconds: the music hurries along. */
export function hurryMusic(on: boolean): void {
  faster = on ? 1.3 : 1;
}

function lead(audio: AudioContext, hz: number, at: number, seconds: number, type: OscillatorType) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = hz;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(type === "square" ? 0.22 : 0.45, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  osc.connect(gain).connect(master!);
  osc.start(at);
  osc.stop(at + seconds + 0.02);
}

function bass(audio: AudioContext, hz: number, at: number, seconds: number) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.value = hz;
  gain.gain.setValueAtTime(0.6, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  osc.connect(gain).connect(master!);
  osc.start(at);
  osc.stop(at + seconds + 0.02);
}

function kick(audio: AudioContext, at: number) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.setValueAtTime(150, at);
  osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
  gain.gain.setValueAtTime(0.8, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.15);
  osc.connect(gain).connect(master!);
  osc.start(at);
  osc.stop(at + 0.17);
}

/** A snare (low) or a hi-hat (high), from noise. */
function drum(audio: AudioContext, at: number, hz: number, volume: number, seconds: number) {
  const src = audio.createBufferSource();
  src.buffer = noise;
  const filter = audio.createBiquadFilter();
  filter.type = hz > 4000 ? "highpass" : "bandpass";
  filter.frequency.value = hz;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  src.connect(filter).connect(gain).connect(master!);
  src.start(at);
  src.stop(at + seconds + 0.02);
}
