import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Store = typeof import("./db");
let store: Store;

/** Each test starts as a learner opening the site for the first time. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.resetModules();
  store = await import("./db");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const onDay = (day: string) => vi.setSystemTime(new Date(`${day}T12:00:00Z`));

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
    await store.markWordState("fix|v", "recalled", true);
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

describe("speaking a self-made sentence", () => {
  it("makes a word used only on the second different day", async () => {
    onDay("2026-12-01");
    await store.markWordState("fix|v", "recalled", true);
    await store.markWordState("fix|v", "recalled", true);
    expect((await store.getAllWordProgress())["fix|v"].state).toBe("recalled");

    onDay("2026-12-02");
    await store.markWordState("fix|v", "recalled", true);
    expect((await store.getAllWordProgress())["fix|v"].state).toBe("used");
  });
});
