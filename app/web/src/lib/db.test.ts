import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { learnedWords } from "./reviewQuiz";
import { FIRST_OUTFIT, openGiftBox, takeDailyGift } from "./shop";

type Store = typeof import("./db");
let store: Store;

/** From here on the learner is on another computer: an empty browser. */
async function openNewComputer() {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.resetModules();
  store = await import("./db");
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await openNewComputer();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const onDay = (day: string) => vi.setSystemTime(new Date(`${day}T12:00:00Z`));
const speak = (id: string) => store.markWordState(id, "recalled", true);

describe("writing a sentence in review", () => {
  it("never counts as a spoken day, even on two different days", async () => {
    onDay("2026-12-01");
    await store.recordWrittenSentence("fix|v");
    onDay("2026-12-02");
    await store.recordWrittenSentence("fix|v");

    const word = (await store.getAllWordProgress())["fix|v"];
    expect(word.state).toBe("recalled");
    expect(word.spokenDays).toEqual([]);
  });

  it("keeps the spoken days and state the learner already earned by speaking", async () => {
    onDay("2026-12-01");
    await speak("fix|v");
    onDay("2026-12-02");
    await store.recordWrittenSentence("fix|v");

    const word = (await store.getAllWordProgress())["fix|v"];
    expect(word.state).toBe("recalled");
    expect(word.spokenDays).toEqual(["2026-12-01"]);
  });

  it("gives 3 XP", async () => {
    onDay("2026-12-01");
    await store.recordWrittenSentence("fix|v");

    expect((await store.getStats()).xp).toBe(3);
  });
});

describe("a right answer in a Game", () => {
  const fix = async () => (await store.getAllWordProgress())["fix|v"];

  it("makes the word recognised and gives the XP, but never a spoken day", async () => {
    onDay("2026-12-01");
    await store.recordGameAnswer("fix|v", 2);
    onDay("2026-12-02");
    await store.recordGameAnswer("fix|v", 2);

    expect(await fix()).toMatchObject({ state: "recognised", spokenDays: [] });
    expect((await store.getStats()).xp).toBe(4);
  });

  it("never lowers a better-known word", async () => {
    onDay("2026-12-01");
    await speak("fix|v");
    await store.recordGameAnswer("fix|v", 0);

    expect(await fix()).toMatchObject({ state: "recalled", spokenDays: ["2026-12-01"] });
    expect((await store.getStats()).lastDay).toBeNull();
  });
});

describe("words missed in a Game", () => {
  it("are remembered until the learner gets them right first time", async () => {
    expect(await store.getMissedWords()).toEqual([]);
    await store.recordGameMiss("fix|v");
    await store.recordGameMiss("help|v");
    await store.recordGameMiss("fix|v");
    expect(await store.getMissedWords()).toEqual(["fix|v", "help|v"]);

    await store.recordGameAnswer("fix|v", 2);
    expect(await store.getMissedWords()).toEqual(["help|v"]);
  });
});

describe("the New Words switch", () => {
  it("is on at first, and remembers the learner's choice", async () => {
    expect(await store.getGameSettings()).toEqual({ newWords: true });
    await store.saveGameSettings({ newWords: false });
    expect(await store.getGameSettings()).toEqual({ newWords: false });
  });
});

describe("the music switch", () => {
  it("is kept beside the New Words switch, each changing alone", async () => {
    await store.saveGameSettings({ music: false });
    expect(await store.getGameSettings()).toEqual({ newWords: true, music: false });
    await store.saveGameSettings({ newWords: false });
    expect(await store.getGameSettings()).toEqual({ newWords: false, music: false });
    await store.saveGameSettings({ music: true });
    expect(await store.getGameSettings()).toEqual({ newWords: false, music: true });
  });

  it("travels in the progress file", async () => {
    await store.saveGameSettings({ music: false });
    const file = await store.exportProgressJson();
    await openNewComputer();
    await store.importProgressJson(file);
    expect((await store.getGameSettings()).music).toBe(false);
  });
});

describe("stars of the Balloon Game", () => {
  it("keep the best result of each Stage", async () => {
    expect(await store.getBalloonStars()).toEqual([]);
    await store.recordStars(1, 2);
    await store.recordStars(2, 1);
    await store.recordStars(1, 1);
    expect(await store.getBalloonStars()).toEqual([2, 1]);
    await store.recordStars(1, 3);
    expect(await store.getBalloonStars()).toEqual([3, 1]);
  });
});

describe("the Sentence Battle", () => {
  it("keeps its own best stars of each Stage, apart from the Balloon Game's", async () => {
    await store.recordStars(1, 3);
    await store.recordBattleStars(1, 1);
    await store.recordBattleStars(1, 2);
    await store.recordBattleStars(1, 1);
    expect(await store.getBattleStars()).toEqual([2]);
    expect(await store.getBalloonStars()).toEqual([3]);
  });

  it("a right sentence makes its word recalled with the XP given, and no spoken day", async () => {
    onDay("2026-12-01");
    await store.recordWrittenSentence("fix|v", 0);
    await store.recordWrittenSentence("fix|v", 8);
    const word = (await store.getAllWordProgress())["fix|v"];
    expect(word.state).toBe("recalled");
    expect(word.spokenDays).toEqual([]);
    expect((await store.getStats()).xp).toBe(8);
  });

  it("remembers missed sentences until built right first time, apart from the Balloon Game's, and never exports them", async () => {
    await store.recordBattleMiss("fix|v");
    await store.recordBattleMiss("help|v");
    await store.recordBattleMiss("fix|v");
    await store.recordGameMiss("go|v");
    expect(await store.getBattleMisses()).toEqual(["fix|v", "help|v"]);
    expect(await store.getMissedWords()).toEqual(["go|v"]);
    expect(await store.exportProgressJson()).not.toContain("help|v");

    await store.recordBattleAnswer("fix|v", 3);
    expect(await store.getBattleMisses()).toEqual(["help|v"]);
    expect((await store.getAllWordProgress())["fix|v"].state).toBe("recalled");
    expect((await store.getStats()).xp).toBe(3);
  });
});

describe("Coins and Diamonds", () => {
  it("are kept, apart from XP, and never fall below zero", async () => {
    expect(await store.getMoney()).toEqual({ coins: 0, diamonds: 0 });
    await Promise.all([
      store.changeMoney({ coins: 20, diamonds: 0 }),
      store.changeMoney({ coins: 1, diamonds: 1 }),
      store.changeMoney({ coins: -15, diamonds: 0 }),
    ]);
    expect(await store.getMoney()).toEqual({ coins: 6, diamonds: 1 });
    expect((await store.getStats()).xp).toBe(0);
    await store.changeMoney({ coins: -10, diamonds: 0 });
    expect(await store.getMoney()).toEqual({ coins: 0, diamonds: 1 });
  });
});

describe("the Shop", () => {
  const PRICES: [id: "party" | "conical" | "sunglasses" | "crown" | "star" | "carrot" | "rainbow", coins: number, diamonds: number][] = [
    ["party", 20, 0], ["conical", 50, 0], ["sunglasses", 80, 0], ["crown", 0, 5],
    ["star", 50, 0], ["carrot", 100, 0], ["rainbow", 200, 0],
  ];
  const PIG = { hero: "pig", hat: null, sunglasses: false, gun: "bubble" };

  it("starts everyone with a pig and a bubble gun", async () => {
    expect(await store.getBelongings()).toEqual({ money: { coins: 0, diamonds: 0 }, items: [], outfit: PIG, lastGiftDay: null });
  });

  it.each(PRICES)("sells %s for %i Coins and %i Diamonds, once, to be worn at once", async (id, coins, diamonds) => {
    await store.changeMoney({ coins, diamonds });
    // A fast double tap.
    const [first, second] = await Promise.all([store.buyItem(id), store.buyItem(id)]);
    expect(first).toMatchObject({ money: { coins: 0, diamonds: 0 }, items: [id] });
    expect(second).toBeNull();
    const { outfit } = await store.getBelongings();
    expect(Object.values(outfit)).toContain(id === "sunglasses" ? true : id);

    await store.changeMoney({ coins, diamonds });
    expect(await store.buyItem(id)).toBeNull();
    expect((await store.getBelongings()).money).toEqual({ coins, diamonds });
  });

  it.each(PRICES)("does not sell %s for one less", async (id, coins, diamonds) => {
    const less = { coins: Math.max(0, coins - 1), diamonds: Math.max(0, diamonds - 1) };
    await store.changeMoney(less);
    const before = await store.getBelongings();
    expect(await store.buyItem(id)).toBeNull();
    expect(await store.getBelongings()).toEqual(before);
  });

  it("swaps hats and guns, and keeps the Hero", async () => {
    await store.chooseHero("duck");
    await store.changeMoney({ coins: 300, diamonds: 0 });
    for (const id of ["party", "sunglasses", "star", "conical", "carrot"] as const) await store.buyItem(id);
    expect((await store.getBelongings()).outfit).toEqual({ hero: "duck", hat: "conical", sunglasses: true, gun: "carrot" });

    await store.wearItem("star", true);
    await store.wearItem("conical", false);
    await store.wearItem("sunglasses", false);
    expect((await store.getBelongings()).outfit).toEqual({ hero: "duck", hat: null, sunglasses: false, gun: "star" });
    await store.wearItem("star", false);
    expect(await store.wearItem("crown", true)).toBeNull();
    expect((await store.getBelongings()).outfit).toEqual({ ...PIG, hero: "duck" });
  });

  it("puts a new item in every gift box, until everything is owned", async () => {
    await store.changeMoney({ coins: 80 * 8, diamonds: 0 });
    for (let n = 1; n <= 7; n++) expect(new Set((await store.openGiftBox())!.items).size).toBe(n);
    expect(await store.openGiftBox()).toBeNull();
    expect((await store.getBelongings()).money.coins).toBe(80);
  });

  it("does not sell a gift box for 79 Coins, and gives every item the same chance", async () => {
    await store.changeMoney({ coins: 79, diamonds: 9 });
    expect(await store.openGiftBox()).toBeNull();

    await store.changeMoney({ coins: 1, diamonds: 0 });
    const has = await store.getBelongings();
    const found = Array.from({ length: 70 }, (_, i) => openGiftBox(has, () => i / 70)!.items[0]);
    for (const [id] of PRICES) expect(found.filter((f) => f === id)).toHaveLength(10);
  });

  it("gives 10, 15, 20 or 30 Coins once a day, from midnight in Vietnam", async () => {
    vi.setSystemTime(new Date("2026-12-04T16:59:00Z"));
    const [gift, again] = await Promise.all([store.takeDailyGift(() => 0), store.takeDailyGift(() => 0)]);
    expect(gift).toMatchObject({ money: { coins: 10 }, lastGiftDay: "2026-12-04" });
    expect(again).toBeNull();

    vi.setSystemTime(new Date("2026-12-04T17:00:00Z"));
    expect(await store.takeDailyGift(() => 0.99)).toMatchObject({ money: { coins: 40 }, lastGiftDay: "2026-12-05" });
    const gifts = [0, 0.25, 0.5, 0.75].map(
      (r) => takeDailyGift({ money: { coins: 0, diamonds: 0 }, items: [], outfit: FIRST_OUTFIT, lastGiftDay: null }, "2026-12-06", () => r)!.money.coins
    );
    expect(gifts).toEqual([10, 15, 20, 30]);
  });

  it("changes 50 Coins into 1 Diamond", async () => {
    await store.changeMoney({ coins: 99, diamonds: 0 });
    expect(await store.buyDiamond()).toMatchObject({ money: { coins: 49, diamonds: 1 } });
    expect(await store.buyDiamond()).toBeNull();
    expect((await store.getBelongings()).money).toEqual({ coins: 49, diamonds: 1 });
  });
});

describe("speaking a self-made sentence", () => {
  it("makes a word used only on the second different day", async () => {
    onDay("2026-12-01");
    await speak("fix|v");
    await speak("fix|v");
    expect((await store.getAllWordProgress())["fix|v"].state).toBe("recalled");

    onDay("2026-12-02");
    await speak("fix|v");
    expect((await store.getAllWordProgress())["fix|v"].state).toBe("used");
  });
});

describe("a day runs from midnight to midnight in Vietnam (GMT+7)", () => {
  const at = (time: string) => vi.setSystemTime(new Date(`${time}+07:00`));
  const fix = async () => (await store.getAllWordProgress())["fix|v"];

  it("counts one morning as one spoken day", async () => {
    at("2026-12-02T06:50:00");
    await speak("fix|v");
    at("2026-12-02T07:10:00");
    await speak("fix|v");

    expect(await fix()).toMatchObject({ state: "recalled", spokenDays: ["2026-12-02"] });
  });

  it("starts a new spoken day at midnight", async () => {
    at("2026-12-01T23:50:00");
    await speak("fix|v");
    at("2026-12-02T00:10:00");
    await speak("fix|v");

    expect(await fix()).toMatchObject({ state: "used", spokenDays: ["2026-12-01", "2026-12-02"] });
  });

  it("counts the streak in the same days", async () => {
    at("2026-12-01T20:00:00");
    await store.addXp(1);
    at("2026-12-02T06:50:00");
    await store.addXp(1);
    at("2026-12-02T07:10:00");
    expect(await store.addXp(1)).toEqual({ xp: 3, streak: 2, lastDay: "2026-12-02" });

    at("2026-12-03T23:50:00");
    expect((await store.getStats()).streak).toBe(2);
    at("2026-12-04T00:10:00");
    expect((await store.getStats()).streak).toBe(0);
  });
});

describe("ticking Met Words", () => {
  const word = async (id: string) => (await store.getAllWordProgress())[id];
  const ticked = async () => [...(await store.getGameWordIds())].sort();

  it("moves new words to seen, without a spoken day", async () => {
    await store.tickWords(["fix|v", "help|v"]);

    expect(await word("fix|v")).toMatchObject({ state: "seen", spokenDays: [] });
    expect(await ticked()).toEqual(["fix|v", "help|v"]);
  });

  it("leaves a better-known word exactly as it was", async () => {
    onDay("2026-12-01");
    await speak("fix|v");
    const before = await word("fix|v");
    onDay("2026-12-02");
    await store.tickWords(["fix|v"]);

    expect(await word("fix|v")).toEqual(before);
  });

  it("counts words met in lessons as ticked already", async () => {
    await store.markWordState("fix|v", "recognised");

    expect(await ticked()).toEqual(["fix|v"]);
  });

  it("unticks a word without touching its progress, and ticking brings it back", async () => {
    onDay("2026-12-01");
    await speak("fix|v");
    await store.tickWords(["help|v"]);
    const before = await store.getAllWordProgress();

    await store.untickWords(["fix|v"]);
    expect(await ticked()).toEqual(["help|v"]);
    expect(await store.getAllWordProgress()).toEqual(before);

    await store.tickWords(["fix|v"]);
    expect(await ticked()).toEqual(["fix|v", "help|v"]);
    expect(await store.getAllWordProgress()).toEqual(before);
  });

  it("puts ticked words in review, and keeps unticked ones there", async () => {
    await store.tickWords(["fix|v", "help|v"]);
    await store.untickWords(["help|v"]);
    const all = ["fix|v", "help|v", "be|v"].map((id) => ({
      id, lemma: id, pos: "v", level: "L1", unit: "", ipa: "", gloss_vi: id,
    }));

    const review = learnedWords(all, await store.getAllWordProgress()).map((w) => w.id);
    expect(review.sort()).toEqual(["fix|v", "help|v"]);
  });
});

describe("importing a progress file", () => {
  const word = async (id: string) => (await store.getAllWordProgress())[id];

  it("never lowers a word this computer knows better", async () => {
    onDay("2026-12-01");
    await store.markWordState("fix|v", "seen");
    await store.markWordState("help|v", "recalled");
    const file = await store.exportProgressJson();

    await openNewComputer();
    onDay("2026-12-05");
    await store.markWordState("fix|v", "recalled");
    await store.importProgressJson(file);

    expect(await word("fix|v")).toMatchObject({ state: "recalled", lastPracticedAt: "2026-12-05T12:00:00.000Z" });
    expect((await word("help|v")).state).toBe("recalled");
  });

  it("takes the better state and later practice from the file", async () => {
    await openNewComputer();
    onDay("2026-12-05");
    await store.markWordState("fix|v", "recalled");
    const file = await store.exportProgressJson();

    await openNewComputer();
    onDay("2026-12-01");
    await store.markWordState("fix|v", "seen");
    await store.importProgressJson(file);

    expect(await word("fix|v")).toMatchObject({ state: "recalled", lastPracticedAt: "2026-12-05T12:00:00.000Z" });
  });

  it("adds up spoken days, so one day on each computer makes a word used", async () => {
    onDay("2026-12-02");
    await speak("fix|v");
    const file = await store.exportProgressJson();

    await openNewComputer();
    onDay("2026-12-01");
    await speak("fix|v");
    await store.importProgressJson(file);

    expect(await word("fix|v")).toMatchObject({ state: "used", spokenDays: ["2026-12-01", "2026-12-02"] });
  });

  it("does not count the same spoken day twice", async () => {
    onDay("2026-12-01");
    await speak("fix|v");
    const file = await store.exportProgressJson();

    await openNewComputer();
    await speak("fix|v");
    await store.importProgressJson(file);

    expect(await word("fix|v")).toMatchObject({ state: "recalled", spokenDays: ["2026-12-01"] });
  });

  const LESSON = "L1-U001-actions-1";
  const link = (url: string) => ({ url, title: url, kind: "article" as const, source: "Link" });

  it("keeps completed steps from both sides and the more recent current step", async () => {
    onDay("2026-12-05");
    await store.saveUnitStep(LESSON, 3, 2);
    const file = await store.exportProgressJson();

    await openNewComputer();
    onDay("2026-12-01");
    await store.saveUnitStep(LESSON, 5, 1);
    await store.importProgressJson(file);

    expect(await store.getUnitProgress(LESSON)).toMatchObject({ currentStep: 3, completedSteps: [1, 2] });
  });

  it("continues with whichever lesson was opened last on either side", async () => {
    onDay("2026-12-01");
    await store.saveUnitStep(LESSON, 2);
    const file = await store.exportProgressJson();

    await openNewComputer();
    onDay("2026-12-05");
    await store.saveUnitStep("L1-U002-actions-2", 1);
    await store.importProgressJson(file);

    expect(await store.getLastActiveUnitId()).toBe("L1-U002-actions-2");
  });

  it("keeps added links and finished resource tasks from both sides, without repeats", async () => {
    await store.addCustomResource(LESSON, link("https://a.example"));
    await store.addCustomResource(LESSON, link("https://both.example"));
    await store.toggleDoneResource(LESSON, "https://a.example");
    await store.toggleDoneResource(LESSON, "https://both.example");
    const file = await store.exportProgressJson();

    await openNewComputer();
    await store.addCustomResource(LESSON, link("https://b.example"));
    await store.addCustomResource(LESSON, link("https://both.example"));
    await store.toggleDoneResource(LESSON, "https://b.example");
    await store.toggleDoneResource(LESSON, "https://both.example");
    await store.importProgressJson(file);

    const all = ["https://a.example", "https://b.example", "https://both.example"];
    expect((await store.getCustomResources(LESSON)).map((r) => r.url).sort()).toEqual(all);
    expect((await store.getDoneResources(LESSON)).sort()).toEqual(all);
  });

  it("keeps the higher XP with its own streak, and never adds them up", async () => {
    onDay("2026-12-04");
    await store.addXp(20);
    onDay("2026-12-05");
    await store.addXp(10);
    const file = await store.exportProgressJson();

    await openNewComputer();
    await store.addXp(5);
    await store.importProgressJson(file);
    expect(await store.getStats()).toEqual({ xp: 30, streak: 2, lastDay: "2026-12-05" });

    await store.addXp(100);
    await store.importProgressJson(file);
    expect((await store.getStats()).xp).toBe(130);
  });

  it("keeps a word unticked if either side unticked it", async () => {
    const all = ["be|v", "fix|v", "help|v"];
    await store.tickWords(all);
    await store.untickWords(["fix|v"]);
    const file = await store.exportProgressJson();

    await openNewComputer();
    await store.tickWords(all);
    await store.untickWords(["help|v"]);
    await store.importProgressJson(file);

    expect([...(await store.getGameWordIds())]).toEqual(["be|v"]);
  });

  it("keeps this computer's game settings, unless it has none", async () => {
    await store.saveGameSettings({ newWords: false });
    const file = await store.exportProgressJson();

    await openNewComputer();
    await store.importProgressJson(file);
    expect(await store.getGameSettings()).toEqual({ newWords: false });

    await store.saveGameSettings({ newWords: true });
    await store.importProgressJson(file);
    expect(await store.getGameSettings()).toEqual({ newWords: true });
  });

  it("keeps the better stars of each Stage", async () => {
    for (const [i, stars] of [3, 1, 2].entries()) await store.recordStars(i + 1, stars);
    const file = await store.exportProgressJson();

    await openNewComputer();
    for (const [i, stars] of [1, 2].entries()) await store.recordStars(i + 1, stars);
    await store.importProgressJson(file);
    expect(await store.getBalloonStars()).toEqual([3, 2, 2]);
  });

  it("keeps the higher Coins and the higher Diamonds, and never adds them up", async () => {
    await store.changeMoney({ coins: 50, diamonds: 1 });
    const file = await store.exportProgressJson();

    await openNewComputer();
    await store.changeMoney({ coins: 30, diamonds: 4 });
    for (let i = 0; i < 2; i++) {
      await store.importProgressJson(file);
      expect(await store.getMoney()).toEqual({ coins: 50, diamonds: 4 });
    }
  });

  it("keeps items from both sides, the later gift day, and this computer's outfit if it has one", async () => {
    onDay("2026-12-04");
    await store.takeDailyGift(() => 0);
    await store.changeMoney({ coins: 100, diamonds: 0 });
    await store.buyItem("party");
    const file = await store.exportProgressJson();

    await openNewComputer();
    // Not a choice of clothes, so the file's still come.
    onDay("2026-12-03");
    await store.takeDailyGift(() => 0);
    onDay("2026-12-04");
    await store.importProgressJson(file);
    const party = { hero: "pig", hat: "party", sunglasses: false, gun: "bubble" };
    expect(await store.getBelongings()).toEqual({ money: { coins: 90, diamonds: 0 }, items: ["party"], outfit: party, lastGiftDay: "2026-12-04" });
    expect(await store.takeDailyGift()).toBeNull();

    await openNewComputer();
    onDay("2026-12-05");
    await store.takeDailyGift(() => 0);
    await store.changeMoney({ coins: 50, diamonds: 0 });
    await store.buyItem("star");
    await store.importProgressJson(file);
    const { items, outfit, lastGiftDay } = await store.getBelongings();
    expect([...items].sort()).toEqual(["party", "star"]);
    expect(outfit).toEqual({ hero: "pig", hat: null, sunglasses: false, gun: "star" });
    expect(lastGiftDay).toBe("2026-12-05");
  });

  /** Everything a learner can build up, as it would be exported. */
  async function playEverything() {
    onDay("2026-12-04");
    await speak("fix|v");
    await store.markWordState("help|v", "seen");
    await store.untickWords(["help|v"]);
    await store.saveGameSettings({ newWords: false });
    await store.recordStars(1, 2);
    await store.recordBattleStars(1, 3);
    await store.recordBattleStars(2, 1);
    await store.changeMoney({ coins: 112, diamonds: 3 });
    await store.buyItem("carrot");
    await store.takeDailyGift(() => 0);
    await store.saveUnitStep(LESSON, 3, 2);
    await store.addCustomResource(LESSON, link("https://a.example"));
    await store.toggleDoneResource(LESSON, "https://a.example");
    await store.addXp(20);
  }
  const contents = async () => ({ ...JSON.parse(await store.exportProgressJson()), exportedAt: null });

  it("gives an empty browser exactly the exported progress", async () => {
    await playEverything();
    const [file, before] = [await store.exportProgressJson(), await contents()];

    await openNewComputer();
    expect(await store.importProgressJson(file)).toBe(2);
    expect(await contents()).toEqual(before);
  });

  it("changes nothing the second time", async () => {
    await playEverything();
    const file = await store.exportProgressJson();

    await openNewComputer();
    onDay("2026-12-06");
    await speak("fix|v");
    await store.addCustomResource(LESSON, link("https://b.example"));
    await store.addXp(5);
    await store.importProgressJson(file);
    const once = await contents();
    await store.importProgressJson(file);

    expect(await contents()).toEqual(once);
  });

  it("loses nothing when the learner is still saving as the import starts", async () => {
    await playEverything();
    const file = await store.exportProgressJson();

    await openNewComputer();
    onDay("2026-12-05");
    await Promise.all([
      speak("fix|v"),
      store.addXp(5),
      store.addCustomResource(LESSON, link("https://b.example")),
      store.toggleDoneResource(LESSON, "https://b.example"),
      store.saveUnitStep(LESSON, 1, 1),
      store.importProgressJson(file),
    ]);

    const all = ["https://a.example", "https://b.example"];
    expect(await word("fix|v")).toMatchObject({ state: "used", spokenDays: ["2026-12-04", "2026-12-05"] });
    expect((await store.getStats()).xp).toBeGreaterThanOrEqual(20);
    expect((await store.getCustomResources(LESSON)).map((r) => r.url).sort()).toEqual(all);
    expect((await store.getDoneResources(LESSON)).sort()).toEqual(all);
    expect((await store.getUnitProgress(LESSON))?.completedSteps).toEqual([1, 2]);
  });

  it("keeps the higher stars of each Stage, for both Games", async () => {
    await playEverything();
    const file = await store.exportProgressJson();
    expect(JSON.parse(file).games).toMatchObject({ balloonStars: [2], battleStars: [3, 1] });

    await openNewComputer();
    await store.recordStars(1, 3);
    await store.recordStars(2, 1);
    await store.recordBattleStars(1, 2);
    await store.recordBattleStars(2, 3);
    await store.recordBattleStars(3, 2);
    await store.importProgressJson(file);

    expect(await store.getBalloonStars()).toEqual([3, 1]);
    expect(await store.getBattleStars()).toEqual([3, 3, 2]);
  });

  it("reads a file exported before the Sentence Battle's stars were included", async () => {
    // As written by the site up to 2026-12-28.
    await playEverything();
    const old = JSON.parse(await store.exportProgressJson());
    old.schemaVersion = 3;
    delete old.games.battleStars;

    await openNewComputer();
    await store.recordBattleStars(1, 2);
    await store.importProgressJson(JSON.stringify(old));
    expect(await store.getBattleStars()).toEqual([2]);
    expect(await store.getBalloonStars()).toEqual([2]);
  });

  it("applies the two-day rule to a word this computer has never seen", async () => {
    const days = ["2026-12-02", "2026-12-01", "2026-12-02"];
    const file = {
      schemaVersion: 3,
      wordProgress: [{ id: "fix|v", state: "recalled", spokenDays: days, lastPracticedAt: "2026-12-02T03:00:00.000Z" }],
    };
    await store.importProgressJson(JSON.stringify(file));

    expect(await word("fix|v")).toMatchObject({ state: "used", spokenDays: ["2026-12-01", "2026-12-02"] });
  });

  it("reads a file exported before finished tasks were included", async () => {
    // As written by the site up to 2026-12-25.
    const old = {
      schemaVersion: 2,
      exportedAt: "2026-12-10T03:00:00.000Z",
      lastUnitId: LESSON,
      wordProgress: [
        { id: "fix|v", state: "recalled", spokenDays: ["2026-12-09"], lastPracticedAt: "2026-12-09T03:00:00.000Z", fsrsCard: { reps: 1 } },
      ],
      unitProgress: [{ unitId: LESSON, currentStep: 2, completedSteps: [1], updatedAt: "2026-12-09T03:00:00.000Z" }],
      customResources: [],
      stats: null,
    };

    expect(await store.importProgressJson(JSON.stringify(old))).toBe(1);
    expect((await word("fix|v")).state).toBe("recalled");
    expect(await store.getLastActiveUnitId()).toBe(LESSON);
  });

  describe("refuses, and changes nothing, when the file", () => {
    const good = { id: "fix|v", state: "used", spokenDays: [], lastPracticedAt: "2026-12-09T03:00:00.000Z" };
    const unit = { unitId: LESSON, currentStep: 2, completedSteps: [1], updatedAt: "2026-12-09T03:00:00.000Z" };
    const whole = { schemaVersion: 3, lastUnitId: null, wordProgress: [good], unitProgress: [unit], customResources: [], doneResources: [], stats: null };
    const file = (part: object) => JSON.stringify({ ...whole, ...part });

    it("(but takes it when nothing is wrong)", async () => {
      expect(await store.importProgressJson(file({}))).toBe(1);
    });

    it.each([
      ["is not JSON", "hello"],
      ["was cut short", file({}).slice(0, -5)],
      ["is empty", ""],
      ["is JSON of another kind", '{"name":"package","version":"1.0.0"}'],
      ["is a bare list", "[]"],
      ["is null", "null"],
      ["has a word without an ID", file({ wordProgress: [good, { ...good, id: undefined }] })],
      ["has an unknown word state", file({ wordProgress: [good, { ...good, id: "help|v", state: "mastered" }] })],
      ["has a broken spoken day", file({ wordProgress: [good, { ...good, id: "help|v", spokenDays: ["yesterday"] }] })],
      ["has a spoken day that does not exist", file({ wordProgress: [{ ...good, spokenDays: ["2026-02-31"] }] })],
      ["has a broken practice time", file({ wordProgress: [{ ...good, lastPracticedAt: 5 }] })],
      ["has a practice time in another format", file({ wordProgress: [{ ...good, lastPracticedAt: "9" }] })],
      ["has half a lesson step", file({ unitProgress: [{ ...unit, currentStep: 2.5 }] })],
      ["has a broken version", file({ schemaVersion: "three" })],
      ["has broken lesson steps", file({ unitProgress: [{ ...unit, completedSteps: "1,2" }] })],
      ["has a link without a URL", file({ customResources: [{ unitId: LESSON, items: [{ title: "x" }] }] })],
      ["has broken finished tasks", file({ doneResources: [{ unitId: LESSON, urls: [1] }] })],
      ["has broken unticked words", file({ games: { untickedWords: "fix|v" } })],
      ["has broken game settings", file({ games: { untickedWords: [], settings: { newWords: "yes" } } })],
      ["has a broken music switch", file({ games: { untickedWords: [], settings: { newWords: true, music: "off" } } })],
      ["has more stars than a Stage can give", file({ games: { untickedWords: [], balloonStars: [4] } })],
      ["has stars for a Stage never won", file({ games: { untickedWords: [], balloonStars: [3, 0, 2] } })],
      ["has too many Stages", file({ games: { untickedWords: [], balloonStars: Array(11).fill(1) } })],
      ["has more Sentence Battle stars than a Stage can give", file({ games: { untickedWords: [], battleStars: [4] } })],
      ["has Sentence Battle stars for a Stage never won", file({ games: { untickedWords: [], battleStars: [3, 0, 2] } })],
      ["has too many Sentence Battle Stages", file({ games: { untickedWords: [], battleStars: Array(11).fill(1) } })],
      ["has broken Sentence Battle stars", file({ games: { untickedWords: [], battleStars: "3" } })],
      ["has less than no Coins", file({ games: { untickedWords: [], money: { coins: -5, diamonds: 0 } } })],
      ["has no Diamonds field", file({ games: { untickedWords: [], money: { coins: 5 } } })],
      ["has an item the Shop does not sell", file({ games: { untickedWords: [], items: ["laser"] } })],
      ["has a Hero nobody knows", file({ games: { untickedWords: [], outfit: { hero: "cat", hat: null, sunglasses: false, gun: "bubble" } } })],
      ["wears a hat it does not own", file({ games: { untickedWords: [], outfit: { hero: "pig", hat: "crown", sunglasses: false, gun: "bubble" } } })],
      ["has a broken gift day", file({ games: { untickedWords: [], lastGiftDay: "today" } })],
      ["has a broken games section", file({ games: 5 })],
      ["has broken XP", file({ stats: { xp: "lots", streak: 1, lastDay: null } })],
    ])("%s", async (_, raw) => {
      await playEverything();
      const before = await contents();

      expect(store.ProgressFileError).toBeDefined();
      await expect(store.importProgressJson(raw)).rejects.toThrow(store.ProgressFileError);
      expect(await contents()).toEqual(before);
    });
  });
});
