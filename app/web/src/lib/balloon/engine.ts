/**
 * The rules of a Balloon Game Stage. Pure: no React, storage, sound or clock.
 * Drive it with events; each returns the new Stage and what happened, for the screen to show and save.
 */

import type { MapWord } from "../types";

/** A word as the game sees it. */
export interface GameWord extends MapWord {
  /** The learner has met it and lets the Games use it. */
  met: boolean;
  /** Its lesson is finished being written. */
  authored: boolean;
}

export interface Sky {
  width: number;
  height: number;
}

export interface Bubble {
  id: number;
  word: GameWord;
  /** Centre, in pixels from the top left of the sky. */
  x: number;
  y: number;
  size: number;
  /** The path it sways around, and how far along the sway it is. */
  lane: number;
  sway: number;
}

export type Phase = "intro" | "play" | "paused" | "lost" | "won";

export type Event =
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "tick"; seconds: number }
  | { type: "shoot"; id: number }
  | { type: "resize"; sky: Sky };

export type Happening =
  /** `firstTry`: shot without missing it before. XP is paid once per word. */
  | { type: "right"; bubble: Bubble; firstTry: boolean; xp: number }
  /** A life was lost: by shooting `bubble`, or, without one, by letting the right bubble escape. */
  | { type: "missed"; word: GameWord; bubble: Bubble | undefined }
  | { type: "lost" }
  | { type: "won" };

export interface Stage {
  phase: Phase;
  sky: Sky;
  prompt: GameWord;
  bubbles: Bubble[];
  lives: number;
  /** Words done, out of how many the Stage asks. */
  done: number;
  total: number;
  xp: number;
  combo: number;
  bestCombo: number;
  /** Each word missed, once. */
  missed: GameWord[];
  /** The current word was missed: show the learner which bubble is right. */
  missedPrompt: boolean;
  /** The words asked in this Stage, and how often each has been so far. */
  answers: GameWord[];
  timesAsked: ReadonlyMap<string, number>;
  /** Every word a bubble may carry. No two share a spelling or a meaning, so one bubble at most is right. */
  pool: GameWord[];
  promptAge: number;
  spawnIn: number;
  nextId: number;
  random: () => number;
}

export const MAX_LIVES = 3;
const STAGE_WORDS = 20;
const XP_MET_WORD = 2;
const BUBBLES = 5;
const CROSSING_SECONDS = 12;
/** An escape is a miss only once the prompt was up for this share of the crossing. */
const FAIR_SHARE = 0.55;
/** Enough different words to fill the busiest sky without repeating what was just seen. */
const MIN_POOL = 12;
const LANE_WIDTH = 104;
const SWAY = 5;
/** Vertical room each bubble keeps in its lane. */
const GAP = 108;

const senses = (w: MapWord): string[] =>
  w.gloss_vi
    .replace(/\([^()]*\)/g, "")
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter(Boolean);

/** The meaning shown to the learner: the first one, without notes in brackets. */
export const shownMeaning = (w: MapWord): string => senses(w)[0] ?? "";

function shuffled<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const pick = <T>(items: T[], random: () => number): T => items[Math.floor(random() * items.length)];

/** A Stage needs this many words to ask (see `askableWords`). */
export const MIN_MET_WORDS = 10;

/** Words a Stage may ask: met, and never offensive. */
export const askableWords = (words: GameWord[]) => words.filter((w) => w.met && !w.flags.includes("offensive"));

export function createStage({ words, sky, random }: { words: GameWord[]; sky: Sky; random: () => number }): Stage {
  const pool: GameWord[] = [];
  const spellings = new Set<string>();
  const shown = new Set<string>();
  const known = new Set<string>();
  const add = (w: GameWord) => {
    const spelling = w.lemma.toLowerCase();
    const all = senses(w).map((s) => s.toLowerCase());
    if (!all.length || spellings.has(spelling) || known.has(all[0]) || all.some((s) => shown.has(s))) return;
    spellings.add(spelling);
    shown.add(all[0]);
    all.forEach((s) => known.add(s));
    pool.push(w);
  };
  shuffled(askableWords(words), random).forEach(add);
  const answers = pool.slice(0, STAGE_WORDS);
  for (const w of shuffled(words.filter((x) => !x.met && x.authored && !x.flags.length), random)) {
    if (pool.length >= MIN_POOL) break;
    add(w);
  }

  const prompt = pick(answers, random);
  return {
    phase: "intro",
    sky,
    prompt,
    bubbles: [],
    lives: MAX_LIVES,
    done: 0,
    total: STAGE_WORDS,
    xp: 0,
    combo: 0,
    bestCombo: 0,
    missed: [],
    missedPrompt: false,
    answers,
    timesAsked: new Map([[prompt.id, 1]]),
    pool,
    promptAge: 0,
    spawnIn: 0,
    nextId: 1,
    random,
  };
}

export function step(stage: Stage, event: Event): { stage: Stage; happened: Happening[] } {
  // Work on a copy, so the caller's Stage never changes under it.
  const s: Stage = { ...stage };
  const happened: Happening[] = [];
  switch (event.type) {
    case "start":
      if (s.phase === "intro") start(s);
      break;
    case "pause":
      if (s.phase === "play") s.phase = "paused";
      break;
    case "resume":
      if (s.phase === "paused") s.phase = "play";
      break;
    case "resize":
      resize(s, event.sky);
      break;
    case "tick":
      if (s.phase === "play") tick(s, event.seconds, happened);
      break;
    case "shoot": {
      const bubble = s.bubbles.find((b) => b.id === event.id);
      if (s.phase === "play" && bubble) shoot(s, bubble, happened);
      break;
    }
  }
  return { stage: s, happened };
}

function start(s: Stage) {
  s.phase = "play";
  const first = Math.ceil(BUBBLES / 2);
  for (let i = 0; i < first; i++) spawn(s, s.sky.height * (1 - (0.65 * i) / first));
  s.spawnIn = CROSSING_SECONDS / BUBBLES;
}

const lanes = (sky: Sky) => Math.max(2, Math.min(7, Math.floor(sky.width / LANE_WIDTH)));
const swayed = (lane: number, sway: number) => lane + Math.sin(sway * 1.3) * SWAY;
const rightBubble = (s: Stage) => s.bubbles.find((b) => b.word.id === s.prompt.id);

/** Send up one more bubble, if some lane has room at that height. */
function spawn(s: Stage, y = s.sky.height + 50): boolean {
  const count = lanes(s.sky);
  const room: number[] = [];
  for (let i = 0; i < count; i++) {
    const lane = (i + 0.5) * (s.sky.width / count);
    if (!s.bubbles.some((b) => Math.abs(b.lane - lane) < LANE_WIDTH / 2 && Math.abs(b.y - y) < GAP)) room.push(lane);
  }
  if (!room.length) return false;

  const lane = pick(room, s.random);
  const word = rightBubble(s) ? wrongWord(s) : s.prompt;
  if (!word) return false;
  const sway = s.random() * 6;
  const size = word.lemma.length > 7 ? 92 : 84;
  s.bubbles = [...s.bubbles, { id: s.nextId, word, x: swayed(lane, sway), y, size, lane, sway }];
  s.nextId++;
  return true;
}

function wrongWord(s: Stage): GameWord | undefined {
  const up = new Set(s.bubbles.map((b) => b.word.id));
  const free = (w: GameWord) => !up.has(w.id);
  // Often a word still to come, so that the next prompt can be one already in the air.
  const soon = upcoming(s).filter(free);
  const from = soon.length && s.random() < 0.4 ? soon : s.pool.filter(free);
  return from.length ? pick(from, s.random) : undefined;
}

/** Words that may be asked next: those asked least so far, never the current one again. */
function upcoming(s: Stage): GameWord[] {
  const others = s.answers.filter((w) => w.id !== s.prompt.id);
  const times = (w: GameWord) => s.timesAsked.get(w.id) ?? 0;
  const least = Math.min(...others.map(times));
  return others.filter((w) => times(w) === least);
}

function tick(s: Stage, seconds: number, happened: Happening[]) {
  const wasUp = !!rightBubble(s);
  const rise = ((s.sky.height + 100) / CROSSING_SECONDS) * seconds;
  s.promptAge += seconds;
  s.spawnIn -= seconds;
  s.bubbles = s.bubbles
    .map((b) => ({ ...b, y: b.y - rise, sway: b.sway + seconds, x: swayed(b.lane, b.sway + seconds) }))
    .filter((b) => b.y > -b.size / 2);
  if (wasUp && !rightBubble(s) && s.promptAge > CROSSING_SECONDS * FAIR_SHARE) miss(s, undefined, happened);
  if (s.phase !== "play") return;
  if (!rightBubble(s)) s.spawnIn = Math.min(s.spawnIn, 0.35);
  if (s.spawnIn <= 0 && spawn(s)) s.spawnIn = CROSSING_SECONDS / BUBBLES;
}

function shoot(s: Stage, bubble: Bubble, happened: Happening[]) {
  s.bubbles = s.bubbles.filter((b) => b.id !== bubble.id);
  if (bubble.word.id !== s.prompt.id) return miss(s, bubble, happened);

  const firstTry = !s.missedPrompt;
  const xp = firstTry && s.timesAsked.get(s.prompt.id) === 1 ? XP_MET_WORD : 0;
  s.xp += xp;
  s.done++;
  if (firstTry) {
    s.combo++;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
  }
  happened.push({ type: "right", bubble, firstTry, xp });
  if (s.done === s.total) {
    s.phase = "won";
    happened.push({ type: "won" });
  } else {
    ask(s);
  }
}

function miss(s: Stage, bubble: Bubble | undefined, happened: Happening[]) {
  s.lives--;
  s.combo = 0;
  s.missedPrompt = true;
  if (!s.missed.includes(s.prompt)) s.missed = [...s.missed, s.prompt];
  happened.push({ type: "missed", word: s.prompt, bubble });
  if (s.lives === 0) {
    s.phase = "lost";
    happened.push({ type: "lost" });
  }
}

/** Move on to the next word: if possible, one already floating low enough to be caught. */
function ask(s: Stage) {
  const next = upcoming(s);
  const up = new Map(s.bubbles.map((b) => [b.word.id, b.y]));
  const low = next.filter((w) => (up.get(w.id) ?? 0) > s.sky.height * 0.45);
  const away = next.filter((w) => !up.has(w.id));
  s.prompt = pick(low.length ? low : away.length ? away : next, s.random);
  s.timesAsked = new Map(s.timesAsked).set(s.prompt.id, (s.timesAsked.get(s.prompt.id) ?? 0) + 1);
  s.promptAge = 0;
  s.missedPrompt = false;
}

/** Fit the bubbles to a new sky. Those with no room left are let go; the right one is kept first. */
function resize(s: Stage, sky: Sky) {
  const before = s.sky;
  s.sky = sky;
  const count = lanes(sky);
  const width = sky.width / count;
  const kept: Bubble[] = [];
  const right = rightBubble(s);
  for (const b of right ? [right, ...s.bubbles.filter((x) => x !== right)] : s.bubbles) {
    const i = Math.min(count - 1, Math.floor((b.lane / before.width) * count));
    const lane = (i + 0.5) * width;
    const y = (b.y / before.height) * sky.height;
    if (kept.some((k) => k.lane === lane && Math.abs(k.y - y) < GAP)) continue;
    kept.push({ ...b, lane, y, x: swayed(lane, b.sway) });
  }
  s.bubbles = kept;
}
