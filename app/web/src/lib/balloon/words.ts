/** Get the learner's words ready for a Stage. Pure functions. */

import type { MapWord, UnitProgress, UnitSummary, WordProgress } from "../types";
import { isMet } from "../wordState";
import type { GameWord } from "./engine";

/** Steps in a lesson; it is finished once all are done. Old progress may hold a sixth step. */
const LESSON_STEPS = 5;

interface Learner {
  progress: Record<string, WordProgress>;
  /** Met Words the learner has not unticked. */
  playable: Set<string>;
  /** Words missed in earlier Stages. */
  missed: string[];
}

export function gameWords(map: MapWord[], units: UnitSummary[], learner: Learner): GameWord[] {
  const authored = new Set(units.filter((u) => u.authored).map((u) => u.id));
  const missed = new Set(learner.missed);
  return map.map((w) => ({
    ...w,
    standing: learner.playable.has(w.id) ? "met" : isMet(learner.progress[w.id]) ? "unticked" : "new",
    authored: authored.has(w.unit),
    missedBefore: missed.has(w.id),
  }));
}

/** For a trial: every plain word of the first lesson counts as met, and no other. */
export function trialWords(map: MapWord[], units: UnitSummary[]): GameWord[] {
  const lesson = map.filter((w) => w.unit === units[0].id && !w.flags.length);
  return lesson.map((w) => ({ ...w, standing: "met", authored: true, missedBefore: false }));
}

/** Lessons to take New Words from: the unfinished one opened last, then the authored ones after it. */
export function lessonsForNewWords(
  units: Pick<UnitSummary, "id" | "authored">[],
  progress: Record<string, UnitProgress>
): string[] {
  // Lessons still to be written are passed over, even if the learner looked into one.
  const written = units.filter((u) => u.authored).map((u) => u.id);
  const opened = Object.values(progress)
    .filter((u) => written.includes(u.unitId))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const finished = (u: UnitProgress) => new Set(u.completedSteps.filter((s) => s >= 1 && s <= LESSON_STEPS)).size >= LESSON_STEPS;
  const place = (u: UnitProgress | undefined) => (u ? written.indexOf(u.unitId) : -1);
  const unfinished = opened.find((u) => !finished(u));
  // With none open, go on after the last one; with nothing opened at all, start at the first.
  const from = unfinished ? place(unfinished) : place(opened[0]) + 1;
  return written.slice(from);
}
