import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const speaking = vi.hoisted(() => ({ now: false }));
vi.mock("./audio", () => ({ isSpeaking: () => speaking.now }));

import { hurryMusic, pauseMusic, playMusic, stopMusic } from "./music";

/** Notes started, as a fake audio context sees them. */
interface Played {
  kind: "osc" | "noise";
  type?: OscillatorType;
  hz: number;
  at: number;
}

let contexts: FakeContext[] = [];
/** Like an iPhone before the first tap: sound may not start. */
let locked = false;

class FakeParam {
  value = 0;
  targets: number[] = [];
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
  setTargetAtTime(v: number) {
    this.targets.push(v);
  }
}
class FakeNode {
  constructor(
    private ctx: FakeContext,
    private kind: Played["kind"] = "osc",
  ) {}
  type: OscillatorType = "sine";
  frequency = new FakeParam();
  gain = new FakeParam();
  buffer: unknown = null;
  connect(next: unknown) {
    return next;
  }
  start(at: number) {
    this.ctx.played.push({ kind: this.kind, type: this.type, hz: this.frequency.value, at });
  }
  stop() {}
}
class FakeContext {
  currentTime = 0;
  sampleRate = 8000;
  state: AudioContextState = locked ? "suspended" : "running";
  destination = {};
  played: Played[] = [];
  master?: FakeNode;
  constructor() {
    contexts.push(this);
  }
  createOscillator() {
    return new FakeNode(this);
  }
  createGain() {
    const g = new FakeNode(this);
    this.master ??= g;
    return g;
  }
  createBiquadFilter() {
    return new FakeNode(this);
  }
  createBufferSource() {
    return new FakeNode(this, "noise");
  }
  createBuffer(_: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  async resume() {
    if (!locked) this.state = "running";
  }
  async suspend() {
    this.state = "suspended";
  }
  async close() {
    this.state = "closed";
  }
}

/** Let the music play for this long. */
function listen(seconds: number) {
  const ctx = contexts.at(-1)!;
  for (let t = 0; t < seconds; t += 0.025) {
    ctx.currentTime += 0.025;
    vi.advanceTimersByTime(25);
  }
}
/** The tune's own notes: the bass and drums are all far lower. */
const leadNotes = (ctx: FakeContext) => ctx.played.filter((p) => p.kind === "osc" && p.hz > 300);

beforeEach(() => {
  vi.useFakeTimers();
  contexts = [];
  speaking.now = false;
  locked = false;
  vi.stubGlobal("AudioContext", FakeContext);
  vi.stubGlobal("document", new EventTarget());
});
afterEach(() => {
  stopMusic();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the background music", () => {
  it.each(["balloon", "worm", "zombie"] as const)("plays the %s tune in time, with real notes, and loops", (tune) => {
    playMusic(tune);
    listen(40);
    const ctx = contexts[0];
    expect(ctx.played.length).toBeGreaterThan(100);
    expect(ctx.played.every((p) => Number.isFinite(p.at) && (p.kind === "noise" || p.hz >= 0))).toBe(true);
    // Never scheduled far ahead of time, nor in the past.
    const times = ctx.played.map((p) => p.at);
    expect(Math.max(...times)).toBeLessThan(40.3);
    expect(Math.min(...times)).toBeGreaterThan(0);
    expect(leadNotes(ctx).length).toBeGreaterThan(50);
  });

  it("goes on with the same tune rather than starting again, and changes to another", () => {
    playMusic("worm");
    playMusic("worm");
    expect(contexts).toHaveLength(1);
    playMusic("zombie");
    expect(contexts).toHaveLength(2);
    expect(contexts[0].state).toBe("closed");
  });

  it("holds while paused, and goes on from where it was", async () => {
    playMusic("balloon");
    listen(1);
    pauseMusic();
    await Promise.resolve();
    expect(contexts[0].state).toBe("suspended");
    playMusic("balloon");
    await Promise.resolve();
    expect(contexts).toHaveLength(1);
    expect(contexts[0].state).toBe("running");
  });

  it("starts at the next tap where the browser would not let it start, unless paused meanwhile", async () => {
    locked = true;
    playMusic("balloon");
    await Promise.resolve();
    expect(contexts[0].state).toBe("suspended");
    locked = false;
    document.dispatchEvent(new Event("pointerdown"));
    await Promise.resolve();
    expect(contexts[0].state).toBe("running");

    stopMusic();
    locked = true;
    playMusic("worm");
    pauseMusic();
    locked = false;
    document.dispatchEvent(new Event("pointerdown"));
    await Promise.resolve();
    expect(contexts[1].state).toBe("suspended");
  });

  it("goes quiet while English is read aloud", () => {
    playMusic("balloon");
    listen(0.1);
    const gain = contexts[0].master!.gain;
    const loud = gain.targets.at(-1)!;
    speaking.now = true;
    listen(0.1);
    expect(gain.targets.at(-1)!).toBeLessThan(loud / 2);
  });

  it("hurries in the Monster's last seconds", () => {
    playMusic("worm");
    listen(10);
    const calm = contexts[0].played.length;
    stopMusic();
    playMusic("worm");
    hurryMusic(true);
    listen(10);
    expect(contexts[1].played.length).toBeGreaterThan(calm * 1.2);
  });
});
