/**
 * Marking for the Sentence Battle: splitting an Accepted Answer into Tiles, and deciding
 * whether what the learner built or typed is right. Pure functions.
 *
 * A sentence is compared as a list of words: case, punctuation and extra spaces never
 * count, and a contraction equals its long form ("don't" = "do not"). No typo tolerance.
 */

import type { MapWord } from "../types";

/** Curly quotes and apostrophes typed by phones, made straight. */
const straighten = (text: string): string => text.replace(/[‘’ʼ`]/g, "'").replace(/[“”]/g, '"');

/**
 * One word as written, without surrounding punctuation or quotes ("'ah'." -> "ah",
 * "ho!'" -> "ho"). An apostrophe inside a word stays ("don't"); one at either end is a quote.
 */
const bareWord = (raw: string): string => raw.replace(/^[^A-Za-z0-9]+/, "").replace(/[^A-Za-z0-9]+$/, "");

/** The words of a sentence as written: no punctuation, no empty pieces. */
export function wordsOf(sentence: string): string[] {
  return straighten(sentence).split(/\s+/).map(bareWord).filter(Boolean);
}

/** Words ending with a full stop that does not end the sentence ("Mr. Smith"). */
const ABBREVIATIONS = new Set(["mr", "mrs", "ms", "dr", "st", "jr", "sr", "vs", "etc"]);

/**
 * The Tiles of an Accepted Answer, in order. A contraction is one Tile; punctuation is never a Tile.
 * A word that begins a sentence, anywhere in the answer ("Oh! You scared me!", "He said, 'Ho ho!'"), is shown
 * in lower case, so that capitals never tell the order. It keeps its capital if it is "I" (or "I'm"), one of
 * the lesson's `names`, a word written so (TV, OK, T-shirt), or one `proper` says is always written with one
 * (Monday, English). Capitals inside a sentence stay as written.
 */
export function tilesOf(answer: string, names: string[] = [], proper: (word: string) => boolean = () => false): string[] {
  const nameWords = new Set(names.flatMap(wordsOf));
  const tiles: string[] = [];
  let starts = true;
  for (const raw of straighten(answer).split(/\s+/).filter(Boolean)) {
    const word = bareWord(raw);
    if (word) {
      const opensQuote = /^["']/.test(raw);
      const keep =
        word === "I" ||
        word.startsWith("I'") ||
        nameWords.has(word) ||
        /[A-Z]/.test(word.slice(1)) ||
        /^[A-Z]-/.test(word) ||
        proper(word);
      tiles.push((starts || opensQuote) && !keep ? word.charAt(0).toLowerCase() + word.slice(1) : word);
    }
    // A dash or quote on its own changes nothing; "Mr." ends no sentence.
    if (word) starts = /[.?!]["')\]]*$/.test(raw) && !ABBREVIATIONS.has(word.toLowerCase());
    else if (/[.?!]/.test(raw)) starts = true;
  }
  return tiles;
}

/** The answer line while building: the placed Tiles with the first letter in capitals. */
export function answerLine(tiles: string[]): string {
  const line = tiles.join(" ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** The end mark of a sentence (. ? !), "." if it has none. */
export function endMark(sentence: string): "." | "?" | "!" {
  const last = straighten(sentence).trim().replace(/["')\]]+$/, "").slice(-1);
  return last === "?" || last === "!" ? last : ".";
}

const NEGATIVES: Record<string, string[]> = {
  "can't": ["can", "not"], cannot: ["can", "not"], "won't": ["will", "not"],
  "shan't": ["shall", "not"], "ain't": ["ain't"],
};
/** Words whose "'s" is "is" ("it's"), not a possessive ("Jake's"). */
const IS_HEADS = new Set(["it", "he", "she", "that", "what", "there", "who", "where", "how", "here"]);
const SUFFIXES: Record<string, string> = { "'m": "am", "'re": "are", "'ve": "have", "'ll": "will", "'d": "would" };

/** One word in its long, lower-case form: "Don't" -> ["do", "not"], "it's" -> ["it", "is"]. */
function longForm(word: string): string[] {
  const w = word.toLowerCase();
  if (w in NEGATIVES) return NEGATIVES[w];
  if (w.endsWith("n't")) return [w.slice(0, -3), "not"];
  if (w === "let's") return ["let", "us"];
  if (w.endsWith("'s") && IS_HEADS.has(w.slice(0, -2))) return [w.slice(0, -2), "is"];
  for (const [suffix, full] of Object.entries(SUFFIXES)) {
    if (w.endsWith(suffix) && w.length > suffix.length) return [w.slice(0, -suffix.length), full];
  }
  return [w];
}

/** A sentence reduced to what is marked: its words, lower case, contractions in long form. */
export function markedWords(sentence: string): string[] {
  return wordsOf(sentence).flatMap(longForm);
}

const sameWords = (a: string[], b: string[]): boolean => a.length === b.length && a.every((w, i) => w === b[i]);

/** True if the text (typed, or Tiles joined with spaces) says the same as any Accepted Answer. */
export function isRight(text: string, accepted: string[]): boolean {
  const given = markedWords(text);
  return given.length > 0 && accepted.some((answer) => sameWords(given, markedWords(answer)));
}

/** True if the Tiles, in the order placed, make any Accepted Answer. */
export const tilesAreRight = (placed: string[], accepted: string[]): boolean => isRight(placed.join(" "), accepted);

/** A word's Accepted Answers: its Model Sentence first, then any a teacher added. */
export function acceptedAnswers(word: Pick<MapWord, "example" | "accepted">): string[] {
  return [word.example ?? "", ...(word.accepted ?? [])].filter((s) => s.trim() !== "");
}
