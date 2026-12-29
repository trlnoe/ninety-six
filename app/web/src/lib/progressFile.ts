/** The learner's progress file: what is in it, and how it merges with this computer's. Pure functions. */

import { MAX_STARS, STAGES } from "./balloon/engine";
import { MAX_STARS as BATTLE_MAX_STARS, STAGES as BATTLE_STAGES } from "./battle/engine";
import { NO_MONEY } from "./money";
import { HEROES, ITEMS, type ItemId, type Outfit } from "./shop";
import type { GameSettings, LearnerStats, Money, ResourceItem, UnitProgress, WordProgress, WordState } from "./types";
import { SPOKEN_DAYS_TO_LEARN, STATE_ORDER, higherState } from "./wordState";

/** 4: the Sentence Battle's stars. 3: finished tasks and the Games. */
export const PROGRESS_FILE_VERSION = 4;

export interface UnitLinks {
  unitId: string;
  items: ResourceItem[];
}

export interface UnitDoneResources {
  unitId: string;
  urls: string[];
}

export interface GamesSection {
  /** Met Words the learner keeps out of the Games. */
  untickedWords: string[];
  /** Null if the learner never changed them. */
  settings: GameSettings | null;
  /** The best stars of each Balloon Game Stage won, from Stage 1 up. */
  balloonStars: number[];
  /** The same for the Sentence Battle. Missing from files older than version 4. */
  battleStars: number[];
  money: Money;
  /** Bought in the Shop, or found in a gift box. */
  items: ItemId[];
  /** Null if the learner never changed it. */
  outfit: Outfit | null;
  lastGiftDay: string | null;
}

export interface ProgressFile {
  schemaVersion: number;
  exportedAt: string;
  lastUnitId: string | null;
  wordProgress: WordProgress[];
  unitProgress: UnitProgress[];
  /** Links the learner added themselves. */
  customResources: UnitLinks[];
  /** Resource tasks ticked off. Missing from files older than version 3. */
  doneResources: UnitDoneResources[];
  /** Missing from files older than version 3. */
  games: GamesSection;
  stats: LearnerStats | null;
}

// Each merge keeps the better or fuller of the two sides, so importing never takes
// progress away and importing the same file twice changes nothing.

export const later = (a: string, b: string) => (a > b ? a : b);

export function union<T>(here: T[], file: T[]): T[] {
  return Array.from(new Set([...here, ...file]));
}

export function mergeWord(here: WordProgress | undefined, file: WordProgress): WordProgress {
  const mine = here ?? file;
  const spokenDays = union(mine.spokenDays, file.spokenDays).sort();
  return {
    ...file,
    ...mine,
    state: spokenDays.length >= SPOKEN_DAYS_TO_LEARN ? "used" : higherState(mine.state, file.state),
    spokenDays,
    lastPracticedAt: later(mine.lastPracticedAt, file.lastPracticedAt),
    fsrsCard: mine.fsrsCard ?? file.fsrsCard,
  };
}

/** The higher of each, never added up: importing a file twice gives nothing. */
export const mergeMoney = (here: Money, file: Money): Money => ({
  coins: Math.max(here.coins, file.coins),
  diamonds: Math.max(here.diamonds, file.diamonds),
});

/** The better result of each Stage. */
export function mergeStars(here: number[], file: number[]): number[] {
  const [long, short] = here.length >= file.length ? [here, file] : [file, here];
  return long.map((stars, i) => Math.max(stars, short[i] ?? 0));
}

export function mergeUnit(here: UnitProgress | undefined, file: UnitProgress): UnitProgress {
  if (!here) return file;
  const recent = file.updatedAt > here.updatedAt ? file : here;
  return {
    ...recent,
    completedSteps: union(here.completedSteps, file.completedSteps).sort((a, b) => a - b),
  };
}

export function mergeLinks(here: ResourceItem[], file: ResourceItem[]): ResourceItem[] {
  const known = new Set(here.map((r) => r.url));
  return [...here, ...file.filter((r) => !known.has(r.url))];
}

/** The higher XP wins whole, with its own streak; on a tie, the more recent practice day. */
export function mergeStats(here: LearnerStats | undefined, file: LearnerStats): LearnerStats {
  if (!here || file.xp > here.xp) return file;
  return file.xp === here.xp && (file.lastDay ?? "") > (here.lastDay ?? "") ? file : here;
}

/** The chosen file is damaged, or is not a progress file at all. */
export class ProgressFileError extends Error {}

type Fields = Record<string, unknown>;
const isObject = (v: unknown): v is Fields => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v !== "";
// Days and times are compared as text, so only the exact format the site writes will do.
const isTime = (v: unknown) =>
  typeof v === "string" && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString() === v;
const isDay = (v: unknown) => typeof v === "string" && isTime(`${v}T00:00:00.000Z`);
const isCount = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
const isListOf = (v: unknown, ok: (item: unknown) => boolean) => Array.isArray(v) && v.every(ok);

const isWord = (v: unknown) =>
  isObject(v) &&
  isText(v.id) &&
  STATE_ORDER.includes(v.state as WordState) &&
  isListOf(v.spokenDays, isDay) &&
  isTime(v.lastPracticedAt);

const isUnit = (v: unknown) =>
  isObject(v) && isText(v.unitId) && isCount(v.currentStep) && isListOf(v.completedSteps, isCount) && isTime(v.updatedAt);

const isLinks = (v: unknown) =>
  isObject(v) && isText(v.unitId) && isListOf(v.items, (r) => isObject(r) && isText(r.url) && isText(r.title));

const isDone = (v: unknown) => isObject(v) && isText(v.unitId) && isListOf(v.urls, isText);

const isItem = (v: unknown) => ITEMS.some((i) => i.id === v);

/** Every part known, and owned according to the same file. */
const isOutfit = (v: unknown, owned: unknown[]) =>
  isObject(v) &&
  HEROES.some((h) => h.id === v.hero) &&
  (v.hat === null || ITEMS.some((i) => i.kind === "hat" && i.id === v.hat && owned.includes(i.id))) &&
  (v.sunglasses === false || (v.sunglasses === true && owned.includes("sunglasses"))) &&
  (v.gun === "bubble" || ITEMS.some((i) => i.kind === "gun" && i.id === v.gun && owned.includes(i.id)));

/** The best stars of each Stage won, from Stage 1 up: every Stage up to the last won has some. */
const isStars = (v: unknown, most: number, stages: number) =>
  isListOf(v, (n) => isCount(n) && (n as number) >= 1 && (n as number) <= most) && (v as number[]).length <= stages;

const isGames = (v: unknown) =>
  isObject(v) &&
  isListOf(v.untickedWords, isText) &&
  isStars(v.balloonStars, MAX_STARS, STAGES) &&
  isStars(v.battleStars, BATTLE_MAX_STARS, BATTLE_STAGES) &&
  isObject(v.money) &&
  isCount(v.money.coins) &&
  isCount(v.money.diamonds) &&
  isListOf(v.items, isItem) &&
  (v.outfit === null || isOutfit(v.outfit, v.items as unknown[])) &&
  (v.lastGiftDay === null || isDay(v.lastGiftDay)) &&
  (v.settings === null || (isObject(v.settings) &&
      typeof v.settings.newWords === "boolean" &&
      (v.settings.music === undefined || typeof v.settings.music === "boolean")));

const isStats = (v: unknown) =>
  isObject(v) && isCount(v.xp) && isCount(v.streak) && (v.lastDay === null || isDay(v.lastDay));

const noGames: GamesSection = {
  untickedWords: [],
  settings: null,
  balloonStars: [],
  battleStars: [],
  money: NO_MONEY,
  items: [],
  outfit: null,
  lastGiftDay: null,
};

/** Check a whole progress file before any of it is used. Throws ProgressFileError. */
export function parseProgressFile(rawJson: string): ProgressFile {
  let data: unknown;
  try {
    data = JSON.parse(rawJson);
  } catch {
    throw new ProgressFileError("not JSON");
  }
  if (!isObject(data)) throw new ProgressFileError("not a progress file");
  // Only words are in every version; other sections may be missing, but never malformed.
  const file = {
    lastUnitId: null,
    unitProgress: [],
    customResources: [],
    doneResources: [],
    stats: null,
    ...data,
    games: isObject(data.games ?? {}) ? { ...noGames, ...(data.games as object | undefined) } : data.games,
  };
  // Typed by section, so a new one cannot be added to the file without a check.
  const ok: Record<Exclude<keyof ProgressFile, "exportedAt">, boolean> = {
    schemaVersion: isCount(data.schemaVersion),
    wordProgress: isListOf(data.wordProgress, isWord),
    lastUnitId: file.lastUnitId === null || isText(file.lastUnitId),
    unitProgress: isListOf(file.unitProgress, isUnit),
    customResources: isListOf(file.customResources, isLinks),
    doneResources: isListOf(file.doneResources, isDone),
    games: isGames(file.games),
    stats: file.stats === null || isStats(file.stats),
  };
  const broken = Object.entries(ok).find(([, fine]) => !fine);
  if (broken) throw new ProgressFileError(`bad ${broken[0]}`);
  return file as unknown as ProgressFile;
}
