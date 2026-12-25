/** Find words by English spelling or Vietnamese meaning. Pure functions. */

const TONES = "\u0300\u0301\u0303\u0309\u0323";
const ACCENTS = /[\u0300-\u036f]/g;
/** One spelling for both ways of placing a tone mark: "hòa" and "hoà" are the same word. */
const sameTones = (s: string) =>
  s.normalize("NFD").replace(new RegExp(`([${TONES}])([aeiouy]+)`, "g"), "$2$1").normalize("NFC");
const plain = (s: string) => s.normalize("NFD").replace(ACCENTS, "").replace(/đ/g, "d");

/**
 * Best matches first: the exact word, then words starting with the query, then whole words in the
 * meaning, then anything containing it. Accents count if typed, unless nothing is found with them.
 */
export function searchWords<W extends { lemma: string; gloss_vi: string }>(words: W[], query: string): W[] {
  const typed = query.trim().toLowerCase();
  if (!typed) return [];
  const exact = plain(typed) === typed.normalize("NFD") ? [] : ranked(words, typed, sameTones);
  return exact.length ? exact : ranked(words, typed, plain);
}

function ranked<W extends { lemma: string; gloss_vi: string }>(words: W[], query: string, fold: (s: string) => string) {
  const q = fold(query);
  const rank = (w: W): number => {
    const lemma = w.lemma.toLowerCase();
    const gloss = fold(w.gloss_vi.toLowerCase());
    if (lemma === q) return 0;
    if (lemma.startsWith(q)) return 1;
    if (` ${gloss.replace(/[^\p{L}\p{N}]+/gu, " ")} `.includes(` ${q} `)) return 2;
    return lemma.includes(q) || gloss.includes(q) ? 3 : 4;
  };
  return words
    .map((w) => ({ w, r: rank(w) }))
    .filter(({ r }) => r < 4)
    .sort((a, b) => a.r - b.r)
    .map(({ w }) => w);
}
