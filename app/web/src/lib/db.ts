import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  LearnerStats,
  RecordingEntry,
  ResourceItem,
  UnitProgress,
  WordProgress,
  WordState,
} from "./types";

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
    value: { unitId: string; items: ResourceItem[] };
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

export const XP_PER_WRITTEN_SENTENCE = 3;

const STATE_ORDER: WordState[] = ["new", "seen", "recognised", "recalled", "used"];

export async function getAllWordProgress(): Promise<Record<string, WordProgress>> {
  const db = await getDB();
  const rows = await db.getAll("wordProgress");
  const map: Record<string, WordProgress> = {};
  for (const r of rows) map[r.id] = r;
  return map;
}

export async function markWordState(id: string, targetState: WordState, spokenToday = false): Promise<WordProgress> {
  const db = await getDB();
  const existing = await db.get("wordProgress", id);
  const today = new Date().toISOString().slice(0, 10);
  const spokenDays = new Set(existing?.spokenDays ?? []);
  if (spokenToday) spokenDays.add(today);

  // Rule: "used" only when produced in spoken sentence on 2 different days
  let finalState: WordState = targetState;
  if (spokenToday && spokenDays.size >= 2) {
    finalState = "used";
  } else if (existing) {
    const oldIdx = STATE_ORDER.indexOf(existing.state);
    const newIdx = STATE_ORDER.indexOf(finalState);
    if (oldIdx > newIdx) finalState = existing.state;
  }

  const next: WordProgress = {
    id,
    state: finalState,
    spokenDays: Array.from(spokenDays),
    lastPracticedAt: new Date().toISOString(),
    fsrsCard: existing?.fsrsCard,
  };
  await db.put("wordProgress", next);
  return next;
}

/** The learner wrote a valid sentence with this word in review. Writing is not speaking: no spoken day. */
export async function recordWrittenSentence(id: string): Promise<WordProgress> {
  const next = await markWordState(id, "recalled");
  await addXp(XP_PER_WRITTEN_SENTENCE);
  return next;
}

export async function getCustomResources(unitId: string): Promise<ResourceItem[]> {
  const db = await getDB();
  const row = await db.get("customResources", unitId);
  return row?.items ?? [];
}

export async function addCustomResource(unitId: string, item: ResourceItem): Promise<ResourceItem[]> {
  const db = await getDB();
  const existing = await getCustomResources(unitId);
  const next = [{ ...item, isCustom: true, checked_at: new Date().toISOString().slice(0, 10) }, ...existing];
  await db.put("customResources", { unitId, items: next });
  return next;
}

export async function removeCustomResource(unitId: string, url: string): Promise<ResourceItem[]> {
  const db = await getDB();
  const existing = await getCustomResources(unitId);
  const next = existing.filter((r) => r.url !== url);
  await db.put("customResources", { unitId, items: next });
  return next;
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
  const db = await getDB();
  const existing = await db.get("unitProgress", unitId);
  const doneSet = new Set(existing?.completedSteps ?? []);
  if (completedStep !== undefined) doneSet.add(completedStep);

  const next: UnitProgress = {
    unitId,
    currentStep,
    completedSteps: Array.from(doneSet).sort((a, b) => a - b),
    updatedAt: new Date().toISOString(),
  };
  await db.put("unitProgress", next);
  await db.put("meta", { key: "lastUnitId", value: unitId });
  return next;
}

export async function getLastActiveUnitId(): Promise<string | null> {
  const db = await getDB();
  const row = await db.get("meta", "lastUnitId");
  return typeof row?.value === "string" ? row.value : null;
}

export async function exportProgressJson(): Promise<string> {
  const db = await getDB();
  const wordProgress = await db.getAll("wordProgress");
  const unitProgress = await db.getAll("unitProgress");
  const customResources = await db.getAll("customResources");
  const lastUnitId = await getLastActiveUnitId();
  const statsRow = await db.get("meta", "stats");
  return JSON.stringify(
    {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      lastUnitId,
      wordProgress,
      unitProgress,
      customResources,
      stats: statsRow?.value ?? null,
    },
    null,
    2
  );
}

export async function importProgressJson(rawJson: string): Promise<number> {
  const data = JSON.parse(rawJson) as {
    lastUnitId?: string | null;
    wordProgress?: WordProgress[];
    unitProgress?: UnitProgress[];
    customResources?: { unitId: string; items: ResourceItem[] }[];
    stats?: LearnerStats | null;
  };
  const db = await getDB();
  let count = 0;
  if (Array.isArray(data.wordProgress)) {
    const tx = db.transaction("wordProgress", "readwrite");
    for (const wp of data.wordProgress) {
      await tx.store.put(wp);
      count++;
    }
    await tx.done;
  }
  if (Array.isArray(data.unitProgress)) {
    const tx = db.transaction("unitProgress", "readwrite");
    for (const up of data.unitProgress) {
      await tx.store.put(up);
    }
    await tx.done;
  }
  if (Array.isArray(data.customResources)) {
    const tx = db.transaction("customResources", "readwrite");
    for (const cr of data.customResources) {
      await tx.store.put(cr);
    }
    await tx.done;
  }
  if (data.lastUnitId) {
    await db.put("meta", { key: "lastUnitId", value: data.lastUnitId });
  }
  if (data.stats && typeof data.stats.xp === "number") {
    await db.put("meta", { key: "stats", value: data.stats });
  }
  return count;
}

// --- XP & daily streak (kept in the "meta" store, never leaves the browser) ---------

function dayString(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export async function getStats(): Promise<LearnerStats> {
  const db = await getDB();
  const row = await db.get("meta", "stats");
  const stats = (row?.value as LearnerStats | undefined) ?? { xp: 0, streak: 0, lastDay: null };
  // A streak is broken if the last practice day is before yesterday.
  const yesterday = dayString(new Date(Date.now() - 86_400_000));
  if (stats.lastDay && stats.lastDay < yesterday) return { ...stats, streak: 0 };
  return stats;
}

export async function addXp(amount: number): Promise<LearnerStats> {
  const db = await getDB();
  const current = await getStats();
  const today = dayString();
  const yesterday = dayString(new Date(Date.now() - 86_400_000));
  let streak = current.streak;
  if (current.lastDay !== today) {
    streak = current.lastDay === yesterday ? streak + 1 : 1;
  }
  const next: LearnerStats = { xp: current.xp + amount, streak, lastDay: today };
  await db.put("meta", { key: "stats", value: next });
  return next;
}

/** Resource tasks the learner ticked off, per unit (keyed by URL). */
export async function getDoneResources(unitId: string): Promise<string[]> {
  const db = await getDB();
  const row = await db.get("meta", `doneResources:${unitId}`);
  return (row?.value as string[] | undefined) ?? [];
}

export async function toggleDoneResource(unitId: string, url: string): Promise<string[]> {
  const db = await getDB();
  const done = new Set(await getDoneResources(unitId));
  if (done.has(url)) done.delete(url);
  else done.add(url);
  const next = Array.from(done);
  await db.put("meta", { key: `doneResources:${unitId}`, value: next });
  return next;
}
