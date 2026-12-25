/** Find words by English spelling or Vietnamese meaning. Pure functions. */

const DIACRITICS = /[\u0300-\u036f]/g;
const plain = (s: string) => s.normalize("NFD").replace(DIACRITICS, "").replace(/đ/g, "d");

/**
 * Best matches first: the exact word, then words starting with the query, then whole words in the
 * meaning, then anything containing it. Typed without accents, "dong vat" also finds "động vật".
 */
export function searchWords<W extends { lemma: string; gloss_vi: string }>(words: W[], query: string): W[] {
  const q = query.normalize("NFC").trim().toLowerCase();
  if (!q) return [];
  const fold = plain(q) === q ? plain : (s: string) => s;

  const rank = (w: W): number => {
    const lemma = w.lemma.toLowerCase();
    const gloss = fold(w.gloss_vi.normalize("NFC").toLowerCase());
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
