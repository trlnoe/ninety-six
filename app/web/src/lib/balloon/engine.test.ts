import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import type { MapWord } from "../types";
import { type Bubble, type GameWord, type Happening, type Stage, askableWords, bubbleText, canBuy, createStage, isGlowing, isListening, shownMeaning, step } from "./engine";

/** The same "random" numbers every run (mulberry32). */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NOTHING = { coins: 0, diamonds: 0 };
const PHONE = { width: 375, height: 560 };
const FRAME = 1 / 30;
const CROSSING = 12; // Stage 1, seconds

const word = (n: number, part: Partial<GameWord> = {}): GameWord => ({
  id: `w${n}|n`, lemma: `w${n}`, pos: "n", unit: "U1", level: "L1", ipa: "", gloss_vi: `nghĩa ${n}`,
  inflections: [], example: null, flags: [], standing: "met", authored: true, missedBefore: false, ...part,
});
const metWords = (count: number) => Array.from({ length: count }, (_, i) => word(i));

/** A Stage being played, with everything that happened so far. */
class Play {
  stage: Stage;
  log: Happening[] = [];
  /** Every word that was ever on a bubble. */
  shown = new Map<string, GameWord>();
  constructor(words: GameWord[], seed = 1, sky = PHONE, newFrom: string[] = [], number = 1, money = { coins: 0, diamonds: 0 }) {
    this.stage = createStage({ number, words, newFrom, money, sky, random: seeded(seed) });
  }
  send(event: Parameters<typeof step>[1]): Happening[] {
    const { stage, happened } = step(this.stage, event);
    this.stage = stage;
    this.log.push(...happened);
    stage.bubbles.forEach((b) => this.shown.set(b.word.id, b.word));
    return happened;
  }
  begin() {
    this.send({ type: "start" });
    return this;
  }
  /** Let time pass until `done` says so. Fails if that takes over `limit` seconds. */
  until(done: () => boolean, limit = 30) {
    for (let t = 0; !done(); t += FRAME) {
      if (t > limit) throw new Error(`waited ${limit} s`);
      this.send({ type: "tick", seconds: FRAME });
    }
  }
  wait(seconds: number) {
    for (let t = 0; t < seconds; t += FRAME) this.send({ type: "tick", seconds: FRAME });
  }
  get right(): Bubble | undefined {
    return this.stage.bubbles.find((b) => b.word.id === this.stage.prompt.id);
  }
  get wrong(): Bubble | undefined {
    return this.stage.bubbles.find((b) => b.word.id !== this.stage.prompt.id);
  }
  shootRight() {
    this.until(() => !!this.right);
    return this.send({ type: "shoot", id: this.right!.id });
  }
  shootWrong() {
    this.until(() => !!this.wrong);
    return this.send({ type: "shoot", id: this.wrong!.id });
  }
  happenings<T extends Happening["type"]>(type: T) {
    return this.log.filter((h): h is Extract<Happening, { type: T }> => h.type === type);
  }
}

let play: Play;
beforeEach(() => {
  play = new Play(metWords(40)).begin();
});

const expectFairSky = (stage: Stage) => {
  const spellings = stage.bubbles.map((b) => b.word.lemma.toLowerCase());
  const meanings = stage.bubbles.map((b) => shownMeaning(b.word).toLowerCase());
  if (new Set(spellings).size !== spellings.length) throw new Error(`same spelling: ${spellings}`);
  if (new Set(meanings).size !== meanings.length) throw new Error(`same meaning: ${meanings}`);
  const sounds = stage.bubbles.map((b) => b.word.ipa.replace(/[ˈˌ]/g, "")).filter(Boolean);
  if (isListening(stage) && new Set(sounds).size !== sounds.length) throw new Error(`same sound: ${sounds}`);
  const floating = [...stage.bubbles, ...stage.treats];
  for (const a of floating) {
    if (a.x - a.size / 2 < 0 || a.x + a.size / 2 > stage.sky.width) throw new Error("bubble outside the sky");
    for (const b of floating) {
      if (a.id < b.id && Math.hypot(a.x - b.x, a.y - b.y) < (a.size + b.size) / 2) throw new Error("bubbles overlap");
    }
  }
};

describe("the stream of bubbles", () => {
  it("waits for the learner to start", () => {
    const fresh = new Play(metWords(40));
    fresh.wait(3);

    expect(fresh.stage.phase).toBe("intro");
    expect(fresh.stage.bubbles).toEqual([]);
  });

  it("shows about five bubbles, one of them right, as soon as play starts", () => {
    expect(play.stage.phase).toBe("play");
    expect(play.right).toBeDefined();
    play.wait(CROSSING);
    expect(play.stage.bubbles.length).toBeGreaterThanOrEqual(4);
    expect(play.stage.bubbles.length).toBeLessThanOrEqual(7);
  });

  it("changes only the prompt when the word changes", () => {
    play.wait(5);
    const before = play.stage;
    const shot = play.right ?? (play.until(() => !!play.right), play.right!);
    const others = play.stage.bubbles.filter((b) => b.id !== shot.id);
    play.send({ type: "shoot", id: shot.id });

    expect(play.stage.prompt.id).not.toBe(before.prompt.id);
    expect(play.stage.bubbles).toEqual(others);

    const at = new Map(others.map((b) => [b.id, b.y]));
    play.send({ type: "tick", seconds: FRAME });
    const speed = (PHONE.height + 100) / CROSSING;
    for (const b of play.stage.bubbles.filter((x) => at.has(x.id))) {
      expect(at.get(b.id)! - b.y).toBeCloseTo(speed * FRAME, 5);
    }
  });

  it("stands still while paused", () => {
    play.wait(2);
    play.send({ type: "pause" });
    const { bubbles } = play.stage;
    play.wait(60);
    expect(play.stage.bubbles).toEqual(bubbles);
    expect(play.stage.lives).toBe(3);

    play.send({ type: "shoot", id: bubbles[0].id });
    expect(play.stage.bubbles).toEqual(bubbles);

    play.send({ type: "resume" });
    play.send({ type: "tick", seconds: FRAME });
    expect(play.stage.bubbles).not.toEqual(bubbles);
  });

  it("is always fair, in every Stage, with the published words, on any screen", () => {
    const published: MapWord[] = JSON.parse(readFileSync("public/data/word_map.json", "utf-8"));
    const random = seeded(99);
    let listened = 0;
    for (let run = 0; run < 60; run++) {
      const share = [0.004, 0.05, 1][run % 3];
      const words = published.map((w) => ({ ...w, standing: random() < share ? ("met" as const) : ("new" as const), authored: w.level === "L1", missedBefore: false }));
      const newFrom = run % 2 ? ["L1-U001-actions-1", "L1-U002-actions-2"] : [];
      const sky = [{ width: 320, height: 420 }, PHONE, { width: 768, height: 880 }, { width: 1440, height: 760 }][run % 4];
      const game = new Play(words, run, sky, newFrom, 1 + Math.floor(run / 6)).begin();
      let without = 0;
      for (let t = 0; t < 60 && game.stage.phase === "play"; t += FRAME) {
        game.send({ type: "tick", seconds: FRAME });
        expectFairSky(game.stage);
        without = game.right ? 0 : without + FRAME;
        if (without > 1) throw new Error("the right bubble did not come within a second");
        if (game.right && random() < 0.03) game.send({ type: "shoot", id: game.right.id });
      }
      if (game.happenings("right").length < 5) throw new Error("hardly played");
      if (isListening(game.stage)) listened++;
    }
    expect(listened).toBeGreaterThan(20);
  });

  it("counts a word as clashing when any of its meanings is the one shown", () => {
    const words = [
      ...metWords(12),
      word(90, { gloss_vi: "sửa" }),
      word(91, { gloss_vi: "chữa; sửa" }),
      word(92, { lemma: "W1", gloss_vi: "khác" }),
    ];
    for (let seed = 0; seed < 30; seed++) {
      const game = new Play(words, seed).begin();
      for (let i = 0; i < 20; i++) game.shootRight();
      expect(game.shown.has("w90|n") && game.shown.has("w91|n")).toBe(false);
      expect(game.shown.has("w1|n") && game.shown.has("w92|n")).toBe(false);
    }
  });

  it("stays fair when the phone is turned", () => {
    for (let seed = 0; seed < 40; seed++) {
      const game = new Play(metWords(40), seed, { width: 700, height: 300 }, [], seed % 2 ? 10 : 1).begin();
      game.wait(seed % 5);
      game.send({ type: "resize", sky: { width: 320, height: 300 } });
      for (let i = 0; i < 200; i++) {
        expectFairSky(game.stage);
        game.send({ type: "tick", seconds: FRAME });
      }
      game.shootRight();
      expect(game.happenings("right")).toHaveLength(1);
    }
  });
});

describe("lives", () => {
  it("costs a life for every wrong shot, even on the same word", () => {
    play.shootWrong();
    expect(play.stage.lives).toBe(2);
    play.shootWrong();
    expect(play.stage.lives).toBe(1);
  });

  it("asks for the same word after a miss, and says to help until it is shot", () => {
    const { prompt } = play.stage;
    expect(play.stage.missedPrompt).toBe(false);
    play.shootWrong();
    expect(play.stage.prompt).toBe(prompt);
    expect(play.stage.missedPrompt).toBe(true);
    play.shootRight();
    expect(play.stage.missedPrompt).toBe(false);
  });

  it("pops the wrong bubble that was shot and leaves the others alone", () => {
    const shot = play.wrong!;
    const others = play.stage.bubbles.filter((b) => b.id !== shot.id);
    expect(play.send({ type: "shoot", id: shot.id })).toEqual([{ type: "missed", word: play.stage.prompt, bubble: shot, free: false }]);
    expect(play.stage.bubbles).toEqual(others);
  });

  it("ends the Stage at no lives, and nothing counts after that", () => {
    for (let i = 0; i < 3; i++) play.shootWrong();
    expect(play.stage).toMatchObject({ phase: "lost", lives: 0 });
    expect(play.log.at(-1)).toEqual({ type: "lost" });

    const { log } = play;
    const events = log.length;
    play.send({ type: "shoot", id: play.stage.bubbles[0].id });
    play.wait(30);
    play.send({ type: "resume" });
    expect(play.stage.phase).toBe("lost");
    expect(log).toHaveLength(events);
  });

  it("costs nothing to shoot a bubble that is already gone", () => {
    play.send({ type: "shoot", id: 9999 });
    expect(play.stage.lives).toBe(3);
  });

  it("costs a life when the right bubble escapes after a fair time", () => {
    // The first right bubble starts at the bottom, so the learner had the whole crossing.
    play.until(() => play.log.length > 0);
    expect(play.log).toEqual([{ type: "missed", word: play.stage.prompt, bubble: undefined, free: false }]);
    expect(play.stage.lives).toBe(2);
  });

  it("forgives an escape until the prompt was up for 55% of the crossing", () => {
    let [early, late] = [0, 0];
    for (let seed = 0; seed < 150; seed++) {
      const game = new Play(metWords(12), seed).begin();
      game.wait((seed % 30) / 3);
      if (game.stage.phase !== "play") continue;
      game.shootRight();
      const { prompt, lives } = game.stage;
      // Another right bubble may rise the moment this one is gone.
      let [seen, age] = [game.right?.id, 0];
      while (game.stage.phase === "play" && (!seen || game.right?.id === seen)) {
        game.send({ type: "tick", seconds: FRAME });
        seen ||= game.right?.id;
        age += FRAME;
      }
      if (Math.abs(age - 0.55 * CROSSING) < 0.1) continue;
      const fair = age > 0.55 * CROSSING;
      expect(game.stage.lives, `escaped after ${age} s`).toBe(fair ? lives - 1 : lives);
      expect(game.stage.prompt).toBe(prompt);
      if (fair) late++;
      else early++;
    }
    expect(early).toBeGreaterThan(5);
    expect(late).toBeGreaterThan(5);
  });
});

describe("winning and earning", () => {
  it("is won after 20 different words, all from the learner's own", () => {
    for (let i = 0; i < 20; i++) play.shootRight();

    expect(play.stage).toMatchObject({ phase: "won", done: 20, total: 20, xp: 40, lives: 3, bestCombo: 20 });
    expect(play.log.at(-1)).toEqual({ type: "won", stars: 3 });
    expect(new Set(play.happenings("right").map((h) => h.bubble.word.id)).size).toBe(20);
  });

  it("gives 2 XP for a word right first time, and nothing after a miss", () => {
    expect(play.shootRight()).toMatchObject([{ type: "right", firstTry: true, xp: 2, coins: 1 }, { type: "money" }]);
    play.shootWrong();
    expect(play.shootRight()).toMatchObject([{ type: "right", firstTry: false, xp: 0 }]);
    expect(play.stage).toMatchObject({ xp: 2, done: 2 });
  });

  it("counts how many in a row were right, and lists each missed word once", () => {
    for (let i = 0; i < 3; i++) play.shootRight();
    expect(play.stage).toMatchObject({ combo: 3, bestCombo: 3 });
    const missed = play.stage.prompt;
    play.shootWrong();
    play.shootWrong();
    expect(play.stage).toMatchObject({ combo: 0, bestCombo: 3, missed: [missed] });
    play.shootRight();
    expect(play.stage.combo).toBe(0);
    play.shootRight();
    expect(play.stage).toMatchObject({ combo: 1, bestCombo: 3 });
  });
});

describe("which words are used", () => {
  const playThrough = (words: GameWord[], seed: number) => {
    const game = new Play(words, seed).begin();
    for (let turn = 0; game.stage.phase === "play" && turn < 100; turn++) {
      game.wait(3); // as slow as a learner who has to think
      if (game.stage.phase === "play") game.shootRight();
    }
    return { game, shown: [...game.shown.values()], asked: game.happenings("right").map((h) => h.bubble.word.id) };
  };

  it.each([10, 15])("asks %i words again, never twice in a row, and pays only once", (count) => {
    for (let seed = 0; seed < 20; seed++) {
      const { game, asked } = playThrough(metWords(count), seed);

      expect(asked).toHaveLength(20);
      expect(new Set(asked).size).toBe(count);
      asked.forEach((id, i) => expect(id).not.toBe(asked[i - 1]));
      expect(game.stage).toMatchObject({ phase: "won", xp: count * 2 });
    }
  });

  it("never shows an offensive word, even a met one", () => {
    const rude = Array.from({ length: 10 }, (_, i) => word(100 + i, { flags: ["offensive"] }));
    for (let seed = 0; seed < 20; seed++) {
      const { shown } = playThrough([...metWords(10), ...rude, ...rude.map((w) => ({ ...w, id: `x${w.id}`, standing: "new" as const }))], seed);
      expect(shown.filter((w) => w.flags.includes("offensive"))).toEqual([]);
    }
  });

  it("uses sensitive and slang words only once met", () => {
    const met = [...metWords(8), word(50, { flags: ["sensitive"] }), word(51, { flags: ["slang"] })];
    const unmet = Array.from({ length: 20 }, (_, i) => word(200 + i, { standing: "new", flags: [i % 2 ? "slang" : "sensitive"] }));
    const { shown, asked } = playThrough([...met, ...unmet], 3);

    expect(asked).toContain("w50|n");
    expect(asked).toContain("w51|n");
    expect(shown.filter((w) => w.standing !== "met")).toEqual([]);
  });

  it("fills a thin sky with plain words from finished lessons, but never asks them", () => {
    const extra = Array.from({ length: 30 }, (_, i) => word(300 + i, { standing: i % 3 ? "new" : "unticked", authored: i % 2 === 0 }));
    let filled = 0;
    for (let seed = 0; seed < 10; seed++) {
      const { shown, asked } = playThrough([...metWords(10), ...extra], seed);
      const strangers = shown.filter((w) => w.standing !== "met");
      filled += strangers.length;
      expect(strangers.every((w) => w.authored && w.standing === "new")).toBe(true);
      expect(asked.every((id) => metWords(10).some((w) => w.id === id))).toBe(true);
    }
    expect(filled).toBeGreaterThan(0);
  });

  it("can still be played when most of the learner's words clash", () => {
    const same = metWords(10).map((w) => ({ ...w, gloss_vi: "giống nhau" }));
    expect(playThrough(same, 1).game.stage.phase).toBe("won");
  });

  it("says which words it can ask, so that the page knows when there are too few", () => {
    const words = [word(1), word(2, { standing: "new" }), word(3, { flags: ["offensive"] }), word(4, { flags: ["slang"] })];
    expect(askableWords(words).map((w) => w.id)).toEqual(["w1|n", "w4|n"]);
  });
});

describe("New Words", () => {
  const fresh = (n: number, unit: string, part: Partial<GameWord> = {}) => word(n, { standing: "new", unit, ...part });
  const lesson = (from: number, count: number, unit: string) => Array.from({ length: count }, (_, i) => fresh(from + i, unit));
  /** Play to the end without a miss; returns the words asked, in order. */
  const askedIn = (words: GameWord[], newFrom: string[], seed: number) => {
    const game = new Play(words, seed, PHONE, newFrom).begin();
    while (game.stage.phase === "play") game.shootRight();
    return { game, asked: game.happenings("right").map((h) => h.bubble.word) };
  };

  it("are 4 of the 20 words, all in the first half", () => {
    for (let seed = 0; seed < 30; seed++) {
      const { asked } = askedIn([...metWords(40), ...lesson(100, 9, "U2")], ["U2"], seed);
      const isNew = asked.map((w) => w.standing === "new");

      expect(asked).toHaveLength(20);
      expect(new Set(asked.map((w) => w.id)).size).toBe(20);
      expect(isNew.filter(Boolean)).toHaveLength(4);
      expect(isNew.slice(10)).not.toContain(true);
    }
  });

  it("are left out when no lesson is given for them", () => {
    const { game, asked } = askedIn([...metWords(40), ...lesson(100, 9, "U2")], [], 1);
    expect(game.stage.newWords).toEqual([]);
    expect(asked.every((w) => w.standing === "met")).toBe(true);
  });

  it("come from the first lesson given, then the next, never flagged or unticked", () => {
    const words = [
      ...metWords(40),
      ...lesson(300, 5, "U4"),
      ...lesson(200, 5, "U3"),
      fresh(100, "U2"),
      fresh(101, "U2", { flags: ["slang"] }),
      fresh(102, "U2", { standing: "unticked" }),
      fresh(103, "U9"),
    ];
    for (let seed = 0; seed < 20; seed++) {
      const units = new Play(words, seed, PHONE, ["U2", "U3", "U4"]).stage.newWords.map((w) => w.unit);
      expect(units).toEqual(["U2", "U3", "U3", "U3"]);
    }
  });

  it("give way to Met Words when too few are left", () => {
    const { game, asked } = askedIn([...metWords(40), ...lesson(100, 1, "U2")], ["U2"], 1);
    expect(game.stage.newWords).toHaveLength(1);
    expect(new Set(asked.map((w) => w.id)).size).toBe(20);
  });

  it("are asked once each even when Met Words must come round again", () => {
    for (let seed = 0; seed < 20; seed++) {
      const { game, asked } = askedIn([...metWords(10), ...lesson(100, 9, "U2")], ["U2"], seed);
      expect(asked).toHaveLength(20);
      expect(asked.filter((w) => w.standing === "new")).toHaveLength(4);
      asked.forEach((w, i) => expect(w).not.toBe(asked[i - 1]));
      expect(game.stage.xp).toBe(10 * 2 + 4 * 5);
    }
  });

  it("are introduced when play starts, so that they can be saved as seen", () => {
    const game = new Play([...metWords(40), ...lesson(100, 9, "U2")], 1, PHONE, ["U2"]);
    expect(game.stage.newWords).toHaveLength(4);
    expect(game.send({ type: "start" })).toEqual([{ type: "introduced", words: game.stage.newWords }]);
    expect(play.log).toEqual([]);
  });

  const untilNew = (seed: number) => {
    const game = new Play([...metWords(40), ...lesson(100, 9, "U2")], seed, PHONE, ["U2"]).begin();
    while (game.stage.promptKind !== "new") game.shootRight();
    return game;
  };

  it("earn 5 XP right first time", () => {
    const game = untilNew(1);
    expect(game.shootRight()).toMatchObject([{ type: "right", firstTry: true, xp: 5, coins: 1 }, { type: "money" }]);
  });

  it("forgive the first miss, but not the next ones", () => {
    for (let seed = 0; seed < 10; seed++) {
      const game = untilNew(seed);
      expect(game.shootWrong()).toMatchObject([{ type: "missed", free: true }]);
      expect(game.stage).toMatchObject({ lives: 3, missedPrompt: true });
      expect(game.shootWrong()).toMatchObject([{ type: "missed", free: false }]);
      expect(game.stage.lives).toBe(2);
      expect(game.shootRight()).toMatchObject([{ type: "right", firstTry: false, xp: 0 }]);
    }
  });
});

describe("a second chance", () => {
  /** Play all 20 words, missing the ones at these places. */
  const missing = (places: number[], seed = 1) => {
    const game = new Play(metWords(40), seed).begin();
    for (let i = 0; i < 20; i++) {
      if (places.includes(i)) game.shootWrong();
      game.shootRight();
    }
    return game;
  };

  it("asks each missed word once more before the Stage is won, for nothing", () => {
    for (let seed = 0; seed < 20; seed++) {
      const game = missing([3, 19], seed);
      const { missed, xp, lives, bestCombo } = game.stage;
      expect(game.stage).toMatchObject({ phase: "play", promptKind: "replay", done: 20, total: 22, lives: 1 });

      const again = [game.stage.prompt];
      expect(game.shootRight()).toMatchObject([{ type: "right", firstTry: false, helped: false, xp: 0 }]);
      again.push(game.stage.prompt);
      game.shootRight();
      expect(new Set(again)).toEqual(new Set(missed));
      expect(game.stage).toMatchObject({ phase: "won", done: 22, total: 22, xp, lives, bestCombo });
    }
  });

  it("comes once for each word, and adds nothing to the words right in a row", () => {
    const newOnes = Array.from({ length: 4 }, (_, i) => word(100 + i, { standing: "new", unit: "U2" }));
    for (let seed = 0; seed < 20; seed++) {
      // Missing the New Words once is free, so four can be missed.
      const game = new Play([...metWords(40), ...newOnes], seed, PHONE, ["U2"]).begin();
      while (game.stage.done < 20) {
        if (game.stage.promptKind === "new" && !game.stage.missedPrompt) game.shootWrong();
        game.shootRight();
      }
      const { combo } = game.stage;
      const again: string[] = [];
      while (game.stage.phase === "play") {
        again.push(game.stage.prompt.id);
        game.shootRight();
      }
      expect(again.sort()).toEqual(newOnes.map((w) => w.id));
      expect(game.stage.combo).toBe(combo);
    }
  });

  it("costs no life, however often the learner misses", () => {
    const game = missing([0, 5]);
    for (let i = 0; i < 5; i++) expect(game.shootWrong()).toMatchObject([{ type: "missed", free: true }]);
    expect(game.stage).toMatchObject({ lives: 1, total: 22 });
    game.shootRight();
    game.shootRight();
    expect(game.stage.phase).toBe("won");
  });

  it("brings back every word missed last time in the next Stage", () => {
    const words = metWords(40).map((w, i) => ({ ...w, missedBefore: i % 8 === 0 }));
    for (let seed = 0; seed < 20; seed++) {
      const game = new Play(words, seed).begin();
      for (let i = 0; i < 20; i++) game.shootRight();
      const asked = game.happenings("right").map((h) => h.bubble.word);
      expect(asked.filter((w) => w.missedBefore)).toHaveLength(5);
    }
  });
});

describe("words missed before", () => {
  it("are not kept out by a New Word with a like meaning", () => {
    const words = [
      ...metWords(40),
      word(50, { gloss_vi: "để, cho phép", missedBefore: true }),
      word(51, { gloss_vi: "cho phép", standing: "new", unit: "U2" }),
    ];
    for (let seed = 0; seed < 20; seed++) {
      const { toAsk, newWords } = createStage({ number: 1, words, newFrom: ["U2"], money: NOTHING, sky: PHONE, random: seeded(seed) });
      expect(toAsk.map((w) => w.id)).toContain("w50|n");
      expect(newWords).toEqual([]);
    }
  });

  it("stay missed when they come round again in the same Stage", () => {
    const game = new Play(metWords(10)).begin();
    const { id } = game.stage.prompt;
    game.shootWrong();
    while (game.stage.phase === "play") game.shootRight();
    const answers = game.happenings("right").filter((h) => h.bubble.word.id === id);
    expect(answers.map((h) => [h.firstTry, h.helped])).toEqual([[false, true], [false, false], [false, false]]);
  });
});

describe("the ten Stages", () => {
  const at = (number: number, words = metWords(40), seed = 1) => new Play(words, seed, PHONE, [], number).begin();
  const TABLE: [stage: number, bubbles: number, crossing: number][] = [
    [1, 5, 12], [2, 6, 11.5], [3, 6, 10.5], [4, 7, 10], [5, 7, 9.5],
    [6, 8, 9], [7, 8, 8.5], [8, 9, 8], [9, 9, 7.5], [10, 10, 7],
  ];

  it.each(TABLE)("Stage %i has about %i bubbles, which cross in %d seconds", (number, bubbles, crossing) => {
    const counts: number[] = [];
    for (let seed = 0; seed < 5; seed++) {
      const game = at(number, metWords(40), seed);
      const { id, y } = game.stage.bubbles[0];
      game.wait(1);
      const risen = y - game.stage.bubbles.find((b) => b.id === id)!.y;
      expect((PHONE.height + 100) / risen).toBeCloseTo(crossing, 0);
      game.wait(crossing);
      for (let i = 0; i < 10; i++) {
        counts.push(game.stage.bubbles.length);
        game.wait(crossing / 20);
      }
      expect(game.stage.phase).toBe("play");
    }
    const mean = counts.reduce((a, b) => a + b) / counts.length;
    expect(Math.abs(mean - bubbles)).toBeLessThan(0.7);
  });

  it.each(TABLE)("Stage %i keeps its sky busy, with something to choose from, for a quick learner", (number, bubbles) => {
    let answers = 0;
    let alone = 0;
    let up = 0;
    for (let seed = 0; seed < 10; seed++) {
      const game = at(number, metWords(40), seed);
      const inSight = () => game.stage.bubbles.filter((b) => b.y < PHONE.height - 20);
      for (let i = 0; i < 20; i++) {
        game.wait(0.8);
        game.until(() => inSight().some((b) => b.word.id === game.stage.prompt.id));
        game.wait(0.7);
        answers++;
        up += game.stage.bubbles.length;
        if (inSight().length < 2) alone++;
        game.shootRight();
      }
    }
    expect(alone / answers).toBeLessThan(0.05);
    expect(up / answers).toBeGreaterThan(bubbles * 0.65);
  });

  it("leave out meanings too long for a bubble when bubbles carry meanings", () => {
    const words = [...metWords(30), word(50, { gloss_vi: "Một miếng vật liệu nhỏ để dính vào vật và cho biết" })];
    const has = (number: number) =>
      createStage({ number, words, newFrom: [], money: NOTHING, sky: PHONE, random: seeded(1) }).pool.some((w) => w.id === "w50|n");
    expect([has(6), has(7)]).toEqual([true, false]);
  });

  it("send up more wrong bubbles of the same part of speech from Stage 4", () => {
    const words = Array.from({ length: 80 }, (_, i) => word(i, { pos: ["n", "v", "j", "r"][i % 4] }));
    const share = (number: number) => {
      let same = 0;
      let all = 0;
      for (let seed = 0; seed < 10; seed++) {
        const game = at(number, words, seed);
        for (let i = 0; i < 9; i++) {
          const before = game.stage.nextId;
          game.wait(4);
          const { prompt, bubbles } = game.stage;
          const fresh = bubbles.filter((b) => b.id >= before && b.word.id !== prompt.id);
          same += fresh.filter((b) => b.word.pos === prompt.pos).length;
          all += fresh.length;
          game.shootRight();
        }
      }
      return same / all;
    };
    expect(share(3)).toBeLessThan(0.4);
    expect(share(4)).toBeGreaterThan(0.6);
  });

  it("switch to listening once, half-way, from Stage 7, and no bubble moves", () => {
    for (const number of [1, 6, 7, 10]) {
      const game = at(number);
      game.shootWrong();
      const heard: boolean[] = [];
      while (game.stage.phase === "play") {
        heard.push(isListening(game.stage));
        game.until(() => !!game.right);
        const { id } = game.right!;
        const others = game.stage.bubbles.filter((b) => b.id !== id);
        game.shootRight();
        expect(game.stage.bubbles).toEqual(others);
      }
      // 20 words and one second chance, which stays in listening.
      expect(heard).toEqual(Array.from({ length: 21 }, (_, i) => number >= 7 && i >= 10));
    }
  });

  it("carry the meaning on every bubble while listening, and the word before that", () => {
    const game = at(7);
    expect(game.stage.bubbles.map((b) => bubbleText(game.stage, b))).toEqual(game.stage.bubbles.map((b) => b.word.lemma));
    for (let i = 0; i < 10; i++) game.shootRight();
    expect(game.stage.bubbles.map((b) => bubbleText(game.stage, b))).toEqual(
      game.stage.bubbles.map((b) => b.word.gloss_vi)
    );
  });

  it("never mix words that sound the same when the learner has to listen", () => {
    const words = [
      ...metWords(30),
      word(50, { lemma: "see", ipa: "/sˈi/" }),
      word(51, { lemma: "sea", ipa: "/sˈi/" }),
      word(52, { lemma: "ascii", ipa: "/ˈsi/" }),
    ];
    const seen = (number: number) => {
      const together = new Set<number>();
      for (let seed = 0; seed < 20; seed++) {
        const { pool } = createStage({ number, words, newFrom: [], money: NOTHING, sky: PHONE, random: seeded(seed) });
        together.add(pool.filter((w) => w.ipa).length);
      }
      return [...together];
    };
    expect(seen(6)).toEqual([3]);
    expect(seen(7)).toEqual([1]);
  });

  it("give a star for every life left", () => {
    for (const misses of [0, 1, 2]) {
      const game = at(3);
      for (let i = 0; i < misses; i++) game.shootWrong();
      while (game.stage.phase === "play") game.shootRight();
      expect(game.happenings("won")).toEqual([{ type: "won", stars: 3 - misses }]);
    }
  });
});

describe("Critters", () => {
  /** A long look at the sky, without shooting a word. Lives do not matter here. */
  const watch = (game: Play, seconds: number, each: () => void) => {
    for (let t = 0; t < seconds; t += FRAME) {
      game.stage = { ...game.stage, lives: 3 };
      game.send({ type: "tick", seconds: FRAME });
      each();
    }
  };

  it("fly right across, one every 5 to 8 seconds, taking turns", () => {
    for (let seed = 0; seed < 5; seed++) {
      const game = new Play(metWords(40), seed).begin();
      const passed = new Map<number, { animal: string; at: number; from: number; to: number }>();
      let clock = 0;
      watch(game, 70, () => {
        clock += FRAME;
        for (const c of game.stage.critters) {
          const known = passed.get(c.id) ?? { animal: c.animal, at: clock, from: c.x, to: c.x };
          passed.set(c.id, { ...known, to: c.x });
          expect(c.y).toBeGreaterThan(0);
          expect(c.y).toBeLessThan(PHONE.height * 0.6);
        }
      });
      const all = [...passed.values()];
      const waits = all.map((c, i) => c.at - (all[i - 1]?.at ?? 0));
      expect(Math.min(...waits)).toBeGreaterThan(4.9);
      expect(Math.max(...waits)).toBeLessThan(8.1);
      for (let i = 3; i < all.length; i++) expect(all[i].animal).toBe(all[i - 3].animal);
      expect(new Set(all.slice(0, 3).map((c) => c.animal))).toEqual(new Set(["pig", "duck", "chicken"]));
      const { from, to } = all[0];
      expect(Math.abs(to - from)).toBeGreaterThan(PHONE.width);
    }
  });

  it("cost nothing when they get away", () => {
    // No bubble may escape meanwhile, so words are answered.
    let gone = false;
    let seen = false;
    for (let i = 0; i < 19 && !gone; i++) {
      for (let t = 0; t < 2 && !gone; t += FRAME) {
        play.send({ type: "tick", seconds: FRAME });
        gone = seen && !play.stage.critters.length;
        seen ||= play.stage.critters.length > 0;
      }
      if (!gone) play.shootRight();
    }
    expect(gone).toBe(true);
    expect(play.stage).toMatchObject({ lives: 3, missed: [] });
    expect(play.stage.combo).toBe(play.stage.done);
  });

  it("drop 5 Coins (60%), 10 (30%) or 20 (10%), and leave the words alone", () => {
    const drops: number[] = [];
    for (let seed = 0; seed < 400; seed++) {
      const game = new Play(metWords(40), seed).begin();
      game.shootRight();
      game.until(() => game.stage.critters.length > 0);
      const { combo, lives, prompt, bubbles, money } = game.stage;
      const [critter] = game.stage.critters;
      const [hit, paid] = game.send({ type: "shoot", id: critter.id });
      if (hit.type !== "critter") throw new Error(hit.type);
      expect(hit.critter).toEqual(critter);
      expect(paid).toEqual({ type: "money", change: { coins: hit.coins, diamonds: 0 } });
      expect(game.stage).toMatchObject({ combo, lives, prompt, bubbles, critters: [], money: { coins: money.coins + hit.coins } });
      drops.push(hit.coins);
    }
    const share = (coins: number) => drops.filter((d) => d === coins).length / drops.length;
    expect(share(5) + share(10) + share(20)).toBe(1);
    expect(share(5)).toBeCloseTo(0.6, 1);
    expect(share(10)).toBeCloseTo(0.3, 1);
    expect(share(20)).toBeCloseTo(0.1, 1);
  });
});

describe("Coins and Diamonds", () => {
  const RICH = { coins: 100, diamonds: 10 };
  const rich = (seed = 1, money = RICH) => new Play(metWords(40), seed, PHONE, [], 1, money).begin();

  it("give 1 Coin for each word right first time, and nothing after a miss", () => {
    play.shootRight();
    expect(play.stage.money.coins).toBe(1);
    play.shootWrong();
    play.shootRight();
    expect(play.stage.money.coins).toBe(1);
  });

  it("give a Coin only once for a word that comes round again", () => {
    const game = new Play(metWords(10)).begin();
    while (game.stage.phase === "play") game.shootRight();
    expect(game.stage.money.coins).toBe(10);
  });

  it("send up one Diamond bubble for every 4 right in a row", () => {
    for (let i = 0; i < 3; i++) play.shootRight();
    expect(play.stage.diamondsDue).toBe(0);
    play.shootRight();
    play.until(() => play.stage.treats.length > 0);
    const [treat] = play.stage.treats;
    expect(treat.holds).toBe("diamond");

    const { combo, lives, prompt } = play.stage;
    expect(play.send({ type: "shoot", id: treat.id })).toEqual([
      { type: "treat", treat },
      { type: "money", change: { coins: 0, diamonds: 1 } },
    ]);
    expect(play.stage).toMatchObject({ combo, lives, prompt, treats: [], money: { diamonds: 1 } });
    play.wait(2);
    expect(play.stage.treats).toEqual([]);

    play.shootWrong();
    for (let i = 0; i < 4; i++) play.shootRight();
    expect(play.happenings("diamondDue")).toHaveLength(1);
    play.shootRight();
    expect(play.happenings("diamondDue")).toHaveLength(2);
  });

  it("keep a Diamond bubble clear of the others when the phone is turned", () => {
    let kept = 0;
    for (let seed = 0; seed < 20; seed++) {
      const game = new Play(metWords(40), seed, { width: 700, height: 300 }).begin();
      for (let i = 0; i < 4; i++) game.shootRight();
      game.until(() => game.stage.treats.some((t) => t.y < 250));
      game.send({ type: "resize", sky: { width: 320, height: 500 } });
      expectFairSky(game.stage);
      kept += game.stage.treats.length;
    }
    expect(kept).toBeGreaterThan(10);
  });

  it("send hearts only when lives are missing, and never above 3", () => {
    let hearts = 0;
    for (let seed = 0; seed < 60; seed++) {
      const game = new Play(metWords(40), seed).begin();
      if (seed % 2) game.shootWrong();
      while (game.stage.phase === "play") {
        game.wait(1.5);
        game.shootRight();
        const heart = game.stage.treats.find((t) => t.holds === "heart");
        if (!heart) continue;
        expect(seed % 2).toBe(1);
        hearts++;
        expect(game.stage.lives).toBe(2);
        game.send({ type: "shoot", id: heart.id });
        expect(game.stage.lives).toBe(3);
        break;
      }
    }
    expect(hearts).toBeGreaterThan(5);
  });

  it("report every change, so that what is saved adds up", () => {
    const game = rich();
    game.send({ type: "slow" });
    game.send({ type: "hint" });
    while (game.stage.phase === "play") {
      game.shootRight();
      for (const t of [...game.stage.treats, ...game.stage.critters]) game.send({ type: "shoot", id: t.id });
    }
    const total = game.happenings("money").reduce(
      (sum, { change }) => ({ coins: sum.coins + change.coins, diamonds: sum.diamonds + change.diamonds }),
      RICH
    );
    expect(game.stage.money).toEqual(total);
    expect(game.stage.earned).toEqual({ coins: total.coins - 100 + 25, diamonds: total.diamonds - 10 });
  });

  it("buy 6 seconds at 40% speed for 10 Coins", () => {
    const game = rich();
    const speed = () => {
      const { id, y } = game.stage.bubbles.at(-1)!;
      game.send({ type: "tick", seconds: FRAME });
      return (y - game.stage.bubbles.find((b) => b.id === id)!.y) / FRAME;
    };
    const normal = speed();
    expect(game.send({ type: "slow" })).toMatchObject([{ type: "bought", help: "slow" }, { change: { coins: -10, diamonds: 0 } }]);
    expect(speed() / normal).toBeCloseTo(0.4, 5);
    expect(canBuy(game.stage, "slow")).toBe(false);
    game.wait(5.8);
    expect(speed() / normal).toBeCloseTo(0.4, 5);
    game.wait(0.3);
    expect(speed() / normal).toBeCloseTo(1, 5);
    expect(game.stage.money.coins).toBe(90);
  });

  it("buy a 4-second hint for 15 Coins, which ends with the word", () => {
    const game = rich();
    expect(isGlowing(game.stage)).toBe(false);
    game.send({ type: "hint" });
    expect(isGlowing(game.stage)).toBe(true);
    expect(game.send({ type: "hint" })).toEqual([]);
    expect(game.stage.money.coins).toBe(85);
    game.wait(3.8);
    expect(isGlowing(game.stage)).toBe(true);
    game.wait(0.3);
    expect(isGlowing(game.stage)).toBe(false);

    game.send({ type: "hint" });
    expect(game.shootRight()[0]).toMatchObject({ type: "right", firstTry: true, xp: 2 });
    expect(isGlowing(game.stage)).toBe(false);
  });

  it("sell nothing the learner cannot pay for, or does not need", () => {
    const poor = rich(1, { coins: 9, diamonds: 1 });
    for (const help of ["slow", "hint", "revive"] as const) expect(poor.send({ type: help })).toEqual([]);
    for (let i = 0; i < 3; i++) poor.shootWrong();
    expect(poor.send({ type: "revive" })).toEqual([]);
    expect(poor.stage).toMatchObject({ phase: "lost", money: { coins: 9, diamonds: 1 } });

    const game = rich();
    expect(game.send({ type: "revive" })).toEqual([]);
    game.shootWrong();
    // The right bubble glows already.
    expect(game.send({ type: "hint" })).toEqual([]);
    game.send({ type: "pause" });
    expect(game.send({ type: "slow" })).toEqual([]);
  });

  it("bring the learner back with 1 life for 2 Diamonds, as often as they can pay", () => {
    const game = rich(1, { coins: 0, diamonds: 4 });
    for (let i = 0; i < 3; i++) game.shootWrong();
    const { prompt, done } = game.stage;
    for (const left of [2, 0]) {
      expect(game.stage.phase).toBe("lost");
      game.send({ type: "revive" });
      expect(game.stage).toMatchObject({ phase: "play", lives: 1, prompt, done, money: { diamonds: left } });
      game.shootWrong();
    }
    expect(game.send({ type: "revive" })).toEqual([]);
    expect(game.stage.phase).toBe("lost");
  });

  it("do not let a learner just brought back lose at once to a bubble already on its way out", () => {
    const game = rich();
    game.shootWrong();
    game.shootWrong();
    game.until(() => !!game.right && game.right.y < 0);
    game.shootWrong();
    game.send({ type: "revive" });
    game.until(() => !game.right);
    expect(game.stage).toMatchObject({ phase: "play", lives: 1 });
  });

  it("count the learner's money again when it changed elsewhere", () => {
    const game = rich();
    game.send({ type: "recount", money: { coins: 9, diamonds: 0 } });
    expect(canBuy(game.stage, "slow")).toBe(false);
    expect(game.stage).toMatchObject({ money: { coins: 9, diamonds: 0 }, earned: NOTHING });
  });
});
