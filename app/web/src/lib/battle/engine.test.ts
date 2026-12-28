import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { GameWord } from "../balloon/engine";
import type { MapWord, UnitSummary } from "../types";
import {
  type Battle,
  type BattleEvent,
  type Happening,
  MAX_HEARTS,
  MONSTER_HEALTH,
  type Sentence,
  askableSentences,
  builtWords,
  chooseSentences,
  createBattle,
  openStages,
  step,
} from "./engine";

/** The same "random" numbers every run (mulberry32). */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let next = 0;
const word = (example: string, part: Partial<GameWord> = {}): GameWord => {
  const n = next++;
  return {
    id: `w${n}|n`, lemma: `w${n}`, pos: "n", unit: "U1", level: "L1", ipa: "", gloss_vi: `nghĩa ${n}`,
    inflections: [], example, example_vi: `câu ${n}`, flags: [], standing: "met", authored: true, missedBefore: false,
    ...part,
  };
};
/** Sentences of `length` words each. */
const sentencesOf = (length: number, count: number): Sentence[] =>
  askableSentences(Array.from({ length: count }, (_, i) => word(`${Array.from({ length }, (_, j) => `s${length}x${i}y${j}`).join(" ")}.`)));

/** A Stage being played, with everything that happened so far. */
class Play {
  battle: Battle;
  log: Happening[] = [];
  constructor(sentences: Sentence[], seed = 1, number = 1) {
    this.battle = createBattle({ number, sentences, random: seeded(seed) });
  }
  /** Every sentence asked so far, in order. */
  get asked(): Sentence[] {
    return [...this.battle.asked, this.battle.sentence];
  }
  send(event: BattleEvent): Happening[] {
    const { battle, happened } = step(this.battle, event);
    this.battle = battle;
    this.log.push(...happened);
    return happened;
  }
  begin() {
    this.send({ type: "start" });
    return this;
  }
  /** Place the Tiles in this order of words; identical words may be any of their Tiles. */
  build(words: string[]) {
    for (const w of words) {
      const tile = this.battle.tiles.find((t) => t.text === w && !this.battle.placed.includes(t.id))!;
      this.send({ type: "place", tile: tile.id });
    }
  }
  answerRight() {
    this.build(this.battle.sentence.tiles);
    return this.send({ type: "check" });
  }
  answerWrong() {
    this.build([...this.battle.sentence.tiles].reverse());
    return this.send({ type: "check" });
  }
}

describe("choosing the sentences", () => {
  it("asks six sentences of up to five words in Stage 1", () => {
    const play = new Play([...sentencesOf(3, 8), ...sentencesOf(5, 8), ...sentencesOf(6, 8)]);
    const plan = [play.battle.sentence, ...play.battle.upcoming];
    expect(plan).toHaveLength(MONSTER_HEALTH);
    expect(new Set(plan).size).toBe(MONSTER_HEALTH);
    expect(plan.every((s) => s.tiles.length <= 5)).toBe(true);
  });

  it("borrows longer sentences when short ones run out", () => {
    const plan = chooseSentences(1, [...sentencesOf(4, 2), ...sentencesOf(7, 3), ...sentencesOf(9, 5)], seeded(2));
    expect(plan.map((s) => s.tiles.length).sort()).toEqual([4, 4, 7, 7, 7, 9]);
  });

  it("repeats when there are too few, never the same twice in a row", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const plan = chooseSentences(1, sentencesOf(3, 2), seeded(seed));
      expect(plan).toHaveLength(MONSTER_HEALTH);
      plan.forEach((s, i) => expect(s).not.toBe(plan[i - 1]));
    }
  });

  it("lays the Tiles out of order", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { battle } = new Play(sentencesOf(3, 6), seed);
      expect(battle.tiles.map((t) => t.text)).not.toEqual(battle.sentence.tiles);
      expect(battle.tiles.map((t) => t.text).sort()).toEqual([...battle.sentence.tiles].sort());
    }
  });
});

describe("which sentences may be asked", () => {
  const plain = word("I like the dog.");

  it("uses Met Words' Model Sentences that have a translation", () => {
    const unmet = word("You like the cat.", { standing: "new" });
    const unticked = word("We like the bird.", { standing: "unticked" });
    const untranslated = word("They like the fish.", { example_vi: undefined });
    const none = word("", { example: null });
    expect(askableSentences([plain, unmet, unticked, untranslated, none]).map((s) => s.word)).toEqual([plain]);
  });

  it("never uses a sentence with an offensive word anywhere in it", () => {
    const rude = word("Go away.", { lemma: "damn", inflections: ["damned"], flags: ["offensive"], standing: "new" });
    const withRude = word("I damned the dog.");
    const ownRude = word("Damn it!", { flags: ["offensive"] });
    expect(askableSentences([plain, rude, withRude, ownRude]).map((s) => s.word)).toEqual([plain]);
  });

  it("uses a sensitive or slang word's sentence only once that word is met", () => {
    const sensitive = word("No.", { lemma: "beer", flags: ["sensitive"], standing: "new" });
    const slang = word("No.", { lemma: "dude", flags: ["slang"], standing: "unticked" });
    const metSlang = word("Hey, bro!", { lemma: "bro", flags: ["slang"] });
    const withSensitive = word("I like beer.");
    const withSlang = word("Hi, dude.");
    const withMetSlang = word("My bro is here.");
    expect(askableSentences([plain, sensitive, slang, metSlang, withSensitive, withSlang, withMetSlang]).map((s) => s.word)).toEqual([
      plain,
      metSlang,
      withMetSlang,
    ]);
  });

  it("keeps capitals for the lesson's names", () => {
    const named = word("Boy likes the dog.", { unit: "U7" });
    const [s] = askableSentences([named], { U7: ["Boy"] });
    expect(s.tiles).toEqual(["Boy", "likes", "the", "dog"]);
    expect(askableSentences([named])[0].tiles[0]).toBe("boy");
  });
});

describe("a Stage", () => {
  it("is won by six right sentences, with three stars and 3 XP each", () => {
    const play = new Play(sentencesOf(4, 10)).begin();
    for (let i = 0; i < MONSTER_HEALTH; i++) {
      expect(play.battle.health).toBe(MONSTER_HEALTH - i);
      const [h] = play.answerRight();
      expect(h).toMatchObject({ type: "right", firstTry: true, xp: 3 });
    }
    expect(play.battle.phase).toBe("won");
    expect(play.log.at(-1)).toEqual({ type: "won", stars: MAX_HEARTS });
    expect(play.battle.xp).toBe(18);
    expect(play.battle.bestCombo).toBe(6);
  });

  it("does nothing before it starts or while paused", () => {
    const play = new Play(sentencesOf(4, 10));
    play.build(play.battle.sentence.tiles);
    expect(play.battle.placed).toEqual([]);
    play.begin().send({ type: "pause" });
    play.build(play.battle.sentence.tiles);
    expect(play.battle.placed).toEqual([]);
    play.send({ type: "resume" });
    play.answerRight();
    expect(play.battle.health).toBe(MONSTER_HEALTH - 1);
  });

  it("places a Tile once, takes it back, and checks only once something is placed", () => {
    const play = new Play(sentencesOf(4, 10)).begin();
    const [a, b] = play.battle.tiles;
    play.send({ type: "check" });
    expect(play.log).toEqual([]);
    play.send({ type: "place", tile: a.id });
    play.send({ type: "place", tile: a.id });
    play.send({ type: "place", tile: b.id });
    expect(play.battle.placed).toEqual([a.id, b.id]);
    play.send({ type: "remove", tile: a.id });
    expect(builtWords(play.battle)).toEqual([b.text]);
    play.send({ type: "place", tile: 99 });
    expect(play.battle.placed).toEqual([b.id]);
  });

  it("takes either of two identical Tiles", () => {
    const sentences = askableSentences([word("The dog saw the cat."), word("A b c d."), word("E f g h.")]);
    for (let seed = 1; seed <= 20; seed++) {
      const play = new Play(sentences, seed).begin();
      while (play.battle.sentence.word.example !== "The dog saw the cat.") play.answerRight();
      const id = (w: string) => play.battle.tiles.find((t) => t.text === w)!.id;
      const [first, second] = play.battle.tiles.filter((t) => t.text === "the").map((t) => t.id);
      for (const tile of [second, id("dog"), id("saw"), first, id("cat")]) play.send({ type: "place", tile });
      expect(play.send({ type: "check" })[0].type).toBe("right");
    }
  });

  it("accepts the other right wordings", () => {
    const other = word("I do not know.", { accepted: ["I don't know."] });
    const play = new Play(askableSentences([other, word("A b c."), word("D e f.")]), 1).begin();
    while (play.battle.sentence.word !== other) play.answerRight();
    play.build(["I", "do", "not", "know"]);
    expect(play.send({ type: "check" })[0].type).toBe("right");
  });

  it("costs a heart for a wrong check, shows the Model Sentence, and asks it again at the end, free", () => {
    const play = new Play(sentencesOf(4, 10)).begin();
    const missed = play.battle.sentence;
    expect(play.answerWrong()).toEqual([{ type: "missed", sentence: missed, free: false }]);
    expect(play.battle.hearts).toBe(MAX_HEARTS - 1);
    expect(play.battle.miss).toMatchObject({ built: [...missed.tiles].reverse(), costHeart: true });
    // Nothing can be changed until the learner goes on.
    const placed = play.battle.placed;
    play.send({ type: "remove", tile: placed[0] });
    play.send({ type: "check" });
    expect(play.battle.placed).toEqual(placed);
    expect(play.battle.hearts).toBe(MAX_HEARTS - 1);
    play.send({ type: "next" });
    for (let i = 0; i < MONSTER_HEALTH - 1; i++) play.answerRight();
    expect(play.battle.sentence).toBe(missed);
    expect(play.battle.kind).toBe("replay");
    expect(play.battle.phase).toBe("play");
    // In the replay a miss is free, and the sentence comes back until it is right.
    expect(play.answerWrong()[0]).toMatchObject({ free: true });
    play.send({ type: "next" });
    expect(play.battle.sentence).toBe(missed);
    const [h] = play.answerRight();
    expect(h).toMatchObject({ type: "right", firstTry: false, xp: 0 });
    expect(play.log.at(-1)).toEqual({ type: "won", stars: 2 });
    expect(play.battle.missed).toEqual([missed]);
    expect(play.battle.combo).toBe(0);
  });

  it("'Câu của tui cũng đúng' gives the heart back and attacks, for nothing, and the sentence is not asked again", () => {
    const play = new Play(sentencesOf(4, 10)).begin();
    play.answerRight();
    const missed = play.battle.sentence;
    play.answerWrong();
    expect(play.send({ type: "mineWasRight" })).toEqual([{ type: "mineWasRight", sentence: missed }]);
    expect(play.battle.hearts).toBe(MAX_HEARTS);
    expect(play.battle.health).toBe(MONSTER_HEALTH - 2);
    expect(play.battle.combo).toBe(0);
    expect(play.battle.missed).toEqual([]);
    expect(play.battle.sentence).not.toBe(missed);
    while (play.battle.phase === "play") play.answerRight();
    expect(play.asked.filter((s) => s === missed)).toHaveLength(1);
    expect(play.battle.xp).toBe(15);
    expect(play.log.at(-1)).toEqual({ type: "won", stars: MAX_HEARTS });
    // Only after a miss.
    expect(play.send({ type: "mineWasRight" })).toEqual([]);
  });

  it("is lost after three misses, but the last heart can still be won back", () => {
    const play = new Play(sentencesOf(4, 10)).begin();
    for (let i = 0; i < MAX_HEARTS; i++) {
      play.answerWrong();
      if (i < MAX_HEARTS - 1) play.send({ type: "next" });
    }
    expect(play.battle.hearts).toBe(0);
    expect(play.battle.phase).toBe("play");
    play.send({ type: "mineWasRight" });
    expect(play.battle.hearts).toBe(1);
    play.answerWrong();
    expect(play.send({ type: "next" })).toEqual([{ type: "lost" }]);
    expect(play.battle.phase).toBe("lost");
  });

  it("pays a repeated sentence only the first time, and never asks one twice in a row", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const play = new Play(sentencesOf(3, 2), seed).begin();
      while (play.battle.phase === "play") play.answerRight();
      expect(play.battle.xp).toBe(6);
      play.asked.forEach((s, i) => expect(s).not.toBe(play.asked[i - 1]));
    }
  });
});

describe("Stages", () => {
  it("opens the next one once a Stage is won", () => {
    expect(openStages([])).toBe(1);
    expect(openStages([2])).toBe(2);
  });
});

describe("with the published sentences", () => {
  const map: MapWord[] = JSON.parse(readFileSync("public/data/word_map.json", "utf8"));
  const units: UnitSummary[] = JSON.parse(readFileSync("public/data/index.json", "utf8")).units;
  const names = Object.fromEntries(units.map((u) => [u.id, u.names ?? []]));
  const all = map.map((w): GameWord => ({ ...w, standing: "met", authored: true, missedBefore: false }));

  it("never asks an offensive word's sentence, even when every word is met", () => {
    const offensive = new Set(map.filter((w) => w.flags.includes("offensive")).map((w) => w.id));
    const sentences = askableSentences(all, names);
    expect(sentences.length).toBeGreaterThan(900);
    expect(sentences.some((s) => offensive.has(s.word.id))).toBe(false);
  });

  it("every published sentence can be built and is then right", () => {
    for (const s of askableSentences(all, names)) {
      const play = new Play([s, ...sentencesOf(3, 2)]).begin();
      while (play.battle.sentence !== s) play.answerRight();
      expect(play.answerRight()[0].type, s.accepted[0]).toBe("right");
    }
  });
});
