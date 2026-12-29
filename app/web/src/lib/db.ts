import { openDB, type DBSchema, type IDBPDatabase, type StoreNames } from "idb";
import { today, yesterday } from "./day";
import {
  PROGRESS_FILE_VERSION,
  later,
  mergeLinks,
  mergeMoney,
  mergeStars,
  mergeStats,
  mergeUnit,
  mergeWord,
  parseProgressFile,
  union,
  type ProgressFile,
  type UnitLinks,
} from "./progressFile";
import { NO_MONEY } from "./money";
import * as shop from "./shop";
import type { Belongings, Hero, ItemId, Outfit } from "./shop";
import type {
  GameSettings,
  LearnerStats,
  Money,
  RecordingEntry,
  ResourceItem,
  UnitProgress,
  WordProgress,
  WordState,
} from "./types";
import { SPOKEN_DAYS_TO_LEARN, higherState, isMet } from "./wordState";

export { ProgressFileError } from "./progressFile";

interface NinetySixDB extends DBSchema {
  wordProgress: {
    key: string;
    value: WordProgress;
  };
  unitProgress: {
    key: string; // unitId
    value: UnitProgress;
  };
  customResources: {
    key: string; // unitId
    value: UnitLinks;
  };
  recordings: {
    key: string;
    value: RecordingEntry;
    indexes: { "by-unit": string };
  };
  meta: {
    key: string;
    value: { key: string; value: unknown };
  };
}

let dbPromise: Promise<IDBPDatabase<NinetySixDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<NinetySixDB>> {
  if (!dbPromise) {
    dbPromise = openDB<NinetySixDB>("ninety-six-db", 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("wordProgress")) {
          db.createObjectStore("wordProgress", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("unitProgress")) {
          db.createObjectStore("unitProgress", { keyPath: "unitId" });
        }
        if (!db.objectStoreNames.contains("customResources")) {
          db.createObjectStore("customResources", { keyPath: "unitId" });
        }
        if (!db.objectStoreNames.contains("recordings")) {
          const rec = db.createObjectStore("recordings", { keyPath: "id" });
          rec.createIndex("by-unit", "unitId");
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      },
    });
    if (typeof navigator !== "undefined" && navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }
  }
  return dbPromise;
}

/**
 * Change one row, reading and writing it in one transaction: a change made in between
 * (an import, another tab) can then never be overwritten.
 */
async function updateRow<S extends StoreNames<NinetySixDB>>(
  store: S,
  key: string,
  change: (row: NinetySixDB[S]["value"] | undefined) => NinetySixDB[S]["value"]
): Promise<void> {
  const tx = (await getDB()).transaction(store, "readwrite");
  await tx.store.put(change(await tx.store.get(key)));
  await tx.done;
}

export const XP_PER_WRITTEN_SENTENCE = 3;

export async function getAllWordProgress(): Promise<Record<string, WordProgress>> {
  const db = await getDB();
  const rows = await db.getAll("wordProgress");
  const map: Record<string, WordProgress> = {};
  for (const r of rows) map[r.id] = r;
  return map;
}

export async function markWordState(id: string, targetState: WordState, spokenToday = false): Promise<WordProgress> {
  let next!: WordProgress;
  await updateRow("wordProgress", id, (existing) => {
    const spokenDays = new Set(existing?.spokenDays ?? []);
    if (spokenToday) spokenDays.add(today());
    const learned = spokenToday && spokenDays.size >= SPOKEN_DAYS_TO_LEARN;
    return (next = {
      id,
      state: learned ? "used" : higherState(existing?.state ?? "new", targetState),
      spokenDays: Array.from(spokenDays),
      lastPracticedAt: new Date().toISOString(),
      fsrsCard: existing?.fsrsCard,
    });
  });
  return next;
}

const UNTICKED = "untickedWords";

/** A list kept in the "meta" store; empty until something is saved. */
const listIn = (row: { value: unknown } | undefined) => (row?.value as string[] | undefined) ?? [];

/** Met Words the learner lets the Games use: all of them, except those they unticked. */
export async function getGameWordIds(): Promise<Set<string>> {
  const tx = (await getDB()).transaction(["wordProgress", "meta"]);
  const [rows, row] = await Promise.all([
    tx.objectStore("wordProgress").getAll(),
    tx.objectStore("meta").get(UNTICKED),
  ]);
  const unticked = new Set(listIn(row));
  return new Set(rows.filter((w) => isMet(w) && !unticked.has(w.id)).map((w) => w.id));
}

/** The learner says they have met these words: new ones become "seen", better-known ones stay as they are. */
export async function tickWords(ids: string[]): Promise<void> {
  const tx = (await getDB()).transaction(["wordProgress", "meta"], "readwrite");
  const words = tx.objectStore("wordProgress");
  const meta = tx.objectStore("meta");
  for (const id of ids) {
    const existing = await words.get(id);
    if (isMet(existing)) continue;
    await words.put({ spokenDays: [], ...existing, id, state: "seen", lastPracticedAt: new Date().toISOString() });
  }
  const back = new Set(ids);
  const unticked = listIn(await meta.get(UNTICKED));
  await meta.put({ key: UNTICKED, value: unticked.filter((id) => !back.has(id)) });
  await tx.done;
}

/** Keep these words out of the Games. Their progress and review are not touched. */
export async function untickWords(ids: string[]): Promise<void> {
  await updateRow("meta", UNTICKED, (row) => ({
    key: UNTICKED,
    value: union(listIn(row), ids),
  }));
}

/**
 * The learner wrote a valid sentence with this word in review, or built its Model Sentence in the Sentence Battle.
 * Writing is not speaking: no spoken day.
 */
export async function recordWrittenSentence(id: string, xp = XP_PER_WRITTEN_SENTENCE): Promise<WordProgress> {
  const next = await markWordState(id, "recalled");
  if (xp > 0) await addXp(xp);
  return next;
}

/** The learner found this word in a Game. Playing is not speaking: no spoken day. */
export async function recordGameAnswer(id: string, xp: number): Promise<void> {
  await markWordState(id, "recognised");
  await updateRow("meta", MISSED, (row) => ({ key: MISSED, value: listIn(row).filter((x) => x !== id) }));
  if (xp > 0) await addXp(xp);
}

const MISSED = "missedWords";

/** Words missed in a Game and not right first time since, so that the next Stage can bring them back. */
export async function getMissedWords(): Promise<string[]> {
  return listIn(await (await getDB()).get("meta", MISSED));
}

export async function recordGameMiss(id: string): Promise<void> {
  await updateRow("meta", MISSED, (row) => ({ key: MISSED, value: union(listIn(row), [id]) }));
}

const BATTLE_MISSED = "battleMissed";

/**
 * Words whose Model Sentence was missed in the Sentence Battle and not right first time since, apart from the
 * Balloon Game's: missing a word's meaning says nothing about building its sentence. Kept on this device only.
 */
export async function getBattleMisses(): Promise<string[]> {
  return listIn(await (await getDB()).get("meta", BATTLE_MISSED));
}

export async function recordBattleMiss(id: string): Promise<void> {
  await updateRow("meta", BATTLE_MISSED, (row) => ({ key: BATTLE_MISSED, value: union(listIn(row), [id]) }));
}

/** A sentence built right first time: its word is recalled, and the sentence is no longer favoured. */
export async function recordBattleAnswer(id: string, xp: number): Promise<WordProgress> {
  const next = await recordWrittenSentence(id, xp);
  await updateRow("meta", BATTLE_MISSED, (row) => ({ key: BATTLE_MISSED, value: listIn(row).filter((x) => x !== id) }));
  return next;
}

const SETTINGS = "gameSettings";

export async function getGameSettings(): Promise<GameSettings> {
  const row = await (await getDB()).get("meta", SETTINGS);
  return (row?.value as GameSettings | undefined) ?? { newWords: true };
}

/** Changes only the settings given and keeps the others. */
export async function saveGameSettings(change: Partial<GameSettings>): Promise<void> {
  const settings = { ...(await getGameSettings()), ...change };
  await (await getDB()).put("meta", { key: SETTINGS, value: settings });
}

const BALLOON_STARS = "balloonStars";
const starsIn = (row: { value: unknown } | undefined) => (row?.value as number[] | undefined) ?? [];

/** The best stars of each Balloon Game Stage won, from Stage 1 up. */
export async function getBalloonStars(): Promise<number[]> {
  return starsIn(await (await getDB()).get("meta", BALLOON_STARS));
}

/** The learner won a Balloon Game Stage. A worse result than before changes nothing. */
export const recordStars = (stage: number, stars: number) => keepBest(BALLOON_STARS, stage, stars);

const BATTLE_STARS = "battleStars";

/** The best stars of each Sentence Battle Stage won, from Stage 1 up. */
export async function getBattleStars(): Promise<number[]> {
  return starsIn(await (await getDB()).get("meta", BATTLE_STARS));
}

/** The learner won a Sentence Battle Stage. A worse result than before changes nothing. */
export const recordBattleStars = (stage: number, stars: number) => keepBest(BATTLE_STARS, stage, stars);

async function keepBest(key: string, stage: number, stars: number): Promise<void> {
  await updateRow("meta", key, (row) => {
    const best = [...starsIn(row)];
    best[stage - 1] = Math.max(best[stage - 1] ?? 0, stars);
    return { key, value: best };
  });
}

const MONEY = "money";
const moneyIn = (row: { value: unknown } | undefined) =>
  (row?.value as Money | undefined) ?? NO_MONEY;

export async function getMoney(): Promise<Money> {
  return moneyIn(await (await getDB()).get("meta", MONEY));
}

/** Add what was earned, or take what was paid (below zero). It never leaves less than nothing. */
export async function changeMoney(change: Money): Promise<void> {
  await updateRow("meta", MONEY, (row) => {
    const { coins, diamonds } = moneyIn(row);
    const value = { coins: Math.max(0, coins + change.coins), diamonds: Math.max(0, diamonds + change.diamonds) };
    return { key: MONEY, value };
  });
}

const ITEMS = "ownedItems";
const OUTFIT = "outfit";
const LAST_GIFT_DAY = "lastGiftDay";

type MetaRow = { value: unknown } | undefined;
const itemsIn = (row: MetaRow) => (row?.value as ItemId[] | undefined) ?? [];
const outfitIn = (row: MetaRow) => (row?.value as Outfit | undefined) ?? null;
const giftDayIn = (row: MetaRow) => (row?.value as string | undefined) ?? null;

async function belongingsIn(get: (key: string) => Promise<MetaRow>): Promise<Belongings> {
  return {
    money: moneyIn(await get(MONEY)),
    items: itemsIn(await get(ITEMS)),
    outfit: outfitIn(await get(OUTFIT)) ?? shop.FIRST_OUTFIT,
    lastGiftDay: giftDayIn(await get(LAST_GIFT_DAY)),
  };
}

export async function getBelongings(): Promise<Belongings> {
  const { store } = (await getDB()).transaction("meta");
  return belongingsIn((key) => store.get(key));
}

/** One deal, all of it or none: nothing can come between looking at the money and taking it. */
async function deal(make: (has: Belongings) => Belongings | null): Promise<Belongings | null> {
  const tx = (await getDB()).transaction("meta", "readwrite");
  const has = await belongingsIn((key) => tx.store.get(key));
  const after = make(has);
  if (after) {
    await tx.store.put({ key: MONEY, value: after.money });
    await tx.store.put({ key: ITEMS, value: after.items });
    // Never the first outfit by itself: importing on a new computer must still bring the learner's own.
    if (after.outfit !== has.outfit) await tx.store.put({ key: OUTFIT, value: after.outfit });
    if (after.lastGiftDay) await tx.store.put({ key: LAST_GIFT_DAY, value: after.lastGiftDay });
  }
  await tx.done;
  return after;
}

// Each returns what the learner has afterwards, or null, with nothing changed, if the deal cannot be made.
export const buyItem = (id: ItemId) => deal((has) => shop.buyItem(has, id));
export const openGiftBox = (random = Math.random) => deal((has) => shop.openGiftBox(has, random));
export const takeDailyGift = (random = Math.random) => deal((has) => shop.takeDailyGift(has, today(), random));
export const buyDiamond = () => deal(shop.buyDiamond);
export const wearItem = (id: ItemId, on: boolean) => deal((has) => shop.wearItem(has, id, on));
export const chooseHero = (hero: Hero) => deal((has) => shop.chooseHero(has, hero));

export async function getCustomResources(unitId: string): Promise<ResourceItem[]> {
  const db = await getDB();
  const row = await db.get("customResources", unitId);
  return row?.items ?? [];
}

export async function addCustomResource(unitId: string, item: ResourceItem): Promise<ResourceItem[]> {
  let items: ResourceItem[] = [];
  await updateRow("customResources", unitId, (row) => {
    items = [{ ...item, isCustom: true, checked_at: today() }, ...(row?.items ?? [])];
    return { unitId, items };
  });
  return items;
}

export async function removeCustomResource(unitId: string, url: string): Promise<ResourceItem[]> {
  let items: ResourceItem[] = [];
  await updateRow("customResources", unitId, (row) => {
    items = (row?.items ?? []).filter((r) => r.url !== url);
    return { unitId, items };
  });
  return items;
}

export async function saveRecording(entry: RecordingEntry): Promise<void> {
  const db = await getDB();
  await db.put("recordings", entry);
}

export async function getUnitRecordings(unitId: string): Promise<RecordingEntry[]> {
  const db = await getDB();
  return db.getAllFromIndex("recordings", "by-unit", unitId);
}

export async function getUnitProgress(unitId: string): Promise<UnitProgress | null> {
  const db = await getDB();
  return (await db.get("unitProgress", unitId)) ?? null;
}

export async function getAllUnitProgress(): Promise<Record<string, UnitProgress>> {
  const db = await getDB();
  const rows = await db.getAll("unitProgress");
  const map: Record<string, UnitProgress> = {};
  for (const r of rows) map[r.unitId] = r;
  return map;
}

export async function saveUnitStep(
  unitId: string,
  currentStep: number,
  completedStep?: number
): Promise<UnitProgress> {
  const tx = (await getDB()).transaction(["unitProgress", "meta"], "readwrite");
  const units = tx.objectStore("unitProgress");
  const existing = await units.get(unitId);
  const doneSet = new Set(existing?.completedSteps ?? []);
  if (completedStep !== undefined) doneSet.add(completedStep);

  const next: UnitProgress = {
    unitId,
    currentStep,
    completedSteps: Array.from(doneSet).sort((a, b) => a - b),
    updatedAt: new Date().toISOString(),
  };
  await units.put(next);
  await tx.objectStore("meta").put({ key: "lastUnitId", value: unitId });
  await tx.done;
  return next;
}

export async function getLastActiveUnitId(): Promise<string | null> {
  const db = await getDB();
  const row = await db.get("meta", "lastUnitId");
  return typeof row?.value === "string" ? row.value : null;
}

const DONE_RESOURCES = "doneResources:";

export async function exportProgressJson(): Promise<string> {
  const db = await getDB();
  const doneKeys = IDBKeyRange.bound(DONE_RESOURCES, `${DONE_RESOURCES}\uffff`);
  const file: ProgressFile = {
    schemaVersion: PROGRESS_FILE_VERSION,
    exportedAt: new Date().toISOString(),
    lastUnitId: await getLastActiveUnitId(),
    wordProgress: await db.getAll("wordProgress"),
    unitProgress: await db.getAll("unitProgress"),
    customResources: await db.getAll("customResources"),
    doneResources: (await db.getAll("meta", doneKeys)).map((row) => ({
      unitId: row.key.slice(DONE_RESOURCES.length),
      urls: listIn(row),
    })),
    games: {
      untickedWords: listIn(await db.get("meta", UNTICKED)),
      settings: ((await db.get("meta", SETTINGS))?.value as GameSettings | undefined) ?? null,
      balloonStars: starsIn(await db.get("meta", BALLOON_STARS)),
      battleStars: starsIn(await db.get("meta", BATTLE_STARS)),
      money: moneyIn(await db.get("meta", MONEY)),
      items: itemsIn(await db.get("meta", ITEMS)),
      outfit: outfitIn(await db.get("meta", OUTFIT)),
      lastGiftDay: giftDayIn(await db.get("meta", LAST_GIFT_DAY)),
    },
    stats: ((await db.get("meta", "stats"))?.value as LearnerStats | undefined) ?? null,
  };
  return JSON.stringify(file, null, 2);
}

/**
 * Merge a progress file into this browser, all or nothing. Returns how many words the file held.
 * Throws ProgressFileError if it is damaged or not a progress file.
 */
export async function importProgressJson(rawJson: string): Promise<number> {
  const file = parseProgressFile(rawJson);
  const db = await getDB();
  const tx = db.transaction(["wordProgress", "unitProgress", "customResources", "meta"], "readwrite");
  const words = tx.objectStore("wordProgress");
  const units = tx.objectStore("unitProgress");
  const links = tx.objectStore("customResources");
  const meta = tx.objectStore("meta");
  try {
    // Before units are merged: which side opened a lesson last?
    const lastHere = (await meta.get("lastUnitId"))?.value as string | undefined;
    const openedHere = lastHere ? ((await units.get(lastHere))?.updatedAt ?? "") : "";
    const openedInFile = file.unitProgress.find((u) => u.unitId === file.lastUnitId)?.updatedAt ?? "";
    if (file.lastUnitId && (!lastHere || openedInFile > openedHere)) {
      await meta.put({ key: "lastUnitId", value: file.lastUnitId });
    }

    for (const w of file.wordProgress) await words.put(mergeWord(await words.get(w.id), w));
    for (const u of file.unitProgress) await units.put(mergeUnit(await units.get(u.unitId), u));
    for (const { unitId, items } of file.customResources) {
      await links.put({ unitId, items: mergeLinks((await links.get(unitId))?.items ?? [], items) });
    }
    for (const { unitId, urls } of file.doneResources) {
      const key = DONE_RESOURCES + unitId;
      const here = listIn(await meta.get(key));
      await meta.put({ key, value: union(here, urls) });
    }
    const untickedHere = listIn(await meta.get(UNTICKED));
    await meta.put({ key: UNTICKED, value: union(untickedHere, file.games.untickedWords) });
    if (file.games.settings && !(await meta.get(SETTINGS))) {
      await meta.put({ key: SETTINGS, value: file.games.settings });
    }
    const starsHere = starsIn(await meta.get(BALLOON_STARS));
    await meta.put({ key: BALLOON_STARS, value: mergeStars(starsHere, file.games.balloonStars) });
    const battleHere = starsIn(await meta.get(BATTLE_STARS));
    await meta.put({ key: BATTLE_STARS, value: mergeStars(battleHere, file.games.battleStars) });
    const moneyHere = moneyIn(await meta.get(MONEY));
    await meta.put({ key: MONEY, value: mergeMoney(moneyHere, file.games.money) });
    await meta.put({ key: ITEMS, value: union(itemsIn(await meta.get(ITEMS)), file.games.items) });
    if (file.games.outfit && !(await meta.get(OUTFIT))) await meta.put({ key: OUTFIT, value: file.games.outfit });
    if (file.games.lastGiftDay) {
      const day = later(giftDayIn(await meta.get(LAST_GIFT_DAY)) ?? "", file.games.lastGiftDay);
      await meta.put({ key: LAST_GIFT_DAY, value: day });
    }
    if (file.stats) {
      const here = (await meta.get("stats"))?.value as LearnerStats | undefined;
      await meta.put({ key: "stats", value: mergeStats(here, file.stats) });
    }
    await tx.done;
  } catch (e) {
    tx.done.catch(() => {});
    try {
      tx.abort();
    } catch {
      // The browser already aborted it.
    }
    throw e;
  }
  return file.wordProgress.length;
}

// --- XP & daily streak (kept in the "meta" store, never leaves the browser) ---------

export async function getStats(): Promise<LearnerStats> {
  const db = await getDB();
  return currentStats((await db.get("meta", "stats"))?.value);
}

function currentStats(saved: unknown): LearnerStats {
  const stats = (saved as LearnerStats | undefined) ?? { xp: 0, streak: 0, lastDay: null };
  // A streak is broken if the last practice day is before yesterday.
  if (stats.lastDay && stats.lastDay < yesterday()) return { ...stats, streak: 0 };
  return stats;
}

export async function addXp(amount: number): Promise<LearnerStats> {
  let next!: LearnerStats;
  await updateRow("meta", "stats", (row) => {
    const current = currentStats(row?.value);
    let streak = current.streak;
    if (current.lastDay !== today()) {
      streak = current.lastDay === yesterday() ? streak + 1 : 1;
    }
    next = { xp: current.xp + amount, streak, lastDay: today() };
    return { key: "stats", value: next };
  });
  return next;
}

/** Resource tasks the learner ticked off, per unit (keyed by URL). */
export async function getDoneResources(unitId: string): Promise<string[]> {
  const db = await getDB();
  const row = await db.get("meta", DONE_RESOURCES + unitId);
  return listIn(row);
}

export async function toggleDoneResource(unitId: string, url: string): Promise<string[]> {
  const key = DONE_RESOURCES + unitId;
  let urls: string[] = [];
  await updateRow("meta", key, (row) => {
    const done = new Set(listIn(row));
    if (!done.delete(url)) done.add(url);
    urls = Array.from(done);
    return { key, value: urls };
  });
  return urls;
}
