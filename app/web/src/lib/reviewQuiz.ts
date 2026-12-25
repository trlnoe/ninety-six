/** Random two-way (EN→VI, VI→EN) multiple-choice review over learned words. Pure functions. */

import { shortGloss, shuffle } from "./games";
import type { WordProgress } from "./types";
import { isMet } from "./wordState";

export interface ReviewWord {
  id: string;
  lemma: string;
  pos: string;
  level: string;
  unit: string;
  ipa: string;
  gloss_vi: string;
  inflections?: string[];
  example?: string | null;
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
    .filter((w) => isMet(progress[w.id]))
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
  size?: number,
  rand: () => number = Math.random
): ReviewQuestion[] {
  const pool =
    size && size < learned.length
      ? shuffle(learned.slice(0, Math.max(size * 2, Math.ceil(learned.length / 2))), rand).slice(0, size)
      : shuffle(learned, rand);
  return pool.map((w) => {
    const direction: Direction = mode === "mixed" ? (rand() < 0.5 ? "en2vi" : "vi2en") : mode;
    return makeQuestion(w, direction, distractorPool, rand);
  });
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function getExpectedForms(word: ReviewWord): string[] {
  const forms = new Set<string>([word.lemma.trim()]);
  for (const inf of word.inflections ?? []) {
    if (inf.trim()) forms.add(inf.trim());
  }
  return Array.from(forms).sort((a, b) => b.length - a.length);
}

/** Mask the target word (or its inflection) in `word.example` for fill-in-the-blank. */
export function makeClozePrompt(word: ReviewWord): { masked: string; answer: string; expectedForms: string[] } {
  const expectedForms = getExpectedForms(word);
  const sentence = (word.example ?? "").trim();
  if (sentence) {
    for (const form of expectedForms) {
      const re = new RegExp(`\\b(${escapeRegExp(form)})\\b`, "i");
      const m = sentence.match(re);
      if (m) {
        return {
          masked: sentence.replace(re, "_____"),
          answer: m[1],
          expectedForms,
        };
      }
    }
  }
  return {
    masked: `Hãy điền từ tiếng Anh có nghĩa là "${shortGloss(word.gloss_vi)}": _____`,
    answer: word.lemma,
    expectedForms,
  };
}

/** Check that a learner's written sentence has >= 4 words and uses the target word. */
export function validateWrittenSentence(
  sentence: string,
  word: ReviewWord
): { ok: boolean; reason?: string } {
  const trimmed = sentence.trim();
  const tokens: string[] = trimmed.toLowerCase().match(/[a-z']+/g) ?? [];
  if (tokens.length < 4) {
    return { ok: false, reason: "Hãy viết một câu đầy đủ ít nhất 4 từ tiếng Anh." };
  }
  const expected = getExpectedForms(word).map((f) => f.toLowerCase());
  const normalized = trimmed.toLowerCase();
  const used = expected.some((form) =>
    form.includes(" ") ? normalized.includes(form) : tokens.includes(form)
  );
  if (!used) {
    return {
      ok: false,
      reason: `Câu chưa có từ "${word.lemma}" (hoặc dạng biến đổi của nó).`,
    };
  }
  return { ok: true };
}
