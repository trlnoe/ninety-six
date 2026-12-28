/**
 * The rules of a Sentence Battle Stage. Pure: no React, storage, sound or clock.
 * Drive it with events; each returns the new Battle and what happened, for the screen to show and save.
 */

import type { GameWord } from "../balloon/engine";
import { shuffle } from "../games";
import { acceptedAnswers, endMark, tilesAreRight, tilesOf, wordsOf } from "./marking";

/** A Model Sentence, ready to be asked. */
export interface Sentence {
  /** The word whose Model Sentence it is. */
  word: GameWord;
  /** What the learner reads. */
  vi: string;
  /** The Model Sentence first, then the other right wordings. */
  accepted: string[];
  /** The right Tiles, in the order of the Model Sentence. */
  tiles: string[];
  mark: "." | "?" | "!";
}

export interface Tile {
  /** Its place among the Tiles shown, which never changes during a sentence. */
  id: number;
  text: string;
}

export type Phase = "intro" | "play" | "paused" | "lost" | "won";

export type BattleEvent =
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "place"; tile: number }
  | { type: "remove"; tile: number }
  | { type: "check" }
  /** "Câu của tui cũng đúng": the learner says the sentence they built was right too. */
  | { type: "mineWasRight" }
  /** Go on after seeing the Model Sentence of a miss. */
  | { type: "next" };

export type Happening =
  /**
   * The sentence was right and the Hero attacked. `firstTry`: not a replay of a miss.
   * XP is paid once per sentence: never for a repeat or a replay.
   */
  | { type: "right"; sentence: Sentence; firstTry: boolean; xp: number }
  /** A wrong check. Costs a heart unless `free`. */
  | { type: "missed"; sentence: Sentence; free: boolean }
  /** The learner's own wording counted after all: the heart comes back and the Hero attacks, for nothing. */
  | { type: "mineWasRight"; sentence: Sentence }
  | { type: "lost" }
  /** Stars are the hearts left. */
  | { type: "won"; stars: number };

/** After a wrong check, until the learner goes on. */
export interface Miss {
  /** What the learner built. */
  built: string[];
  /** It cost a heart, which "Câu của tui cũng đúng" gives back. */
  costHeart: boolean;
}

export interface Battle {
  /** 1 to 10. */
  number: number;
  phase: Phase;
  /** The sentence being asked, its Tiles in the order shown, and the Tiles placed so far, in order. */
  sentence: Sentence;
  /** `replay`: a missed sentence, asked once more at the end. `repeat`: asked earlier in this Stage. */
  kind: "fresh" | "repeat" | "replay";
  tiles: Tile[];
  placed: number[];
  miss: Miss | null;
  hearts: number;
  /** The Monster's. Each right sentence takes one. */
  health: number;
  /** Sentences still to come before the replays, in order, and those already asked. */
  upcoming: Sentence[];
  asked: Sentence[];
  /** Missed sentences still to be asked again. */
  replays: Sentence[];
  /** Each sentence missed, once, for the learner to review. */
  missed: Sentence[];
  xp: number;
  combo: number;
  bestCombo: number;
  random: () => number;
}

export const MAX_HEARTS = 3;
/** One for each heart left. */
export const MAX_STARS = MAX_HEARTS;
export const MONSTER_HEALTH = 6;
const XP_MET_SENTENCE = 3;

/** Words in a sentence, counting Tiles: a contraction is one word. */
interface Band {
  least: number;
  most: number;
}
const BANDS: Band[] = [
  { least: 1, most: 5 },
  { least: 6, most: 7 },
  { least: 8, most: Infinity },
];
/** Which length band each Stage asks. */
const STAGE_BANDS = [0, 0, 0];
export const STAGES = STAGE_BANDS.length;
/** How many Stages the learner may start, given the best stars of each one won. Winning opens the next. */
export const openStages = (stars: number[]): number => Math.min(STAGES, stars.length + 1);

/** A Stage needs this many Met Words (as the Balloon Game does), and this many sentences, so as never to ask one twice in a row. */
export const MIN_MET_WORDS = 10;
export const MIN_SENTENCES = 2;

const lower = (s: string) => s.toLowerCase();

/**
 * The Model Sentences a Stage may ask: those of Met Words, never with an offensive word anywhere in them,
 * and with a sensitive or slang word only if the learner has met that word.
 */
export function askableSentences(words: GameWord[], names: Record<string, string[]> = {}): Sentence[] {
  // Every word a sentence may be using, by each of its spellings.
  const bySpelling = new Map<string, GameWord[]>();
  for (const w of words) {
    for (const spelling of new Set([w.lemma, ...w.inflections].map(lower))) {
      bySpelling.set(spelling, [...(bySpelling.get(spelling) ?? []), w]);
    }
  }
  const allowed = (w: GameWord) =>
    !w.flags.includes("offensive") && (w.standing === "met" || !w.flags.some((f) => f === "sensitive" || f === "slang"));
  const out: Sentence[] = [];
  for (const word of words) {
    if (word.standing !== "met" || !word.example || !word.example_vi) continue;
    const used = wordsOf(word.example).flatMap((x) => bySpelling.get(lower(x)) ?? []);
    if (!allowed(word) || !used.every(allowed)) continue;
    const accepted = acceptedAnswers(word);
    out.push({ word, vi: word.example_vi, accepted, tiles: tilesOf(accepted[0], names[word.unit]), mark: endMark(accepted[0]) });
  }
  return out;
}

export interface BattleSetup {
  /** 1 to 10. */
  number: number;
  /** As `askableSentences` gives them. */
  sentences: Sentence[];
  random: () => number;
}

/**
 * The sentences of a Stage, in the order asked: of its length band, borrowing from the nearest band
 * (shorter first) when short, then repeating, never the same one twice in a row.
 */
export function chooseSentences(number: number, sentences: Sentence[], random: () => number): Sentence[] {
  const home = STAGE_BANDS[number - 1];
  const order = BANDS.map((_, i) => i).sort((a, b) => Math.abs(a - home) - Math.abs(b - home) || a - b);
  const inBand = (b: Band) => (s: Sentence) => s.tiles.length >= b.least && s.tiles.length <= b.most;
  const chosen = order.flatMap((b) => shuffle(sentences.filter(inBand(BANDS[b])), random)).slice(0, MONSTER_HEALTH);
  const out = [...chosen];
  while (out.length && out.length < MONSTER_HEALTH) {
    const others = chosen.filter((s) => s !== out[out.length - 1]);
    if (!others.length) break;
    out.push(others[Math.floor(random() * others.length)]);
  }
  return out;
}

export function createBattle({ number, sentences, random }: BattleSetup): Battle {
  const [first, ...upcoming] = chooseSentences(number, sentences, random);
  const s: Battle = {
    number,
    phase: "intro",
    sentence: first,
    kind: "fresh",
    tiles: [],
    placed: [],
    miss: null,
    hearts: MAX_HEARTS,
    health: MONSTER_HEALTH,
    upcoming,
    asked: [],
    replays: [],
    missed: [],
    xp: 0,
    combo: 0,
    bestCombo: 0,
    random,
  };
  s.tiles = layTiles(s);
  return s;
}

export function step(battle: Battle, event: BattleEvent): { battle: Battle; happened: Happening[] } {
  // Work on a copy, so the caller's Battle never changes under it.
  const s: Battle = { ...battle };
  const happened: Happening[] = [];
  const playing = s.phase === "play";
  switch (event.type) {
    case "start":
      if (s.phase === "intro") s.phase = "play";
      break;
    case "pause":
      if (playing) s.phase = "paused";
      break;
    case "resume":
      if (s.phase === "paused") s.phase = "play";
      break;
    case "place":
      if (playing && !s.miss && s.tiles.some((t) => t.id === event.tile) && !s.placed.includes(event.tile)) {
        s.placed = [...s.placed, event.tile];
      }
      break;
    case "remove":
      if (playing && !s.miss) s.placed = s.placed.filter((id) => id !== event.tile);
      break;
    case "check":
      if (playing && !s.miss && s.placed.length) check(s, happened);
      break;
    case "mineWasRight":
      if (playing && s.miss) mineWasRight(s, happened);
      break;
    case "next":
      if (playing && s.miss) {
        s.miss = null;
        if (s.hearts === 0) {
          s.phase = "lost";
          happened.push({ type: "lost" });
        } else ask(s);
      }
      break;
  }
  return { battle: s, happened };
}

/** The words of the Tiles placed, in order. */
export const builtWords = (s: Battle): string[] => s.placed.map((id) => s.tiles.find((t) => t.id === id)!.text);

/** All the Tiles are placed. */
export const allPlaced = (s: Battle): boolean => s.placed.length === s.tiles.length;

function check(s: Battle, happened: Happening[]) {
  const built = builtWords(s);
  if (tilesAreRight(built, s.sentence.accepted)) return right(s, happened);

  const free = s.kind === "replay";
  if (!free) s.hearts--;
  s.combo = 0;
  s.miss = { built, costHeart: !free };
  if (!s.missed.includes(s.sentence)) s.missed = [...s.missed, s.sentence];
  s.replays = [...s.replays, s.sentence];
  happened.push({ type: "missed", sentence: s.sentence, free });
}

function right(s: Battle, happened: Happening[]) {
  const firstTry = s.kind !== "replay";
  const xp = s.kind === "fresh" ? XP_MET_SENTENCE : 0;
  s.xp += xp;
  s.health--;
  if (firstTry) {
    s.combo++;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
  }
  happened.push({ type: "right", sentence: s.sentence, firstTry, xp });
  if (!won(s, happened)) ask(s);
}

/** The heart comes back and the sentence is not asked again; nothing is earned and the combo stays broken. */
function mineWasRight(s: Battle, happened: Happening[]) {
  const { sentence, miss } = s;
  if (miss!.costHeart) s.hearts++;
  s.miss = null;
  // The last time it was put back for the end.
  const at = s.replays.lastIndexOf(sentence);
  s.replays = s.replays.filter((_, i) => i !== at);
  if (!s.replays.includes(sentence)) s.missed = s.missed.filter((m) => m !== sentence);
  s.health--;
  happened.push({ type: "mineWasRight", sentence });
  if (!won(s, happened)) ask(s);
}

function won(s: Battle, happened: Happening[]): boolean {
  if (s.health > 0) return false;
  s.phase = "won";
  happened.push({ type: "won", stars: s.hearts });
  return true;
}

/** Move on: the next sentence planned, then the replays, never the one just asked if there is a choice. */
function ask(s: Battle) {
  const last = s.sentence;
  s.asked = [...s.asked, last];
  if (s.upcoming.length) {
    const [next, ...rest] = s.upcoming;
    s.upcoming = rest;
    s.sentence = next;
    s.kind = s.asked.includes(next) ? "repeat" : "fresh";
  } else {
    const i = Math.max(0, s.replays.findIndex((x) => x !== last));
    s.sentence = s.replays[i];
    s.replays = s.replays.filter((_, j) => j !== i);
    s.kind = "replay";
  }
  s.placed = [];
  s.tiles = layTiles(s);
}

/** The Tiles of the sentence, shuffled, and not in the right order if any other order exists. */
function layTiles(s: Battle): Tile[] {
  const words = s.sentence.tiles;
  let order = shuffle(words, s.random);
  for (let tries = 0; tries < 10 && tilesAreRight(order, s.sentence.accepted) && new Set(words.map(lower)).size > 1; tries++) {
    order = shuffle(words, s.random);
  }
  return order.map((text, id) => ({ id, text }));
}
