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
  STAGES,
  type Sentence,
  askableSentences,
  FREEZE_SECONDS,
  builtWords,
  canBuy,
  chooseSentences,
  createBattle,
  distractors,
  isTyped,
  lexiconOf,
  monsterOf,
  openStages,
  step,
  timeLeft,
  walkSeconds,
} from "./engine";
import { markedWords, tilesOf } from "./marking";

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
    id: `w${n}|n`,
    lemma: `w${n}`,
    pos: "n",
    unit: "U1",
    level: "L1",
    ipa: "",
    gloss_vi: `nghĩa ${n}`,
    inflections: [],
    example,
    example_vi: `câu ${n}`,
    flags: [],
    standing: "met",
    authored: true,
    missedBefore: false,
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
  constructor(sentences: Sentence[], seed = 1, number = 1, words: GameWord[] = [], newFrom: string[] = []) {
    this.battle = createBattle({ number, sentences, words, newFrom, random: seeded(seed) });
  }
  /** Let time pass, a frame at a time. */
  wait(seconds: number) {
    for (let t = 0; t < seconds - 1e-9; t += 0.05) this.send({ type: "tick", seconds: 0.05 });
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
      // A right Tile first: a distractor may look the same only in tests that ask for it.
      const free = this.battle.tiles.filter((t) => t.text === w && !this.battle.placed.includes(t.id));
      const tile = free.find((t) => !t.extra) ?? free[0];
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

  it("keeps the capital of a word always written with one, even starting a sentence, but not of May for 'may'", () => {
    const monday = word("", { lemma: "Monday", inflections: ["Monday", "mondays"], pos: "K", example: null });
    const may = word("", { lemma: "may", pos: "v", example: null });
    const month = word("", { lemma: "May", pos: "K", example: null });
    const s1 = word("Yes. Monday is fine.");
    const s2 = word("Mondays are long.");
    const s3 = word("Hi. May I come in?");
    const tiles = askableSentences([monday, may, month, s1, s2, s3]).map((s) => s.tiles);
    expect(tiles).toEqual([
      ["yes", "Monday", "is", "fine"],
      ["Mondays", "are", "long"],
      ["hi", "may", "I", "come", "in"],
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
    expect(play.answerWrong()).toEqual([{ type: "missed", sentence: missed, free: false, reached: false }]);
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

describe("the New Word", () => {
  /** Met sentences of four words, and New Words of lesson U2 (and U3) with sentences of `length` words. */
  const setup = (newOnes: GameWord[], seed = 1, number = 1, newFrom = ["U2", "U3"]) => {
    const met = Array.from({ length: 10 }, (_, i) => word(`m${i} a b c.`));
    const words = [...met, ...newOnes];
    return new Play(askableSentences(words), seed, number, words, newFrom);
  };
  const stranger = (example: string, part: Partial<GameWord> = {}) => word(example, { standing: "new", unit: "U2", ...part });

  it("brings one New Word's sentence among the first three of the six, introduced at the start", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const fresh = stranger("n a b c.");
      const play = setup([fresh], seed);
      const plan = [play.battle.sentence, ...play.battle.upcoming];
      expect(plan).toHaveLength(MONSTER_HEALTH);
      expect(plan.filter((s) => s.word === fresh)).toHaveLength(1);
      expect(plan.findIndex((s) => s.word === fresh)).toBeLessThan(3);
      expect(play.send({ type: "start" })).toEqual([{ type: "introduced", word: fresh }]);
    }
  });

  it("is left out when New Words are off or none are left, and never a flagged, unwritten or untranslated one", () => {
    expect(setup([stranger("n a b c.")], 1, 1, []).battle.newWord).toBeNull();
    const none = [
      stranger("n a b c.", { flags: ["slang"] }),
      stranger("n a b c.", { authored: false }),
      stranger("n a b c.", { example_vi: undefined }),
      stranger("n a b c.", { standing: "unticked" }),
    ];
    const play = setup(none);
    expect(play.battle.newWord).toBeNull();
    expect(play.send({ type: "start" })).toEqual([]);
  });

  it("comes from the first lesson that has one, with a sentence of the Stage's length if it can", () => {
    const later = stranger("l a b c.", { unit: "U3" });
    const long = stranger("n a b c d e f g h.");
    const short = stranger("n a b c.");
    expect(setup([later, long]).battle.newWord?.word).toBe(long);
    for (let seed = 1; seed <= 10; seed++) expect(setup([later, long, short], seed).battle.newWord?.word).toBe(short);
    expect(setup([later, long, short], 1, 7).battle.newWord?.word).toBe(long);
  });

  it("earns 8 XP; its first miss costs no heart", () => {
    const fresh = stranger("n a b c.");
    const play = setup([fresh], 3).begin();
    while (play.battle.sentence.word !== fresh) play.answerRight();
    expect(play.battle.kind).toBe("new");
    expect(play.answerWrong()[0]).toMatchObject({ type: "missed", free: true });
    expect(play.battle.hearts).toBe(MAX_HEARTS);
    play.send({ type: "next" });
    while (play.battle.phase === "play") play.answerRight();
    // Five Met Words' sentences, and the New Word's only in the free replay: no XP for it.
    expect(play.battle.xp).toBe(15);
    expect(play.log.at(-1)).toEqual({ type: "won", stars: MAX_HEARTS });

    const again = setup([fresh], 3).begin();
    while (again.battle.phase === "play") again.answerRight();
    expect(again.log.find((h) => h.type === "right" && h.sentence.word === fresh)).toMatchObject({ xp: 8 });
    expect(again.battle.xp).toBe(5 * 3 + 8);
  });
});

describe("sentences missed in an earlier Stage", () => {
  it("are chosen before the others of their length", () => {
    const words = Array.from({ length: 12 }, (_, i) => word(`p${i} a b c.`));
    const missed = [words[4].id, words[9].id];
    for (let seed = 1; seed <= 20; seed++) {
      const plan = chooseSentences(1, askableSentences(words, {}, missed), seeded(seed));
      expect(plan.filter((s) => s.missedBefore).map((s) => s.word.id).sort()).toEqual([...missed].sort());
    }
  });

  it("never push a sentence of the Stage's length out for one of another length", () => {
    const short = Array.from({ length: 8 }, (_, i) => word(`q${i} a b.`));
    const long = word("r a b c d e f g h.");
    const plan = chooseSentences(1, askableSentences([...short, long], {}, [long.id]), seeded(1));
    expect(plan.some((s) => s.word === long)).toBe(false);
  });
});

describe("Coins and Diamonds", () => {
  it("give 1 Coin for each sentence right first time and a Diamond for every 4 in a row", () => {
    const play = new Play(sentencesOf(4, 10)).begin();
    while (play.battle.phase === "play") play.answerRight();
    expect(play.battle.earned).toEqual({ coins: 6, diamonds: 1 });
    expect(play.battle.money).toEqual({ coins: 6, diamonds: 1 });
    const paid = play.log.flatMap((h) => (h.type === "money" ? [h.change] : []));
    expect(paid.reduce((a, c) => ({ coins: a.coins + c.coins, diamonds: a.diamonds + c.diamonds }))).toEqual({ coins: 6, diamonds: 1 });
  });

  it("give nothing after a miss, in a replay, for a repeat or with 'Câu của tui cũng đúng'", () => {
    const play = new Play(sentencesOf(4, 10)).begin();
    play.answerWrong();
    play.send({ type: "mineWasRight" });
    play.answerWrong();
    play.send({ type: "next" });
    while (play.battle.phase === "play") play.answerRight();
    // The four sentences after the misses pay, and make a row of 4; the replay pays nothing.
    expect(play.battle.earned.coins).toBe(4);
    expect(play.battle.earned.diamonds).toBe(1);

    const repeats = new Play(sentencesOf(3, 2)).begin();
    while (repeats.battle.phase === "play") repeats.answerRight();
    expect(repeats.battle.earned.coins).toBe(2);
  });

  it("follow money changed elsewhere", () => {
    const play = new Play(sentencesOf(4, 10)).begin();
    play.send({ type: "recount", money: { coins: 40, diamonds: 3 } });
    play.answerRight();
    expect(play.battle.money).toEqual({ coins: 41, diamonds: 3 });
    expect(play.battle.earned).toEqual({ coins: 1, diamonds: 0 });
  });
});

describe("help", () => {
  const rich = (number = 1, sentences = sentencesOf(4, 10), words: GameWord[] = []) => {
    const play = new Play(sentences, 1, number, words).begin();
    play.send({ type: "recount", money: { coins: 100, diamonds: 4 } });
    return play;
  };

  it("is never sold without enough money, and never takes money without helping", () => {
    const play = new Play(sentencesOf(4, 10)).begin();
    for (const help of ["hint", "freeze", "revive"] as const) {
      expect(canBuy(play.battle, help)).toBe(false);
      expect(play.send({ type: help })).toEqual([]);
    }
    play.send({ type: "recount", money: { coins: 14, diamonds: 1 } });
    expect(canBuy(play.battle, "hint")).toBe(false);
    expect(canBuy(play.battle, "freeze")).toBe(true);
    // Not before the start, nor while the Model Sentence is shown.
    const waiting = new Play(sentencesOf(4, 10));
    waiting.send({ type: "recount", money: { coins: 100, diamonds: 0 } });
    expect(waiting.send({ type: "hint" })).toEqual([]);
    const missed = rich();
    missed.answerWrong();
    expect(missed.send({ type: "hint" })).toEqual([]);
    expect(missed.send({ type: "freeze" })).toEqual([]);
    expect(missed.battle.money.coins).toBe(100);
  });

  it("a hint places the next right Tile for 15 Coins, taking back wrong ones, and is not sold once all are right", () => {
    const play = rich();
    const { tiles } = play.battle.sentence;
    play.build([tiles[0], tiles[2]]);
    expect(play.send({ type: "hint" })).toEqual([
      { type: "bought", help: "hint" },
      { type: "money", change: { coins: -15, diamonds: 0 } },
    ]);
    expect(builtWords(play.battle)).toEqual(tiles.slice(0, 2));
    for (let i = 2; i < tiles.length; i++) play.send({ type: "hint" });
    expect(builtWords(play.battle)).toEqual(tiles);
    expect(canBuy(play.battle, "hint")).toBe(false);
    expect(play.battle.money.coins).toBe(100 - 15 * (tiles.length - 1));
    expect(play.send({ type: "check" })[0]).toMatchObject({ type: "right" });
  });

  it("a hint never places a wrong Tile, with identical Tiles or distractors", () => {
    const words = [word("the dog and the cat."), ...Array.from({ length: 8 }, (_, i) => word(`h${i} is a big dog here now.`))];
    for (let seed = 1; seed <= 30; seed++) {
      for (const number of [1, 5, 8]) {
        const play = new Play(askableSentences(words), seed, number, words).begin();
        play.send({ type: "recount", money: { coins: 1000, diamonds: 0 } });
        while (canBuy(play.battle, "hint")) play.send({ type: "hint" });
        expect(builtWords(play.battle).map((w) => w.toLowerCase())).toEqual(play.battle.sentence.tiles.map((w) => w.toLowerCase()));
        expect(play.battle.placed.every((id) => !play.battle.tiles[id].extra)).toBe(true);
      }
    }
  });

  it("in Stage 10 a hint shows the first letter of the next word after what is typed right", () => {
    const play = rich(10, askableSentences([word("I like the dog."), word("You like the cat.")]));
    const { tiles } = play.battle.sentence;
    play.send({ type: "hint", text: "" });
    expect(play.battle.clue).toEqual({ at: 0, letter: tiles[0][0] });
    // The same letter is not sold twice.
    expect(canBuy(play.battle, "hint", "")).toBe(false);
    expect(play.send({ type: "hint", text: "" })).toEqual([]);
    play.send({ type: "hint", text: `${tiles[0]} ${tiles[1]} xyz` });
    expect(play.battle.clue).toEqual({ at: 2, letter: "t" });
    expect(canBuy(play.battle, "hint", tiles.join(" "))).toBe(false);
    expect(play.battle.money.coins).toBe(70);
    play.send({ type: "type", text: tiles.join(" ") });
    expect(play.battle.clue).toBeNull();
  });

  it("a freeze stops the Monster for 6 seconds for 10 Coins, and is not sold while one runs", () => {
    const play = rich();
    play.wait(2);
    play.send({ type: "freeze" });
    expect(canBuy(play.battle, "freeze")).toBe(false);
    play.wait(6);
    expect(play.battle.walked).toBeCloseTo(2);
    expect(canBuy(play.battle, "freeze")).toBe(true);
    play.wait(1);
    expect(play.battle.walked).toBeCloseTo(3);
    expect(play.battle.money.coins).toBe(90);
    // It holds still while paused.
    play.send({ type: "freeze" });
    play.send({ type: "pause" });
    play.send({ type: "resume" });
    expect(play.battle.frozenFor).toBe(FREEZE_SECONDS);
  });

  it("one more life costs 2 Diamonds after the last heart, and the Stage goes on with 1", () => {
    const play = rich();
    for (let i = 0; i < MAX_HEARTS; i++) {
      play.answerWrong();
      play.send({ type: "next" });
    }
    expect(play.battle.phase).toBe("lost");
    expect(play.send({ type: "revive" })).toEqual([
      { type: "bought", help: "revive" },
      { type: "money", change: { coins: 0, diamonds: -2 } },
    ]);
    expect(play.battle).toMatchObject({ phase: "play", hearts: 1, miss: null });
    play.answerWrong();
    play.send({ type: "next" });
    play.send({ type: "revive" });
    expect(play.battle.money.diamonds).toBe(0);
    play.answerWrong();
    play.send({ type: "next" });
    expect(canBuy(play.battle, "revive")).toBe(false);
    expect(play.battle.phase).toBe("lost");
    // Not sold while playing.
    expect(canBuy(rich().battle, "revive")).toBe(false);
  });

  it("can still win after a revive, with the missed sentences asked again", () => {
    const play = rich();
    for (let i = 0; i < MAX_HEARTS; i++) {
      play.answerWrong();
      play.send({ type: "next" });
    }
    play.send({ type: "revive" });
    while (play.battle.phase === "play") play.answerRight();
    expect(play.log.at(-1)).toEqual({ type: "won", stars: 1 });
  });
});

describe("Stages", () => {
  it("opens the next one once a Stage is won", () => {
    expect(openStages([])).toBe(1);
    expect(openStages([2])).toBe(2);
    expect(openStages([3, 3, 3, 3, 3, 3, 3, 3, 3])).toBe(10);
  });

  it("ask longer sentences as they go: up to 5 words, then 6–7, then 8 or more", () => {
    const sentences = [...sentencesOf(4, 8), ...sentencesOf(6, 4), ...sentencesOf(7, 4), ...sentencesOf(9, 8)];
    const lengths = (n: number) => {
      const { battle } = new Play(sentences, n, n);
      return [battle.sentence, ...battle.upcoming].map((s) => s.tiles.length);
    };
    for (const n of [1, 2, 3]) expect(lengths(n).every((l) => l <= 5)).toBe(true);
    for (const n of [4, 5, 6]) expect(lengths(n).every((l) => l === 6 || l === 7)).toBe(true);
    for (const n of [7, 8, 9]) expect(lengths(n).every((l) => l >= 8)).toBe(true);
  });

  it("borrow the nearest band, shorter first", () => {
    const plan = chooseSentences(7, [...sentencesOf(3, 5), ...sentencesOf(6, 3), ...sentencesOf(9, 2)], seeded(3));
    expect(plan.map((s) => s.tiles.length).sort()).toEqual([3, 6, 6, 6, 9, 9]);
    const middle = chooseSentences(5, [...sentencesOf(3, 4), ...sentencesOf(9, 4), ...sentencesOf(6, 1)], seeded(3));
    expect(middle.map((s) => s.tiles.length).sort()).toEqual([3, 3, 3, 3, 6, 9]);
  });

  it("have the worm up to Stage 5 and the zombie from Stage 6", () => {
    expect([1, 5, 6, 9].map(monsterOf)).toEqual(["worm", "worm", "zombie", "zombie"]);
  });
});

describe("distractor Tiles", () => {
  const sees = word("No.", { lemma: "see", pos: "v", inflections: ["see", "sees", "saw", "seen", "seeing"] });
  const dog = word("The dog saw a cat.", { lemma: "dog", inflections: ["dog", "dogs"] });
  const cat = word("No.", { lemma: "cat", inflections: ["cat", "cats"] });
  const others = ["bird", "fish", "tree", "house"].map((lemma) => word("No.", { lemma, inflections: [lemma, `${lemma}s`] }));
  const words = [sees, dog, cat, ...others];
  const [sentence] = askableSentences([dog]);

  it("are none in Stages 1–3, two in 4–6 and three or four in 7–9", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const extras = (n: number) => new Play([sentence, ...sentencesOf(3, 1)], seed, n, words).battle;
      const count = (b: Battle) => (b.sentence === sentence ? b.tiles.filter((t) => t.extra).length : null);
      expect([1, 2, 3].map((n) => count(extras(n)))).not.toContain(1);
      for (const n of [4, 5, 6]) expect([null, 2]).toContain(count(extras(n)));
      for (const n of [7, 8, 9]) expect([null, 3, 4]).toContain(count(extras(n)));
    }
  });

  it("are other forms of the sentence's words first, then words of the same kind", () => {
    // "see" and "sees" would make another tense, and are never given (see below).
    const forms = new Set(["dogs", "seen", "seeing", "an", "cats"]);
    for (let seed = 1; seed <= 30; seed++) {
      const two = distractors(sentence, 2, lexiconOf(words), seeded(seed));
      expect(two.every((d) => forms.has(d))).toBe(true);
      const many = distractors(sentence, 10, lexiconOf(words), seeded(seed));
      expect(many.slice(0, forms.size).every((d) => forms.has(d))).toBe(true);
      expect(many.slice(forms.size).every((d) => ["bird", "fish", "tree", "house"].includes(d))).toBe(true);
    }
  });

  it("never let the learner build another Accepted Answer", () => {
    const be = word("No.", { lemma: "be", pos: "v", inflections: ["be", "am", "is", "are", "was", "were", "been", "being"] });
    const dogs = word("The dogs are big.", { lemma: "dog", inflections: ["dog", "dogs"], accepted: ["The dog is big."] });
    const [s] = askableSentences([dogs]);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) {
      const extras = distractors(s, 4, lexiconOf([be, dogs, ...others]), seeded(seed));
      expect(extras.includes("dog") && extras.includes("is")).toBe(false);
      extras.forEach((x) => seen.add(x));
    }
    // Each is fine alone: only the two together build "The dog is big."
    expect(seen.has("dog") && seen.has("is")).toBe(true);
  });

  it("never offer the made-up -er and -est of adjectives and adverbs, only real words such as 'better'", () => {
    const too = word("It is too good.", { lemma: "too", pos: "r", inflections: ["too", "tooer", "tooest"] });
    const good = word("No.", { lemma: "good", pos: "j", inflections: ["good", "better", "best"] });
    const better = word("No.", { lemma: "better", pos: "j", inflections: ["better"] });
    const [s] = askableSentences([too]);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) distractors(s, 10, lexiconOf([too, good, better]), seeded(seed)).forEach((x) => seen.add(x));
    expect(seen.has("tooer") || seen.has("tooest") || seen.has("best")).toBe(false);
    expect(seen.has("better")).toBe(true);
  });

  it("never offer another tense of a verb in the sentence: Vietnamese seldom says which is meant", () => {
    const be = word("No.", { lemma: "be", pos: "v", inflections: ["be", "am", "is", "are", "was", "were", "been", "being"] });
    const close = word("The road was closed because of the snow.", {
      lemma: "close",
      pos: "v",
      inflections: ["close", "closes", "closed", "closing"],
    });
    const go = word("I go to school by bus.", { lemma: "go", pos: "v", inflections: ["go", "goes", "went", "gone", "going"] });
    const can = word("Can I have some ice?", { lemma: "can", pos: "v", inflections: ["can", "cannot", "can't", "could"] });
    const lexicon = lexiconOf([be, close, go, can]);
    const offered = (w: GameWord) => {
      const seen = new Set<string>();
      const [s] = askableSentences([w]);
      for (let seed = 1; seed <= 40; seed++) distractors(s, 10, lexicon, seeded(seed)).forEach((x) => seen.add(x));
      return seen;
    };
    const road = offered(close);
    for (const x of ["is", "are", "am", "close", "closes"]) expect(road.has(x), x).toBe(false);
    for (const x of ["were", "be", "been", "closing"]) expect(road.has(x), x).toBe(true);
    const school = offered(go);
    for (const x of ["went", "gone"]) expect(school.has(x), x).toBe(false);
    expect(school.has("goes")).toBe(true);
    expect(offered(can).has("could")).toBe(false);
  });

  it("never offer a form whose spelling our rules had to guess", () => {
    const visit = word("I am visiting my mom.", {
      lemma: "visit",
      pos: "v",
      inflections: ["visit", "visits", "visited", "visitted", "visiting", "visitting"],
    });
    const [s] = askableSentences([visit]);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) distractors(s, 10, lexiconOf([visit]), seeded(seed)).forEach((x) => seen.add(x));
    expect([...seen].filter((x) => x.startsWith("visit")).sort()).toEqual(["visit", "visits"]);
  });

  it("never show an offensive word, nor an unmet sensitive or slang one", () => {
    const rude = word("No.", { lemma: "darn", pos: "n", flags: ["offensive"], inflections: ["darn", "darns"] });
    const beer = word("No.", { lemma: "beer", pos: "n", flags: ["sensitive"], standing: "new", inflections: ["beer", "beers"] });
    for (let seed = 1; seed <= 30; seed++) {
      const extras = distractors(sentence, 20, lexiconOf([...words, rude, beer]), seeded(seed));
      expect(extras.filter((d) => /darn|beer/.test(d))).toEqual([]);
    }
  });
});

describe("Stage 10, typed", () => {
  const typing = (sentences: Sentence[], seed = 1) => new Play(sentences, seed, 10).begin();
  const type = (play: Play, text: string) => play.send({ type: "type", text });

  it("is the last Stage, the only one typed, and has no Tiles", () => {
    expect(STAGES).toBe(10);
    expect([1, 7, 9, 10].map((number) => isTyped({ number }))).toEqual([false, false, false, true]);
    const play = typing(sentencesOf(4, 10));
    expect(play.battle.tiles).toEqual([]);
    play.send({ type: "check" });
    expect(play.log).toEqual([]);
  });

  it("mixes sentences of every length", () => {
    const sentences = [...sentencesOf(3, 10), ...sentencesOf(6, 10), ...sentencesOf(9, 10)];
    for (let seed = 1; seed <= 20; seed++) {
      const plan = chooseSentences(10, sentences, seeded(seed)).map((s) => s.tiles.length);
      expect(plan).toHaveLength(MONSTER_HEALTH);
      expect(new Set(plan)).toEqual(new Set([3, 6, 9]));
    }
  });

  it("marks typing as Tiles are: case, punctuation, spaces and contractions never count", () => {
    const know = word("I do not know.");
    const sentences = askableSentences([know, word("A b c."), word("D e f.")]);
    const play = typing(sentences);
    while (play.battle.sentence.word !== know) {
      expect(type(play, play.battle.sentence.accepted[0].toUpperCase())[0].type).toBe("right");
    }
    expect(type(play, "  i   DON’T know  ")[0]).toMatchObject({ type: "right", firstTry: true, xp: 3 });
  });

  it("costs a heart for a wrong sentence, shows what was typed, and lets the learner call it right", () => {
    const play = typing(sentencesOf(4, 10));
    expect(type(play, "   ")).toEqual([]);
    expect(type(play, "nothing like it")[0]).toMatchObject({ type: "missed", free: false, reached: false });
    expect(play.battle.miss).toMatchObject({ built: ["nothing like it"], costHeart: true });
    expect(play.battle.hearts).toBe(MAX_HEARTS - 1);
    play.send({ type: "mineWasRight" });
    expect(play.battle.hearts).toBe(MAX_HEARTS);
  });

  it("is ignored in the Stages built from Tiles", () => {
    const play = new Play(sentencesOf(4, 10), 1, 9).begin();
    expect(type(play, play.battle.sentence.accepted[0])).toEqual([]);
  });

  it("gives the Monster 1.5 times as long as in Stages 7–9 for the same sentence", () => {
    const sentence = sentencesOf(8, 1)[0];
    expect(walkSeconds({ number: 7, sentence })).toBe(16);
    expect(walkSeconds({ number: 10, sentence })).toBe(24);
    const play = typing(sentencesOf(8, 10));
    play.wait(23.9);
    expect(play.log).toEqual([]);
    play.wait(0.15);
    expect(play.log[0]).toMatchObject({ type: "missed", reached: true });
  });
});

describe("the walking Monster: the clock of every sentence", () => {
  const long = () => sentencesOf(8, 10);

  it("reaches the Hero in 4 s + 1.5 s a word, 1.5 times that in Stages 1–3 and 10", () => {
    const sentence = sentencesOf(4, 1)[0];
    expect([1, 3, 4, 6, 7, 9, 10].map((number) => walkSeconds({ number, sentence }))).toEqual([15, 15, 10, 10, 10, 10, 15]);
    const first = new Play(sentencesOf(4, 10), 1, 1).begin();
    first.wait(14.9);
    expect(first.log).toEqual([]);
    expect(timeLeft(first.battle)).toBeCloseTo(0.1);
    first.wait(0.15);
    expect(first.log[0]).toMatchObject({ type: "missed", reached: true });
    const play = new Play(long(), 1, 7).begin();
    expect(walkSeconds(play.battle)).toBe(16);
    play.wait(15.9);
    expect(play.log).toEqual([]);
    play.wait(0.15);
    expect(play.log).toEqual([{ type: "missed", sentence: play.battle.sentence, free: false, reached: true }]);
    expect(play.battle.hearts).toBe(MAX_HEARTS - 1);
  });

  it("stands still before the start, while paused and while the Model Sentence is shown", () => {
    const play = new Play(long(), 1, 7);
    play.wait(5);
    play.begin().send({ type: "pause" });
    play.wait(20);
    expect(play.battle.walked).toBe(0);
    play.send({ type: "resume" });
    play.answerWrong();
    play.wait(20);
    expect(play.log.filter((h) => h.type === "missed")).toHaveLength(1);
  });

  it("steps back after arriving, starts again with each sentence, and its sentence returns at the end", () => {
    const play = new Play(long(), 1, 7).begin();
    const first = play.battle.sentence;
    play.wait(10);
    play.answerRight();
    expect(play.battle.walked).toBe(0);
    const late = play.battle.sentence;
    play.wait(16.1);
    expect(play.battle.miss).toMatchObject({ reached: true });
    // Nothing was checked, so there is nothing to call right.
    expect(play.send({ type: "mineWasRight" })).toEqual([]);
    play.send({ type: "next" });
    expect(play.battle.walked).toBe(0);
    while (play.battle.kind !== "replay") play.answerRight();
    expect(play.battle.sentence).toBe(late);
    expect(play.battle.missed).toEqual([late]);
    expect(late).not.toBe(first);
    play.answerRight();
    expect(play.log.at(-1)).toEqual({ type: "won", stars: 2 });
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

  it("over many random Stages, no distractor completes an Accepted Answer", () => {
    const sentences = askableSentences(all, names);
    let shown = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const { battle } = new Play(sentences, seed, 4 + (seed % 6), all);
      const extras = battle.tiles.filter((t) => t.extra).map((t) => t.text.toLowerCase());
      shown += extras.length;
      const own = battle.sentence.tiles.map((t) => t.toLowerCase());
      for (const answer of battle.sentence.accepted) {
        // Built only from the sentence's Tiles, or not at all: no distractor is ever part of it.
        const words = tilesOf(answer).map((t) => t.toLowerCase());
        for (const x of extras) expect(words.includes(x) && !own.includes(x), `${answer} + ${x}`).toBe(false);
        expect(markedWords(answer).length).toBeGreaterThan(0);
      }
    }
    expect(shown).toBeGreaterThan(600);
  }, 20_000);

  it("every published sentence can be built and is then right", () => {
    for (const s of askableSentences(all, names)) {
      const play = new Play([s, ...sentencesOf(3, 2)]).begin();
      while (play.battle.sentence !== s) play.answerRight();
      expect(play.answerRight()[0].type, s.accepted[0]).toBe("right");
    }
  });
});
