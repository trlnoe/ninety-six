import { describe, expect, it } from "vitest";
import { searchWords } from "./wordSearch";

const words = [
  { lemma: "vein", gloss_vi: "tĩnh mạch (động vật)" },
  { lemma: "birdhouse", gloss_vi: "tổ gỗ" },
  { lemma: "bird", gloss_vi: "con chim" },
  { lemma: "animal", gloss_vi: "động vật, con vật" },
  { lemma: "road", gloss_vi: "đường" },
  { lemma: "aunt", gloss_vi: "dì" },
  { lemma: "go", gloss_vi: "đi" },
];
const found = (q: string) => searchWords(words, q).map((w) => w.lemma);

describe("searching for a word", () => {
  it("puts the exact English word first, then words that start with it", () => {
    expect(found("bird")).toEqual(["bird", "birdhouse"]);
    expect(found(" BIRD ")).toEqual(["bird", "birdhouse"]);
  });

  it("finds Vietnamese meanings typed with or without accents", () => {
    expect(found("động vật")).toEqual(["vein", "animal"]);
    expect(found("dong vat")).toEqual(["vein", "animal"]);
    expect(found("duong")).toEqual(["road"]);
    expect(found("con chim".normalize("NFD"))).toEqual(["bird"]);
  });

  it("respects accents once the learner types them", () => {
    expect(found("dì")).toEqual(["aunt"]);
    expect(found("đi")).toEqual(["go"]);
    expect(found("di")).toEqual(["aunt", "go"]);
  });

  it("does not care where the tone mark is typed", () => {
    const peace = [{ lemma: "peace", gloss_vi: "hoà bình, sự yên ổn" }, { lemma: "health", gloss_vi: "sức khỏe" }];
    const find = (q: string) => searchWords(peace, q).map((w) => w.lemma);
    for (const q of ["hòa bình", "hoà bình", "hòa", "hoà"]) expect(find(q)).toEqual(["peace"]);
    for (const q of ["khỏe", "khoẻ"]) expect(find(q)).toEqual(["health"]);
  });

  it("still finds words typed with only some of the accents", () => {
    expect(found("động vat")).toEqual(["vein", "animal"]);
  });

  it("finds nothing for an empty search", () => {
    expect(found("  ")).toEqual([]);
  });
});
