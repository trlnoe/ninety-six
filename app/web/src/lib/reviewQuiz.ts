/** Random two-way (EN→VI, VI→EN) multiple-choice review over learned words. Pure functions. */

import { shortGloss, shuffle } from "./games";
import type { WordProgress } from "./types";

export interface ReviewWord {
  id: string;
  lemma: string;
  pos: string;
  level: string;
  unit: string;
  ipa: string;
  gloss_vi: string;
}

export type Direction = "en2vi" | "vi2en";
export type DirectionMode = Direction | "mixed";

export interface ReviewQuestion {
  word: ReviewWord;
  direction: Direction;
  /** Shown text: the English word (en2vi) or the Vietnamese meaning (vi2en). */
  prompt: string;
  options: string[];
  answer: string;
}

export const POS_VI: Record<string, string> = {
  n: "danh từ",
  v: "động từ",
  j: "tính từ",
  r: "trạng từ",
  fw: "từ chức năng",
  u: "thán từ",
  m: "số từ",
  K: "tên riêng",
  abbr: "viết tắt",
};

/** Words the learner has met at least once (state above "new"), oldest-practised first. */
export function learnedWords(all: ReviewWord[], progress: Record<string, WordProgress>): ReviewWord[] {
  return all
    .filter((w) => progress[w.id] && progress[w.id].state !== "new")
    .sort((a, b) => progress[a.id].lastPracticedAt.localeCompare(progress[b.id].lastPracticedAt));
}

function optionText(w: ReviewWord, direction: Direction): string {
  return direction === "en2vi" ? shortGloss(w.gloss_vi) : w.lemma;
}

/**
 * Pick 3 distractors whose option text differs from the answer and from each other.
 * Same part of speech first (harder, fairer), then anything from the pool.
 */
function distractors(target: ReviewWord, pool: ReviewWord[], direction: Direction, rand: () => number): string[] {
  const answer = optionText(target, direction).toLowerCase();
  const seen = new Set([answer]);
  const out: string[] = [];
  const candidates = [
    ...shuffle(pool.filter((w) => w.pos === target.pos), rand),
    ...shuffle(pool.filter((w) => w.pos !== target.pos), rand),
  ];
  for (const w of candidates) {
    if (out.length === 3) break;
    if (w.lemma.toLowerCase() === target.lemma.toLowerCase()) continue;
    const text = optionText(w, direction);
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    out.push(text);
  }
  return out;
}

export function makeQuestion(
  word: ReviewWord,
  direction: Direction,
  distractorPool: ReviewWord[],
  rand: () => number = Math.random
): ReviewQuestion {
  const answer = optionText(word, direction);
  return {
    word,
    direction,
    prompt: direction === "en2vi" ? word.lemma : shortGloss(word.gloss_vi),
    options: shuffle([answer, ...distractors(word, distractorPool, direction, rand)], rand),
    answer,
  };
}

/**
 * A round of up to `size` questions. Words are drawn at random from the
 * least-recently-practised half of `learned`, so every word comes back over time.
 */
export function buildReviewRound(
  learned: ReviewWord[],
  distractorPool: ReviewWord[],
  mode: DirectionMode,
  size = 10,
  rand: () => number = Math.random
): ReviewQuestion[] {
  const window = learned.slice(0, Math.max(size * 2, Math.ceil(learned.length / 2)));
  return shuffle(window, rand)
    .slice(0, size)
    .map((w) => {
      const direction: Direction = mode === "mixed" ? (rand() < 0.5 ? "en2vi" : "vi2en") : mode;
      return makeQuestion(w, direction, distractorPool, rand);
    });
}
