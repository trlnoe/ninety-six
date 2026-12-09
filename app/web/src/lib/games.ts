/** Quiz generation and spoken-answer scoring for the lesson mini-games. Pure functions. */

import type { UnitBundle, WordItem } from "./types";

export type QuestionKind = "meaning" | "gap" | "listen";

export interface Question {
  kind: QuestionKind;
  wordId: string;
  /** What is shown (VI gloss, sentence with a blank) or spoken (listen). */
  prompt: string;
  /** Optional helper line (Vietnamese translation of the sentence). */
  hint?: string;
  options: string[];
  answer: string;
}

export function shuffle<T>(items: T[], rand: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** First sense of a gloss, short enough for a quiz card. */
export function shortGloss(gloss: string): string {
  return gloss.split(";")[0].trim();
}

function forms(w: WordItem): string[] {
  return Array.from(new Set([w.lemma, ...w.inflections].map((f) => f.toLowerCase())));
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Replace the first occurrence of any form of `w` in `sentence` with a blank. */
export function blankOut(sentence: string, w: WordItem): { text: string; removed: string } | null {
  // Longest forms first so "looking" wins over "look".
  for (const f of forms(w).sort((a, b) => b.length - a.length)) {
    const re = new RegExp(`(^|[^A-Za-z'])(${escapeRe(f)})(?=$|[^A-Za-z'])`, "i");
    const m = sentence.match(re);
    if (m && m.index !== undefined) {
      const start = m.index + m[1].length;
      const removed = sentence.slice(start, start + m[2].length);
      return { text: sentence.slice(0, start) + "_____" + sentence.slice(start + m[2].length), removed };
    }
  }
  return null;
}

function distractors(target: WordItem, pool: WordItem[], n: number, rand: () => number): WordItem[] {
  const others = pool.filter((w) => w.id !== target.id && w.lemma.toLowerCase() !== target.lemma.toLowerCase());
  const samePos = shuffle(others.filter((w) => w.pos === target.pos), rand);
  const rest = shuffle(others.filter((w) => w.pos !== target.pos), rand);
  const seen = new Set<string>([target.lemma.toLowerCase()]);
  const out: WordItem[] = [];
  for (const w of [...samePos, ...rest]) {
    if (out.length >= n) break;
    if (seen.has(w.lemma.toLowerCase())) continue;
    seen.add(w.lemma.toLowerCase());
    out.push(w);
  }
  return out;
}

/**
 * Build one question per word (cycling kinds), so a round touches every word in the unit.
 * Sentences come from the word's own example and, for authored units, from dialogue lines.
 */
export function buildRound(unit: UnitBundle, rand: () => number = Math.random): Question[] {
  const words = unit.word_details;
  const lines = (unit.conversations ?? []).flatMap((c) => c.lines);
  const kinds: QuestionKind[] = ["meaning", "gap", "listen"];
  const questions: Question[] = [];

  shuffle(words, rand).forEach((w, i) => {
    let kind = kinds[i % kinds.length];
    // Recognition-only words only get the meaning card.
    if (w.dialogue_exempt) kind = "meaning";
    const wrong = distractors(w, words, 3, rand);

    if (kind === "gap") {
      // Prefer a dialogue line (real context), fall back to the example sentence.
      const candidates = shuffle(
        [
          ...lines.map((l) => ({ en: l.text, vi: l.vi })),
          ...(w.natural_example ? [{ en: w.natural_example, vi: w.example_vi ?? undefined }] : []),
        ],
        rand,
      );
      for (const c of candidates) {
        const blank = blankOut(c.en, w);
        if (!blank) continue;
        questions.push({
          kind,
          wordId: w.id,
          prompt: blank.text,
          hint: c.vi,
          answer: blank.removed.toLowerCase(),
          options: shuffle([blank.removed.toLowerCase(), ...wrong.map((d) => d.lemma.toLowerCase())], rand),
        });
        return;
      }
      kind = "meaning";
    }

    if (kind === "listen") {
      questions.push({
        kind,
        wordId: w.id,
        prompt: w.lemma,
        hint: shortGloss(w.gloss_vi),
        answer: w.lemma,
        options: shuffle([w.lemma, ...wrong.map((d) => d.lemma)], rand),
      });
      return;
    }

    questions.push({
      kind: "meaning",
      wordId: w.id,
      prompt: shortGloss(w.gloss_vi),
      hint: w.pos,
      answer: w.lemma,
      options: shuffle([w.lemma, ...wrong.map((d) => d.lemma)], rand),
    });
  });

  return questions;
}

// --- spoken answers --------------------------------------------------------------

const NUMBER_WORDS: Record<string, string> = {
  "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five",
  "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten", "20": "twenty",
};

const CONTRACTION_TAILS: [RegExp, string][] = [
  [/^(\w+)n't$/, "not"],
  [/^(\w+)'ll$/, "will"],
  [/^(\w+)'re$/, "are"],
  [/^(\w+)'ve$/, "have"],
  [/^(\w+)'m$/, "am"],
  [/^(\w+)'d$/, "would"],
];

/** Lowercase word tokens, digits spelled out, contractions expanded ("I'll" -> "i will"). */
export function normalizeTokens(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.toLowerCase().replace(/[’]/g, "'").match(/[a-z0-9']+/g) ?? []) {
    const t = raw.replace(/^'+|'+$/g, "");
    if (!t) continue;
    if (t === "can't") {
      out.push("can", "not");
      continue;
    }
    if (t === "won't") {
      out.push("will", "not");
      continue;
    }
    const tail = CONTRACTION_TAILS.find(([re]) => re.test(t));
    if (tail) {
      out.push(t.replace(tail[0], "$1"), tail[1]);
      continue;
    }
    // Possessive / "is": keep the base word only ("Jake's" -> "jake", "it's" -> "it").
    const base = t.endsWith("'s") ? t.slice(0, -2) : t.replace(/'/g, "");
    out.push(NUMBER_WORDS[base] ?? base);
  }
  return out;
}

export interface SpokenScore {
  /** 0–100: share of the expected words that were heard. */
  score: number;
  missing: string[];
}

/** Bag-of-words recall of `expected` inside `heard` — forgiving of order and ASR noise. */
export function scoreSpoken(expected: string, heard: string): SpokenScore {
  const want = normalizeTokens(expected);
  if (want.length === 0) return { score: 100, missing: [] };
  const got = new Map<string, number>();
  for (const t of normalizeTokens(heard)) got.set(t, (got.get(t) ?? 0) + 1);
  const missing: string[] = [];
  let hits = 0;
  for (const t of want) {
    const n = got.get(t) ?? 0;
    if (n > 0) {
      hits++;
      got.set(t, n - 1);
    } else {
      missing.push(t);
    }
  }
  return { score: Math.round((hits / want.length) * 100), missing };
}

/** Which of `words` were said in `heard` (any inflected form). */
export function wordsHeard(words: WordItem[], heard: string): string[] {
  const toks = new Set(normalizeTokens(heard));
  const low = heard.toLowerCase();
  return words
    .filter((w) => forms(w).some((f) => toks.has(f) || (/[\s-]/.test(f) && low.includes(f))))
    .map((w) => w.id);
}

/** First letters of each word: "I'll be right back" -> "I'_ b_ r____ b___". */
export function firstLetterHint(sentence: string): string {
  return sentence.replace(/[A-Za-z]+/g, (w) => w[0] + "_".repeat(Math.max(0, w.length - 1)));
}

export function youglishUrl(phrase: string): string {
  return `https://youglish.com/pronounce/${encodeURIComponent(phrase)}/english/us`;
}
