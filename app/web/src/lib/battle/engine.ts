/**
 * The rules of a Sentence Battle Stage. Pure: no React, storage, sound or clock.
 * Drive it with events; each returns the new Battle and what happened, for the screen to show and save.
 */

import type { GameWord } from "../balloon/engine";
import { shuffle } from "../games";
import { NO_MONEY, canPay } from "../money";
import type { Money } from "../types";
import { acceptedAnswers, endMark, isRight, markedWords, tilesAreRight, tilesOf, wordsOf } from "./marking";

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
  /** Missed in an earlier Stage and not right first time since: chosen before others of its length. */
  missedBefore: boolean;
}

export interface Tile {
  /** Its place among the Tiles shown, which never changes during a sentence. */
  id: number;
  text: string;
  /** A distractor: no right answer uses it. */
  extra: boolean;
}

export type Phase = "intro" | "play" | "paused" | "lost" | "won";

/** What Coins and Diamonds buy during a Stage. */
export type Help = "hint" | "freeze" | "revive";

export type BattleEvent =
  /** The intro card, with the New Word if there is one, has been read. */
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "tick"; seconds: number }
  | { type: "place"; tile: number }
  | { type: "remove"; tile: number }
  | { type: "check" }
  /** Stage 10: the learner typed the whole sentence. */
  | { type: "type"; text: string }
  /** "Câu của tui cũng đúng": the learner says the sentence they built was right too. */
  | { type: "mineWasRight" }
  /** Go on after seeing the Model Sentence of a miss. */
  | { type: "next" }
  /** Buy the next right Tile; in Stage 10, the first letter of the next word of `text`, what is typed so far. */
  | { type: "hint"; text?: string }
  | { type: "freeze" }
  /** After the last heart: go on with one. */
  | { type: "revive" }
  /** The learner's money changed elsewhere, such as in the Shop in another tab. */
  | { type: "recount"; money: Money };

export type Happening =
  /** The Stage started, and the learner has seen the New Word's card. */
  | { type: "introduced"; word: GameWord }
  /**
   * The sentence was right and the Hero attacked. `firstTry`: not a replay of a miss.
   * XP is paid once per sentence: never for a repeat or a replay.
   */
  | { type: "right"; sentence: Sentence; firstTry: boolean; xp: number; coins: number }
  /** A wrong check, or the Monster reached the Hero. Costs a heart unless `free`. */
  | { type: "missed"; sentence: Sentence; free: boolean; reached: boolean }
  /** The learner's own wording counted after all: the heart comes back and the Hero attacks, for nothing. */
  | { type: "mineWasRight"; sentence: Sentence }
  | { type: "lost" }
  | { type: "bought"; help: Help }
  /** Follows everything earned or paid: what to add to the learner's money. */
  | { type: "money"; change: Money }
  /** Stars are the hearts left. */
  | { type: "won"; stars: number };

/** After a wrong check or the Monster's arrival, until the learner goes on. */
export interface Miss {
  /** What the learner built, or in Stage 10 typed (as one piece). */
  built: string[];
  /** The Monster got there first: nothing was checked, so "Câu của tui cũng đúng" is not offered. */
  reached: boolean;
  /** It cost a heart, which "Câu của tui cũng đúng" gives back. */
  costHeart: boolean;
}

export interface Battle {
  /** 1 to 10. */
  number: number;
  phase: Phase;
  /** The sentence being asked, its Tiles in the order shown, and the Tiles placed so far, in order. */
  sentence: Sentence;
  /**
   * `new`: the New Word's sentence. `replay`: a missed sentence, asked once more at the end.
   * `repeat`: asked earlier in this Stage.
   */
  kind: "fresh" | "new" | "repeat" | "replay";
  tiles: Tile[];
  placed: number[];
  miss: Miss | null;
  /** Seconds the Monster has walked towards the Hero during this sentence. */
  walked: number;
  hearts: number;
  /** The Monster's. Each right sentence takes one. */
  health: number;
  /** The sentence of the Stage's New Word, introduced by a card before the start. */
  newWord: Sentence | null;
  /** Sentences still to come before the replays, in order, and those already asked. */
  upcoming: Sentence[];
  asked: Sentence[];
  /** Missed sentences still to be asked again. */
  replays: Sentence[];
  /** Each sentence missed, once, for the learner to review. */
  missed: Sentence[];
  xp: number;
  /** What the learner has, and what this Stage has earned (never less for what was spent). */
  money: Money;
  earned: Money;
  /** Seconds the Monster stays frozen. */
  frozenFor: number;
  /** Stage 10: the hint bought for this sentence, the first letter of word number `at` (from 0). */
  clue: { at: number; letter: string } | null;
  combo: number;
  bestCombo: number;
  /** The learner's words, to draw distractors from. */
  lexicon: Lexicon;
  random: () => number;
}

export const MAX_HEARTS = 3;
/** One for each heart left. */
export const MAX_STARS = MAX_HEARTS;
export const MONSTER_HEALTH = 6;
const XP_MET_SENTENCE = 3;
const XP_NEW_SENTENCE = 8;
const COINS_PER_SENTENCE = 1;
/** This many right in a row give a Diamond. */
const COMBO_FOR_DIAMOND = 4;
export const PRICES: Record<Help, Money> = {
  hint: { coins: 15, diamonds: 0 },
  freeze: { coins: 10, diamonds: 0 },
  revive: { coins: 0, diamonds: 2 },
};
export const FREEZE_SECONDS = 6;
/** The New Word's sentence comes among the first of the Stage, while its card is fresh in mind. */
const NEW_WORD_WITHIN = 3;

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
/**
 * What each Stage asks: its length band (null: all of them, mixed), how many distractor Tiles (least, most),
 * how slowly the Monster walks (1: the usual time), and whether the sentence is typed instead of built from Tiles.
 */
interface StageRule {
  band: number | null;
  extras: [number, number];
  slower: number;
  typed: boolean;
}
/** The first Stages give time to learn the game; typing takes longer than tapping Tiles. */
const SHORT: StageRule = { band: 0, extras: [0, 0], slower: 1.5, typed: false };
const MIDDLE: StageRule = { band: 1, extras: [2, 2], slower: 1, typed: false };
const LONG: StageRule = { band: 2, extras: [3, 4], slower: 1, typed: false };
const TYPED: StageRule = { band: null, extras: [0, 0], slower: 1.5, typed: true };
const RULES: StageRule[] = [SHORT, SHORT, SHORT, MIDDLE, MIDDLE, MIDDLE, LONG, LONG, LONG, TYPED];
export const STAGES = RULES.length;
const rule = (number: number) => RULES[number - 1];
/** The learner types the sentence in this Stage (the last), instead of building it from Tiles. */
export const isTyped = (s: Pick<Battle, "number">): boolean => rule(s.number).typed;
/** The worm, and from Stage 6 the zombie. */
export const monsterOf = (number: number): "worm" | "zombie" => (number >= 6 ? "zombie" : "worm");
const WALK_SECONDS = 4;
const WALK_SECONDS_PER_WORD = 1.5;
/**
 * Seconds the Monster takes to reach the Hero with the current sentence: the clock of every sentence,
 * in every Stage. Reaching the Hero, it eats it (a miss).
 */
export const walkSeconds = (s: Pick<Battle, "sentence" | "number">): number =>
  (WALK_SECONDS + WALK_SECONDS_PER_WORD * s.sentence.tiles.length) * rule(s.number).slower;
/** Seconds left before the Monster arrives. */
export const timeLeft = (s: Battle): number => walkSeconds(s) - s.walked;
/** How many Stages the learner may start, given the best stars of each one won. Winning opens the next. */
export const openStages = (stars: number[]): number => Math.min(STAGES, stars.length + 1);

/** A Stage needs this many Met Words (as the Balloon Game does), and this many sentences, so as never to ask one twice in a row. */
export const MIN_MET_WORDS = 10;
export const MIN_SENTENCES = 2;

const lower = (s: string) => s.toLowerCase();

/** Words that stand in for each other, besides a word's own forms. */
const PAIRS = [
  ["a", "an"],
  ["is", "are", "am"],
  ["was", "were"],
  ["this", "these"],
  ["that", "those"],
  ["has", "have"],
  ["do", "does"],
];

/**
 * A verb's forms by tense. Vietnamese rarely marks tense, so "Đường bị đóng" is both "the road is closed" and
 * "the road was closed": a form of the other tense would make a second right answer, and is never a distractor.
 * Other forms (were for was, been, going) are wrong in either tense.
 */
function tenses(w: GameWord): { present: Set<string>; past: Set<string> } {
  const base = lower(w.lemma);
  if (base === "be") return { present: new Set(["am", "is", "are"]), past: new Set(["was", "were"]) };
  const present = new Set([base]);
  const past = new Set<string>();
  for (const f of spellings(w)) {
    if (f === base || f.endsWith("ing") || f.includes("'") || f.endsWith("not")) continue;
    const third = [`${base}s`, `${base}es`, `${base.slice(0, -1)}ies`].includes(f) || (base === "have" && f === "has");
    (third ? present : past).add(f);
  }
  return { present, past };
}

/** Parts of speech whose forms are -er and -est. */
const COMPARED = new Set(["j", "r"]);

const spellings = (w: GameWord): string[] => [...new Set([w.lemma, ...w.inflections].map(lower))];

/** May appear in front of the learner: never offensive, and sensitive or slang only once met. */
const allowed = (w: GameWord) =>
  !w.flags.includes("offensive") && (w.standing === "met" || !w.flags.some((f) => f === "sensitive" || f === "slang"));

/** The learner's words, as distractors are drawn from them. */
export interface Lexicon {
  /** Every word a sentence may be using, by each of its spellings. */
  bySpelling: Map<string, GameWord[]>;
  /** Met Words that may be shown, by part of speech. */
  metByPos: Map<string, GameWord[]>;
}

export function lexiconOf(words: GameWord[]): Lexicon {
  const bySpelling = new Map<string, GameWord[]>();
  const metByPos = new Map<string, GameWord[]>();
  const add = (map: Map<string, GameWord[]>, key: string, w: GameWord) => {
    const list = map.get(key);
    if (list) list.push(w);
    else map.set(key, [w]);
  };
  for (const w of words) {
    for (const spelling of spellings(w)) add(bySpelling, spelling, w);
    if (w.standing === "met" && allowed(w)) add(metByPos, w.pos, w);
  }
  return { bySpelling, metByPos };
}

/**
 * The Model Sentences a Stage may ask: those of Met Words, never with an offensive word anywhere in them,
 * and with a sensitive or slang word only if the learner has met that word.
 */
export function askableSentences(words: GameWord[], names: Record<string, string[]> = {}, missed: string[] = []): Sentence[] {
  const lexicon = lexiconOf(words);
  const before = new Set(missed);
  return words.flatMap((w) => (w.standing === "met" ? (sentenceOf(w, lexicon, names, before.has(w.id)) ?? []) : []));
}

/** Always written with a capital: every word spelled so is one, such as Monday or English (but not May: "may"). */
function isProper(spelling: string, bySpelling: Lexicon["bySpelling"]): boolean {
  const all = bySpelling.get(lower(spelling)) ?? [];
  return all.length > 0 && all.every((w) => /^[A-Z]/.test(w.lemma));
}

/** A word's Model Sentence, if it has one with a translation and every word in it may be shown. */
function sentenceOf(word: GameWord, { bySpelling }: Lexicon, names: Record<string, string[]>, missedBefore = false): Sentence | null {
  if (!word.example || !word.example_vi) return null;
  const used = wordsOf(word.example).flatMap((x) => bySpelling.get(lower(x)) ?? []);
  if (!allowed(word) || !used.every(allowed)) return null;
  const accepted = acceptedAnswers(word);
  const tiles = tilesOf(accepted[0], names[word.unit], (w) => isProper(w, bySpelling));
  return { word, vi: word.example_vi, accepted, tiles, mark: endMark(accepted[0]), missedBefore };
}

/**
 * The Stage's New Word, as the Balloon Game picks them: a plain word, not yet met, of the first lesson in
 * `newFrom` that has one with a Model Sentence; of those, one whose sentence is the Stage's length if it can.
 */
export function chooseNewWord(
  number: number,
  words: GameWord[],
  newFrom: string[],
  names: Record<string, string[]>,
  random: () => number,
  lexicon = lexiconOf(words),
): Sentence | null {
  const strangers = words.filter((w) => w.standing === "new" && w.authored && !w.flags.length);
  const home = rule(number).band;
  const away = (s: Sentence) => (home === null ? 0 : Math.abs(BANDS.findIndex((b) => s.tiles.length <= b.most) - home));
  for (const unit of newFrom) {
    const found = strangers.filter((w) => w.unit === unit).flatMap((w) => sentenceOf(w, lexicon, names) ?? []);
    if (!found.length) continue;
    const nearest = Math.min(...found.map(away));
    return shuffle(found.filter((s) => away(s) === nearest), random)[0];
  }
  return null;
}

export interface BattleSetup {
  /** 1 to 10. */
  number: number;
  /** As `askableSentences` gives them. */
  sentences: Sentence[];
  /** All the learner's words, with their standing, for distractors and the New Word. */
  words?: GameWord[];
  /** Lessons to take the New Word from, best first. Empty for a Stage without one. */
  newFrom?: string[];
  /** Each lesson's declared names, which keep their capitals on the Tiles. */
  names?: Record<string, string[]>;
  /** What the learner has before the Stage. */
  money?: Money;
  random: () => number;
}

/**
 * The sentences of a Stage, in the order asked: `count` of its length band, borrowing from the nearest band
 * (shorter first) when short, then repeating, never the same one twice in a row. Within a band, sentences
 * missed in an earlier Stage come first.
 */
export function chooseSentences(number: number, sentences: Sentence[], random: () => number, count = MONSTER_HEALTH): Sentence[] {
  const home = rule(number).band;
  const inBand = (b: Band) => (s: Sentence) => s.tiles.length >= b.least && s.tiles.length <= b.most;
  const missedFirst = (list: Sentence[]) => [...list.filter((s) => s.missedBefore), ...list.filter((s) => !s.missedBefore)];
  const bands = BANDS.map((b) => missedFirst(shuffle(sentences.filter(inBand(b)), random)));
  let chosen: Sentence[];
  if (home === null) {
    // Mixed: one of each length in turn, so that every length comes up.
    const turns = Array.from({ length: Math.max(...bands.map((b) => b.length)) }, (_, i) => bands.flatMap((b) => b[i] ?? []));
    chosen = shuffle(turns.flat().slice(0, count), random);
  } else {
    const order = BANDS.map((_, i) => i).sort((a, b) => Math.abs(a - home) - Math.abs(b - home) || a - b);
    chosen = order.flatMap((b) => bands[b]).slice(0, count);
  }
  const out = [...chosen];
  while (out.length && out.length < count) {
    const others = chosen.filter((s) => s !== out[out.length - 1]);
    if (!others.length) break;
    out.push(others[Math.floor(random() * others.length)]);
  }
  return out;
}

export function createBattle({ number, sentences, words = [], newFrom = [], names = {}, money = NO_MONEY, random }: BattleSetup): Battle {
  const lexicon = lexiconOf(words);
  const newWord = chooseNewWord(number, words, newFrom, names, random, lexicon);
  const plan = chooseSentences(number, sentences, random, MONSTER_HEALTH - (newWord ? 1 : 0));
  if (newWord) plan.splice(Math.floor(random() * Math.min(NEW_WORD_WITHIN, plan.length + 1)), 0, newWord);
  const [first, ...upcoming] = plan;
  const s: Battle = {
    number,
    phase: "intro",
    sentence: first,
    kind: first === newWord ? "new" : "fresh",
    tiles: [],
    placed: [],
    miss: null,
    walked: 0,
    hearts: MAX_HEARTS,
    health: MONSTER_HEALTH,
    newWord,
    upcoming,
    asked: [],
    replays: [],
    missed: [],
    xp: 0,
    money,
    earned: NO_MONEY,
    frozenFor: 0,
    clue: null,
    combo: 0,
    bestCombo: 0,
    lexicon,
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
      if (s.phase === "intro") {
        s.phase = "play";
        if (s.newWord) happened.push({ type: "introduced", word: s.newWord.word });
      }
      break;
    case "pause":
      if (playing) s.phase = "paused";
      break;
    case "resume":
      if (s.phase === "paused") s.phase = "play";
      break;
    case "tick":
      if (playing && !s.miss) walk(s, event.seconds, happened);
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
    case "type":
      if (playing && !s.miss && isTyped(s) && event.text.trim()) typed(s, event.text.trim(), happened);
      break;
    case "mineWasRight":
      if (playing && s.miss && !s.miss.reached) mineWasRight(s, happened);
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
    case "recount":
      s.money = event.money;
      break;
    case "hint":
      if (canBuy(s, "hint", event.text)) hint(s, event.text ?? "", happened);
      break;
    case "freeze":
    case "revive":
      if (canBuy(s, event.type)) buy(s, event.type, happened);
      break;
  }
  return { battle: s, happened };
}

/**
 * Enough money, and the help would help: a hint only while there is a right word still to give (in Stage 10,
 * after `text`, what is typed so far, and not the one already shown), a freeze only when none is running,
 * one more life only after the last heart.
 */
export function canBuy(s: Battle, help: Help, text = ""): boolean {
  if (!canPay(s.money, PRICES[help])) return false;
  if (help === "revive") return s.phase === "lost";
  if (s.phase !== "play" || s.miss) return false;
  if (help === "freeze") return s.frozenFor <= 0;
  if (isTyped(s)) {
    const at = typedRight(s, text);
    return at < s.sentence.tiles.length && s.clue?.at !== at;
  }
  return placedRight(s) < s.sentence.tiles.length;
}

/** How many of the Tiles placed, from the first, begin the Model Sentence. */
function placedRight(s: Battle): number {
  const built = builtWords(s).map(lower);
  const model = s.sentence.tiles.map(lower);
  let n = 0;
  while (n < built.length && built[n] === model[n]) n++;
  return n;
}

/** How many of the typed words, from the first, begin the Model Sentence. */
function typedRight(s: Battle, text: string): number {
  const typed = wordsOf(text).map(lower);
  const model = s.sentence.tiles.map(lower);
  let n = 0;
  while (n < typed.length && typed[n] === model[n]) n++;
  return n;
}

/** The words of the Tiles placed, in order. */
export const builtWords = (s: Battle): string[] => s.placed.map((id) => s.tiles.find((t) => t.id === id)!.text);

/** All the Tiles are placed. */
export const allPlaced = (s: Battle): boolean => s.placed.length === s.tiles.length;

function check(s: Battle, happened: Happening[]) {
  const built = builtWords(s);
  if (tilesAreRight(built, s.sentence.accepted)) right(s, happened);
  else miss(s, false, happened);
}

/** Marked as Tiles are: case, punctuation and contractions never count. */
function typed(s: Battle, text: string, happened: Happening[]) {
  if (isRight(text, s.sentence.accepted)) right(s, happened);
  else miss(s, false, happened, [text]);
}

/** The Monster comes closer, unless frozen. Reaching the Hero counts as a miss; then it steps back. */
function walk(s: Battle, seconds: number, happened: Happening[]) {
  const frozen = Math.min(s.frozenFor, seconds);
  // Frames do not add up to 6 seconds exactly.
  s.frozenFor = s.frozenFor - frozen < 1e-6 ? 0 : s.frozenFor - frozen;
  seconds -= frozen;
  if (seconds <= 0) return;
  s.walked = Math.min(walkSeconds(s), s.walked + seconds);
  if (s.walked >= walkSeconds(s)) miss(s, true, happened);
}

/** A replay never costs a heart, nor does the first miss on the New Word's sentence. */
function miss(s: Battle, reached: boolean, happened: Happening[], built = builtWords(s)) {
  const free = s.kind === "replay" || s.kind === "new";
  if (!free) s.hearts--;
  s.combo = 0;
  s.miss = { built, reached, costHeart: !free };
  if (!s.missed.includes(s.sentence)) s.missed = [...s.missed, s.sentence];
  s.replays = [...s.replays, s.sentence];
  happened.push({ type: "missed", sentence: s.sentence, free, reached });
}

function right(s: Battle, happened: Happening[]) {
  const firstTry = s.kind !== "replay";
  const xp = s.kind === "new" ? XP_NEW_SENTENCE : s.kind === "fresh" ? XP_MET_SENTENCE : 0;
  // As XP: once per sentence, never for a repeat or a replay.
  const coins = xp ? COINS_PER_SENTENCE : 0;
  s.xp += xp;
  s.health--;
  if (firstTry) {
    s.combo++;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
  }
  happened.push({ type: "right", sentence: s.sentence, firstTry, xp, coins });
  const diamonds = firstTry && s.combo % COMBO_FOR_DIAMOND === 0 ? 1 : 0;
  if (coins || diamonds) pay(s, { coins, diamonds }, happened);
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
    s.kind = next === s.newWord ? "new" : s.asked.includes(next) ? "repeat" : "fresh";
  } else {
    const i = Math.max(
      0,
      s.replays.findIndex((x) => x !== last),
    );
    s.sentence = s.replays[i];
    s.replays = s.replays.filter((_, j) => j !== i);
    s.kind = "replay";
  }
  s.placed = [];
  s.walked = 0;
  s.clue = null;
  s.tiles = layTiles(s);
}

function pay(s: Battle, change: Money, happened: Happening[]) {
  s.money = { coins: s.money.coins + change.coins, diamonds: s.money.diamonds + change.diamonds };
  s.earned = {
    coins: s.earned.coins + Math.max(0, change.coins),
    diamonds: s.earned.diamonds + Math.max(0, change.diamonds),
  };
  happened.push({ type: "money", change });
}

function buy(s: Battle, help: Help, happened: Happening[]) {
  happened.push({ type: "bought", help });
  pay(s, { coins: 0 - PRICES[help].coins, diamonds: 0 - PRICES[help].diamonds }, happened);
  if (help === "freeze") s.frozenFor = FREEZE_SECONDS;
  else if (help === "revive") {
    s.hearts = 1;
    s.phase = "play";
    ask(s);
  }
}

/**
 * Tiles: takes back any Tile placed after the right beginning, and places the next right one (any of identical
 * ones). Stage 10: shows the first letter of the word after the right beginning of what is typed.
 */
function hint(s: Battle, text: string, happened: Happening[]) {
  buy(s, "hint", happened);
  if (isTyped(s)) {
    const at = typedRight(s, text);
    s.clue = { at, letter: s.sentence.tiles[at][0] };
    return;
  }
  const keep = s.placed.slice(0, placedRight(s));
  const want = lower(s.sentence.tiles[keep.length]);
  const tile = s.tiles.find((t) => !keep.includes(t.id) && !t.extra && lower(t.text) === want)!;
  s.placed = [...keep, tile.id];
}

/**
 * The Tiles of the sentence and the Stage's distractors, shuffled, and not in the right order if any
 * other order exists.
 */
function layTiles(s: Battle): Tile[] {
  if (isTyped(s)) return [];
  const { tiles, accepted } = s.sentence;
  const [least, most] = rule(s.number).extras;
  const count = least + Math.floor(s.random() * (most - least + 1));
  const extras = distractors(s.sentence, count, s.lexicon, s.random);
  const all = [...tiles.map((text) => ({ text, extra: false })), ...extras.map((text) => ({ text, extra: true }))];
  let order = shuffle(all, s.random);
  const inOrder = () =>
    tilesAreRight(
      order.slice(0, tiles.length).map((t) => t.text),
      accepted,
    );
  for (let tries = 0; tries < 10 && inOrder() && new Set(tiles.map(lower)).size > 1; tries++) order = shuffle(all, s.random);
  return order.map((t, id) => ({ id, ...t }));
}

/**
 * Up to `count` wrong Tiles for a sentence: other forms of its words first (went for go, is for are),
 * then Met Words of the same part of speech as one of its words. A Tile that would let the learner build
 * any Accepted Answer in a new way is never given: no distractor makes a second right answer.
 */
export function distractors(sentence: Sentence, count: number, lexicon: Lexicon, random: () => number): string[] {
  if (count <= 0) return [];
  const own = sentence.tiles.map(lower);
  const used = own.flatMap((t) => lexicon.bySpelling.get(t) ?? []);
  // Our rules give every adjective and adverb -er and -est ("tooer"): those count only if they are words of their own.
  const isLemma = (x: string) => (lexicon.bySpelling.get(x) ?? []).some((w) => lower(w.lemma) === x);
  const formsOf = (w: GameWord) => {
    const all = spellings(w);
    const unsure = guessedSpellings(all);
    return all.filter((x) => !unsure.has(x) && (!COMPARED.has(w.pos) || x === lower(w.lemma) || isLemma(x)));
  };
  const forms = [...own.flatMap((t) => PAIRS.filter((p) => p.includes(t)).flat()), ...used.filter(allowed).flatMap(formsOf)];
  const parts = new Set(used.map((w) => w.pos));
  const kin = [...parts].flatMap((pos) => lexicon.metByPos.get(pos) ?? []).map((w) => lower(w.lemma));
  const otherTense = new Set<string>();
  for (const t of own) {
    for (const w of (lexicon.bySpelling.get(t) ?? []).filter((x) => x.pos === "v")) {
      const { present, past } = tenses(w);
      if (present.has(t)) past.forEach((f) => otherTense.add(f));
      if (past.has(t)) present.forEach((f) => otherTense.add(f));
    }
  }
  const shown = (x: string) => {
    // One plain word, never one the learner must not see, nor another tense of a verb in the sentence.
    if (wordsOf(x).join(" ") !== x || own.includes(x) || otherTense.has(x)) return false;
    return (lexicon.bySpelling.get(x) ?? []).every(allowed);
  };
  const chosen: string[] = [];
  const tried = new Set<string>();
  for (const x of [...shuffle(forms, random), ...shuffle(kin, random)]) {
    if (chosen.length >= count) break;
    if (tried.has(x)) continue;
    tried.add(x);
    if (shown(x) && !buildsAnswer(sentence, [...sentence.tiles, ...chosen], x)) chosen.push(x);
  }
  return chosen;
}

/**
 * Forms our rules could not be sure of, so they give two spellings ("visited" and "visitted",
 * "panicked" and "paniced"): one of each pair is misspelled, so neither is shown as a distractor.
 */
function guessedSpellings(forms: string[]): Set<string> {
  const out = new Set<string>();
  for (const long of forms) {
    for (const short of forms) {
      if (long.length !== short.length + 1) continue;
      const i = [...short].findIndex((c, j) => c !== long[j]);
      const at = i < 0 ? short.length : i;
      const added = long[at];
      const doubled = added === long[at - 1] || added === long[at + 1] || (added === "k" && long[at - 1] === "c");
      if (doubled && long.slice(0, at) + long.slice(at + 1) === short) out.add(long).add(short);
    }
  }
  return out;
}

/** Counts of each word. */
const bag = (words: string[]): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return counts;
};
const holds = (have: Map<string, number>, need: Map<string, number>) => [...need].every(([w, n]) => (have.get(w) ?? 0) >= n);

/**
 * True if adding `extra` to `tiles` lets some Accepted Answer be built that could not be before.
 * Compared as marked words ("don't" = "do not"), which can only find more such answers, never fewer.
 */
function buildsAnswer(sentence: Sentence, tiles: string[], extra: string): boolean {
  const before = bag(tiles.flatMap(markedWords));
  const after = bag([...tiles, extra].flatMap(markedWords));
  return sentence.accepted.some((a) => {
    const need = bag(markedWords(a));
    return holds(after, need) && !holds(before, need);
  });
}
