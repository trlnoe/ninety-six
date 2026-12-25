/** The ladder a word climbs, from New Word to Learned Word. */

import type { WordState } from "./types";

export const STATE_ORDER: WordState[] = ["new", "seen", "recognised", "recalled", "used"];

/** A Met Word: encountered at least once, in a lesson or by ticking. */
export const isMet = (word: { state: WordState } | undefined): boolean => word !== undefined && word.state !== "new";

/** A word is learned ("used") once spoken in self-made sentences on this many different days. */
export const SPOKEN_DAYS_TO_LEARN = 2;

export function higherState(a: WordState, b: WordState): WordState {
  return STATE_ORDER.indexOf(a) >= STATE_ORDER.indexOf(b) ? a : b;
}
