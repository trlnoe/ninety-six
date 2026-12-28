import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { MapWord, UnitSummary } from "../types";
import { acceptedAnswers, answerLine, endMark, isRight, tilesAreRight, tilesOf } from "./marking";

const published: MapWord[] = JSON.parse(readFileSync("public/data/word_map.json", "utf-8"));
const units: UnitSummary[] = JSON.parse(readFileSync("public/data/index.json", "utf-8")).units;
const namesOf = new Map(units.map((u) => [u.id, u.names ?? []]));
/** Every authored word: the ones with a Model Sentence and its translation. */
const modelWords = published.filter((w) => w.example && w.example_vi);

describe("Tiles", () => {
  it("keep a contraction whole and never make punctuation a Tile", () => {
    expect(tilesOf("Don't forget your book.")).toEqual(["don't", "forget", "your", "book"]);
    expect(tilesOf("Can I sit here? — Sure!")).toEqual(["can", "I", "sit", "here", "sure"]);
    expect(tilesOf("Open your mouth and say 'ah'.")).toEqual(["open", "your", "mouth", "and", "say", "ah"]);
    expect(tilesOf("Santa said, 'Ho ho ho!' and left.", ["Santa"])).toEqual(["Santa", "said", "ho", "ho", "ho", "and", "left"]);
  });

  it("show the first word in lower case unless it is I or a declared name", () => {
    expect(tilesOf("Look at that dog!")[0]).toBe("look");
    expect(tilesOf("I think so.")[0]).toBe("I");
    expect(tilesOf("I'm tired.")[0]).toBe("I'm");
    expect(tilesOf("Jake is late again.", ["Boy", "Jake"])[0]).toBe("Jake");
    expect(tilesOf("Ms. Rivera is here.", ["Ms. Rivera"]).slice(0, 2)).toEqual(["Ms", "Rivera"]);
  });

  it("show every word that begins a sentence in lower case, so capitals never tell the order", () => {
    expect(tilesOf("Oh! You scared me!")).toEqual(["oh", "you", "scared", "me"]);
    expect(tilesOf("Thanks. It's fine.")).toEqual(["thanks", "it's", "fine"]);
    expect(tilesOf("Wait... Are you sure?")).toEqual(["wait", "are", "you", "sure"]);
    expect(tilesOf("She said, \"Go home.\"")).toEqual(["she", "said", "go", "home"]);
  });

  it("keep the capitals of words always written so, at the start of a sentence too", () => {
    expect(tilesOf("Sorry. TV is off.")).toEqual(["sorry", "TV", "is", "off"]);
    expect(tilesOf("OK, let's go.")).toEqual(["OK", "let's", "go"]);
    expect(tilesOf("T-shirts are cheap.")[0]).toBe("T-shirts");
    const proper = (w: string) => ["Monday", "Mondays"].includes(w);
    expect(tilesOf("Yes. Monday is fine.", [], proper)).toEqual(["yes", "Monday", "is", "fine"]);
    expect(tilesOf("Mondays are long.", [], proper)[0]).toBe("Mondays");
    // A title's full stop ends no sentence.
    expect(tilesOf("I met Mr. Smith.")).toEqual(["I", "met", "Mr", "Smith"]);
  });

  it("keep the capitals of names inside the sentence", () => {
    expect(tilesOf("Do you know Jake?")).toEqual(["do", "you", "know", "Jake"]);
  });

  it("make an answer line with a capital first letter", () => {
    expect(answerLine(["look", "at", "that", "dog"])).toBe("Look at that dog");
    expect(endMark("Are you ready? — Yep, let's go.")).toBe(".");
    expect(endMark("Can I sit here? — Sure!")).toBe("!");
    expect(endMark("Do you want some?")).toBe("?");
  });
});

describe("marking", () => {
  const book = ["Don't forget your book."];

  it("accepts the Tiles in the right order and nothing else", () => {
    expect(tilesAreRight(["don't", "forget", "your", "book"], book)).toBe(true);
    expect(tilesAreRight(["forget", "don't", "your", "book"], book)).toBe(false);
    expect(tilesAreRight(["don't", "forget", "book"], book)).toBe(false);
    expect(tilesAreRight([], book)).toBe(false);
  });

  it("accepts another order only when it is another Accepted Answer", () => {
    const answers = ["Yesterday I went home.", "I went home yesterday."];
    expect(tilesAreRight(["I", "went", "home", "yesterday"], answers)).toBe(true);
    expect(tilesAreRight(["home", "I", "went", "yesterday"], answers)).toBe(false);
  });

  it("treats identical Tiles as the same Tile", () => {
    const answers = ["What do you want to do?"];
    const tiles = tilesOf(answers[0]);
    const swapped = [tiles[0], tiles[5], tiles[2], tiles[3], tiles[4], tiles[1]];
    expect(swapped).toEqual(tiles);
    expect(tilesAreRight(swapped, answers)).toBe(true);
  });

  it("accepts long forms for contractions when typing", () => {
    expect(isRight("do not forget your book", book)).toBe(true);
    expect(isRight("I am tired", ["I'm tired."])).toBe(true);
    expect(isRight("It is so big", ["It's so big."])).toBe(true);
    expect(isRight("I cannot swim", ["I can't swim."])).toBe(true);
    expect(isRight("I can not swim", ["I can't swim."])).toBe(true);
    expect(isRight("We will not go", ["We won't go."])).toBe(true);
    expect(isRight("let us go", ["Let's go!"])).toBe(true);
  });

  it("never marks wrong for case, commas, end marks, extra spaces or curly apostrophes", () => {
    expect(isRight("  DON’T   forget your BOOK ", book)).toBe(true);
    expect(isRight("Are you ready Yep let's go", ["Are you ready? — Yep, let's go."])).toBe(true);
  });

  it("keeps a possessive apart from 'is'", () => {
    expect(isRight("Jake is book", ["Jake's book."])).toBe(false);
  });

  it("has no typo tolerance", () => {
    expect(isRight("Dont forget your book", book)).toBe(false);
    expect(isRight("Don't forgot your book", book)).toBe(false);
  });
});

describe("the published Model Sentences", () => {
  it("are all 1,056 authored ones", () => {
    expect(modelWords).toHaveLength(1056);
  });

  it("are right when built from their own Tiles in order, and when typed as written", () => {
    for (const w of modelWords) {
      const answers = acceptedAnswers(w);
      const tiles = tilesOf(answers[0], namesOf.get(w.unit));
      expect(tiles.length, w.id).toBeGreaterThan(0);
      expect(tilesAreRight(tiles, answers), w.id).toBe(true);
      expect(isRight(answers[0], answers), w.id).toBe(true);
      expect(isRight(answers[0].toLowerCase().replace(/[.,!?—]/g, " "), answers), w.id).toBe(true);
    }
  });

  it("are wrong with two different Tiles swapped", () => {
    for (const w of modelWords) {
      const answers = acceptedAnswers(w);
      const tiles = tilesOf(answers[0], namesOf.get(w.unit));
      const i = tiles.findIndex((t, k) => k > 0 && t.toLowerCase() !== tiles[0].toLowerCase());
      if (i < 0) continue;
      const swapped = [...tiles];
      [swapped[0], swapped[i]] = [swapped[i], swapped[0]];
      expect(tilesAreRight(swapped, answers), w.id).toBe(false);
    }
  });

  it("split into the length bands the Stages expect", () => {
    const bands = { short: 0, middle: 0, long: 0 };
    for (const w of modelWords) {
      const n = tilesOf(w.example ?? "").length;
      bands[n <= 5 ? "short" : n <= 7 ? "middle" : "long"]++;
    }
    // Every band has enough sentences for a Stage of 6 (decisions.md 2026-12-28 lists the counts).
    expect(Math.min(bands.short, bands.middle, bands.long)).toBeGreaterThan(100);
  });
});
