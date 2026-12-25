/**
 * The rules of a Balloon Game Stage. Pure: no React, storage, sound or clock.
 * Drive it with events; each returns the new Stage and what happened, for the screen to show and save.
 */

import { shuffle } from "../games";
import { NO_MONEY } from "../shop";
import type { MapWord, Money } from "../types";

/** A word as the game sees it. */
export interface GameWord extends MapWord {
  /** Stages ask Met Words and a few New ones. A Met Word the learner unticked is kept out altogether. */
  standing: "met" | "new" | "unticked";
  /** Its lesson is finished being written. */
  authored: boolean;
  /** Missed in an earlier Stage and not right first time since: chosen before other words. */
  missedBefore: boolean;
}

export interface Sky {
  width: number;
  height: number;
}

/** Anything in the sky that can be shot. */
export interface Shootable {
  id: number;
  /** Centre, in pixels from the top left of the sky. */
  x: number;
  y: number;
  size: number;
}

/** Something drifting up in a lane. */
interface Floating extends Shootable {
  /** The path it sways around, and how far along the sway it is. */
  lane: number;
  sway: number;
}

export interface Bubble extends Floating {
  word: GameWord;
}

/** A bubble with a Diamond or a life in it. */
export interface Treat extends Floating {
  holds: "diamond" | "heart";
}

export type Animal = "pig" | "duck" | "chicken";

export interface Critter extends Shootable {
  animal: Animal;
  /** Flying right (1) or left (-1). */
  way: 1 | -1;
  /** The height it bobs around, and for how long it has flown. */
  height: number;
  age: number;
}

/** Bronze, silver and gold. */
export type CoinValue = 5 | 10 | 20;

/** Help that can be bought during a Stage. */
export type Help = "slow" | "hint" | "revive";

export type Phase = "intro" | "play" | "paused" | "lost" | "won";

export type StageEvent =
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "tick"; seconds: number }
  | { type: "shoot"; id: number }
  | { type: Help }
  /** The learner's money changed elsewhere, such as in the Shop in another tab. */
  | { type: "recount"; money: Money }
  | { type: "resize"; sky: Sky };

export type Happening =
  /** The learner has seen the cards of these New Words. */
  | { type: "introduced"; words: GameWord[] }
  /**
   * `firstTry`: a word not missed in this Stage. `helped`: the right bubble was glowing after a miss.
   * XP is paid once per word.
   */
  | { type: "right"; bubble: Bubble; firstTry: boolean; helped: boolean; xp: number; coins: number }
  /** By shooting `bubble`, or, without one, by letting the right bubble escape. Costs a life unless `free`. */
  | { type: "missed"; word: GameWord; bubble: Bubble | undefined; free: boolean }
  | { type: "critter"; critter: Critter; coins: CoinValue }
  | { type: "treat"; treat: Treat }
  /** A Diamond bubble is on its way. */
  | { type: "diamondDue" }
  | { type: "bought"; help: Help }
  /** Follows everything earned or paid: what to add to the learner's money. */
  | { type: "money"; change: Money }
  | { type: "lost" }
  /** Stars are the lives left. */
  | { type: "won"; stars: number };

export interface Stage {
  /** 1 to 10. */
  number: number;
  phase: Phase;
  sky: Sky;
  prompt: GameWord;
  /** `replay`: a missed word, asked once more at the end. */
  promptKind: "met" | "new" | "replay";
  bubbles: Bubble[];
  treats: Treat[];
  critters: Critter[];
  lives: number;
  /** Prompts answered, out of how many the Stage asks. Each word missed adds one. */
  done: number;
  total: number;
  xp: number;
  /** All the learner has, and how much of it this Stage gave. */
  money: Money;
  earned: Money;
  combo: number;
  bestCombo: number;
  /** Each word missed, once. */
  missed: GameWord[];
  /** The current word was missed: show the learner which bubble is right. */
  missedPrompt: boolean;
  /** The New Words of this Stage, and which of its prompts ask for one. */
  newWords: GameWord[];
  newAt: ReadonlySet<number>;
  /** The Met Words asked in this Stage, and how often each word has been asked so far. */
  toAsk: GameWord[];
  timesAsked: ReadonlyMap<string, number>;
  /** Every word a bubble may carry. No two share a spelling or a meaning, so one bubble at most is right. */
  pool: GameWord[];
  /** Missed words still to be asked again. */
  replays: GameWord[];
  /** Seconds left of slow motion and of a hint. */
  slowFor: number;
  hintFor: number;
  diamondsDue: number;
  /** Seconds until the next Critter, and whose turn it is. */
  critterIn: number;
  turns: Animal[];
  promptAge: number;
  spawnIn: number;
  nextId: number;
  random: () => number;
}

export const MAX_LIVES = 3;
/** One for each life left. */
export const MAX_STARS = MAX_LIVES;
const STAGE_WORDS = 20;
export const NEW_WORDS = 4;
/** New Words come early, to leave time to meet them again. */
const NEW_WORDS_WITHIN = 10;
const XP_MET_WORD = 2;
const XP_NEW_WORD = 5;
const COINS_PER_WORD = 1;
/** This many right in a row release a Diamond. */
const COMBO_FOR_DIAMOND = 4;
const HEART_CHANCE = 0.05;
export const PRICES: Record<Help, Money> = {
  slow: { coins: 10, diamonds: 0 },
  hint: { coins: 15, diamonds: 0 },
  revive: { coins: 0, diamonds: 2 },
};
const SLOW_SECONDS = 6;
const SLOW_SPEED = 0.4;
const HINT_SECONDS = 4;
const TREAT_SIZE = 72;
export const CRITTER_SIZE = 84;
const CRITTER_EVERY = { least: 5, most: 8 };
/** The rest of the Critters drop gold. */
const BRONZE_SHARE = 0.6;
const SILVER_SHARE = 0.3;
/** How busy and how fast each Stage is: bubbles on screen, and seconds to cross it. */
const TUNING = [
  { bubbles: 5, crossing: 12 },
  { bubbles: 6, crossing: 11.5 },
  { bubbles: 6, crossing: 10.5 },
  { bubbles: 7, crossing: 10 },
  { bubbles: 7, crossing: 9.5 },
  { bubbles: 8, crossing: 9 },
  { bubbles: 8, crossing: 8.5 },
  { bubbles: 9, crossing: 8 },
  { bubbles: 9, crossing: 7.5 },
  { bubbles: 10, crossing: 7 },
];
export const STAGES = TUNING.length;
/** How many Stages the learner may start, given the best stars of each one won. Winning opens the next. */
export const openStages = (stars: number[]): number => Math.min(STAGES, stars.length + 1);
const tuning = (s: Stage) => TUNING[s.number - 1];
/** From here on, wrong bubbles are mostly the same part of speech as the right one. */
const CLOSE_FROM = 4;
const CLOSE_SHARE = 0.75;
/** From here on, the learner hears the words of the second half instead of reading their meaning. */
export const LISTENING_FROM = 7;
const LISTENING_AFTER = 10;
/** In letters: a longer meaning would be cut off on a bubble. */
const LONGEST_MEANING = 40;
/** An escape is a miss only once the prompt was up for this share of the crossing. */
const FAIR_SHARE = 0.55;
/** This many more words than bubbles, so that the sky does not keep repeating what was just seen. */
const SPARE_WORDS = 7;
const LANE_WIDTH = 104;
const SWAY = 5;
/** Vertical room each bubble keeps in its lane. */
const GAP = 108;

const senses = (w: MapWord): string[] =>
  w.gloss_vi
    .replace(/\([^()]*\)/g, "")
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter(Boolean);

/** The meaning shown to the learner: the first one, without notes in brackets. */
export const shownMeaning = (w: MapWord): string => senses(w)[0] ?? "";

/** The prompt is a sound, and bubbles carry meanings. Second chances stay as the Stage ended: labels change only once. */
export const isListening = (s: Stage): boolean => s.number >= LISTENING_FROM && s.done >= LISTENING_AFTER;

/** What is written on a bubble. */
export const bubbleText = (s: Stage, b: Bubble): string => (isListening(s) ? shownMeaning(b.word) : b.word.lemma);

export const inSky = (s: Stage): Shootable[] => [...s.bubbles, ...s.treats, ...s.critters];

/** The right bubble shows itself: after a miss, or thanks to a hint. */
export const isGlowing = (s: Stage): boolean => s.missedPrompt || s.hintFor > 0;

/** Enough money, and not already in effect. */
export function canBuy(s: Stage, help: Help): boolean {
  const price = PRICES[help];
  if (s.money.coins < price.coins || s.money.diamonds < price.diamonds) return false;
  if (help === "revive") return s.phase === "lost";
  return s.phase === "play" && (help === "slow" ? s.slowFor <= 0 : !isGlowing(s));
}

const sound = (w: MapWord): string => w.ipa.replace(/[ˈˌ/]/g, "");

const pick = <T>(items: T[], random: () => number): T => items[Math.floor(random() * items.length)];

/** A Stage needs this many words to ask (see `askableWords`). */
export const MIN_MET_WORDS = 10;

/** Met Words a Stage may ask: never offensive ones. */
export const askableWords = (words: GameWord[]) => words.filter((w) => w.standing === "met" && !w.flags.includes("offensive"));

export interface StageSetup {
  /** 1 to 10. */
  number: number;
  words: GameWord[];
  /** Lessons to take New Words from, best first. Empty for a Stage without them. */
  newFrom: string[];
  /** What the learner has before the Stage. */
  money: Money;
  sky: Sky;
  random: () => number;
}

export function createStage({ number, words, newFrom, money, sky, random }: StageSetup): Stage {
  const pool: GameWord[] = [];
  const spellings = new Set<string>();
  const shown = new Set<string>();
  const known = new Set<string>();
  const heard = new Set<string>();
  const add = (w: GameWord): boolean => {
    const spelling = w.lemma.toLowerCase();
    const all = senses(w).map((s) => s.toLowerCase());
    if (!all.length || spellings.has(spelling) || known.has(all[0]) || all.some((s) => shown.has(s))) return false;
    if (number >= LISTENING_FROM && all[0].length > LONGEST_MEANING) return false;
    // "See" and "sea" would both be right for the ear.
    if (number >= LISTENING_FROM && sound(w) && heard.has(sound(w))) return false;
    heard.add(sound(w));
    spellings.add(spelling);
    shown.add(all[0]);
    all.forEach((s) => known.add(s));
    pool.push(w);
    return true;
  };
  const met = shuffle(askableWords(words), random);
  // Words missed last time come first, so that no New Word with a like meaning keeps them out.
  const missed = met.filter((w) => w.missedBefore).slice(0, STAGE_WORDS - NEW_WORDS);
  missed.forEach(add);
  const newWords: GameWord[] = [];
  const strangers = words.filter((w) => w.standing === "new" && w.authored && !w.flags.length);
  for (const unit of newFrom) {
    for (const w of shuffle(strangers.filter((x) => x.unit === unit), random)) {
      if (newWords.length < NEW_WORDS && add(w)) newWords.push(w);
    }
  }
  met.filter((w) => !missed.includes(w)).forEach(add);
  const toAsk = pool.filter((w) => w.standing === "met").slice(0, STAGE_WORDS - newWords.length);
  for (const w of shuffle(strangers, random)) {
    if (pool.length >= TUNING[number - 1].bubbles + SPARE_WORDS) break;
    add(w);
  }

  const early = Array.from({ length: NEW_WORDS_WITHIN }, (_, i) => i);
  const newAt = new Set(shuffle(early, random).slice(0, newWords.length));
  const prompt = pick(newAt.has(0) ? newWords : toAsk, random);
  return {
    number,
    phase: "intro",
    sky,
    prompt,
    promptKind: kindOf(0, newAt),
    bubbles: [],
    treats: [],
    critters: [],
    lives: MAX_LIVES,
    done: 0,
    total: STAGE_WORDS,
    xp: 0,
    money,
    earned: NO_MONEY,
    combo: 0,
    bestCombo: 0,
    missed: [],
    missedPrompt: false,
    newWords,
    newAt,
    toAsk,
    timesAsked: new Map([[prompt.id, 1]]),
    pool,
    replays: [],
    slowFor: 0,
    hintFor: 0,
    diamondsDue: 0,
    critterIn: untilCritter(random),
    turns: shuffle<Animal>(["pig", "duck", "chicken"], random),
    promptAge: 0,
    spawnIn: 0,
    nextId: 1,
    random,
  };
}

export function step(stage: Stage, event: StageEvent): { stage: Stage; happened: Happening[] } {
  // Work on a copy, so the caller's Stage never changes under it.
  const s: Stage = { ...stage };
  const happened: Happening[] = [];
  switch (event.type) {
    case "start":
      if (s.phase === "intro") start(s, happened);
      break;
    case "pause":
      if (s.phase === "play") s.phase = "paused";
      break;
    case "resume":
      if (s.phase === "paused") s.phase = "play";
      break;
    case "resize":
      resize(s, event.sky);
      break;
    case "tick":
      if (s.phase === "play") tick(s, event.seconds, happened);
      break;
    case "shoot":
      if (s.phase === "play") shoot(s, event.id, happened);
      break;
    case "recount":
      s.money = event.money;
      break;
    case "slow":
    case "hint":
    case "revive":
      if (canBuy(s, event.type)) buy(s, event.type, happened);
      break;
  }
  return { stage: s, happened };
}

function pay(s: Stage, change: Money, happened: Happening[]) {
  s.money = { coins: s.money.coins + change.coins, diamonds: s.money.diamonds + change.diamonds };
  s.earned = {
    coins: s.earned.coins + Math.max(0, change.coins),
    diamonds: s.earned.diamonds + Math.max(0, change.diamonds),
  };
  happened.push({ type: "money", change });
}

function buy(s: Stage, help: Help, happened: Happening[]) {
  happened.push({ type: "bought", help });
  pay(s, { coins: 0 - PRICES[help].coins, diamonds: 0 - PRICES[help].diamonds }, happened);
  if (help === "slow") s.slowFor = SLOW_SECONDS;
  else if (help === "hint") s.hintFor = HINT_SECONDS;
  else {
    s.lives = 1;
    s.phase = "play";
    // Time to find the word again: the right bubble may be about to escape.
    s.promptAge = 0;
  }
}

/** What kind of word prompt number `n` asks for. */
const kindOf = (n: number, newAt: ReadonlySet<number>): Stage["promptKind"] =>
  n >= STAGE_WORDS ? "replay" : newAt.has(n) ? "new" : "met";

function start(s: Stage, happened: Happening[]) {
  s.phase = "play";
  if (s.newWords.length) happened.push({ type: "introduced", words: s.newWords });
  const { bubbles, crossing } = tuning(s);
  const first = Math.ceil(bubbles / 2);
  for (let i = 0; i < first; i++) spawn(s, s.sky.height * (1 - (0.65 * i) / first));
  s.spawnIn = crossing / bubbles;
}

const lanes = (sky: Sky) => Math.max(2, Math.min(7, Math.floor(sky.width / LANE_WIDTH)));
const swayed = (lane: number, sway: number) => lane + Math.sin(sway * 1.3) * SWAY;
const rightBubble = (s: Stage) => s.bubbles.find((b) => b.word.id === s.prompt.id);

/** Send up one more bubble, with a word or a treat, if some lane has room at that height. */
function spawn(s: Stage, y = s.sky.height + 50): boolean {
  const count = lanes(s.sky);
  const room: number[] = [];
  for (let i = 0; i < count; i++) {
    const lane = (i + 0.5) * (s.sky.width / count);
    if (![...s.bubbles, ...s.treats].some((b) => Math.abs(b.lane - lane) < LANE_WIDTH / 2 && Math.abs(b.y - y) < GAP)) room.push(lane);
  }
  if (!room.length) return false;

  const lane = pick(room, s.random);
  const sway = s.random() * 6;
  const at = { id: s.nextId, x: swayed(lane, sway), y, lane, sway };
  const holds = treatDue(s);
  if (holds) {
    s.treats = [...s.treats, { ...at, holds, size: TREAT_SIZE }];
    if (holds === "diamond") s.diamondsDue--;
  } else {
    const word = rightBubble(s) ? wrongWord(s) : s.prompt;
    if (!word) return false;
    s.bubbles = [...s.bubbles, { ...at, word, size: word.lemma.length > 7 ? 92 : 84 }];
  }
  s.nextId++;
  return true;
}

/** Treats wait until the right bubble is up. */
function treatDue(s: Stage): Treat["holds"] | null {
  if (!rightBubble(s)) return null;
  if (s.diamondsDue > 0) return "diamond";
  const heartUp = s.treats.some((t) => t.holds === "heart");
  return s.lives < MAX_LIVES && !heartUp && s.random() < HEART_CHANCE ? "heart" : null;
}

const untilCritter = (random: () => number) => CRITTER_EVERY.least + random() * (CRITTER_EVERY.most - CRITTER_EVERY.least);

/** The Critters take turns, from either side, over the top of the sky. */
function launchCritter(s: Stage) {
  const [animal, ...others] = s.turns;
  s.turns = [...others, animal];
  const way = s.random() < 0.5 ? 1 : -1;
  const height = Math.min(100 + s.random() * s.sky.height * 0.22, s.sky.height * 0.7);
  const x = way === 1 ? -CRITTER_SIZE / 2 : s.sky.width + CRITTER_SIZE / 2;
  s.critters = [...s.critters, { id: s.nextId, animal, way, size: CRITTER_SIZE, x, y: height, height, age: 0 }];
  s.nextId++;
  s.critterIn = untilCritter(s.random);
}

/** Pixels a second. */
export const critterSpeed = (sky: Sky) => Math.max(75, sky.width / 7);

function wrongWord(s: Stage): GameWord | undefined {
  const up = new Set(s.bubbles.map((b) => b.word.id));
  const free = (w: GameWord) => !up.has(w.id);
  // Often a word still to come, so that the next prompt can be one already in the air.
  const soon = upcoming(s, s.done + 1).filter(free);
  let from = soon.length && s.random() < 0.4 ? soon : s.pool.filter(free);
  if (s.number >= CLOSE_FROM && s.random() < CLOSE_SHARE) {
    const close = from.filter((w) => w.pos === s.prompt.pos);
    if (close.length) from = close;
  }
  return from.length ? pick(from, s.random) : undefined;
}

/** Words that prompt number `n` may ask, never the current one again if there is a choice. */
function upcoming(s: Stage, n: number): GameWord[] {
  if (n >= STAGE_WORDS) {
    const rest = s.replays.filter((w) => w.id !== s.prompt.id);
    return rest.length ? rest : s.replays;
  }
  if (s.newAt.has(n)) return s.newWords.filter((w) => !s.timesAsked.has(w.id));
  // Met Words come round again only when there are too few of them.
  const others = s.toAsk.filter((w) => w.id !== s.prompt.id);
  const times = (w: GameWord) => s.timesAsked.get(w.id) ?? 0;
  // Only when every other word clashed with this one.
  if (!others.length) return s.toAsk;
  const least = Math.min(...others.map(times));
  return others.filter((w) => times(w) === least);
}

function tick(s: Stage, real: number, happened: Happening[]) {
  const seconds = s.slowFor > 0 ? real * SLOW_SPEED : real;
  s.slowFor = Math.max(0, s.slowFor - real);
  // A hint waits for the right bubble, so that none of it is lost.
  if (rightBubble(s)) s.hintFor = Math.max(0, s.hintFor - real);
  const { bubbles, crossing } = tuning(s);
  const wasUp = !!rightBubble(s);
  const rise = ((s.sky.height + 100) / crossing) * seconds;
  s.promptAge += seconds;
  // Bubbles come faster while the sky is short of them, so a quick learner still has some to choose from.
  s.spawnIn -= seconds * (bubbles / Math.max(1, s.bubbles.length));
  const drift = <T extends Floating>(floating: T[]) =>
    floating
      .map((b) => ({ ...b, y: b.y - rise, sway: b.sway + seconds, x: swayed(b.lane, b.sway + seconds) }))
      .filter((b) => b.y > -b.size / 2);
  s.bubbles = drift(s.bubbles);
  s.treats = drift(s.treats);
  s.critters = s.critters
    .map((c) => {
      const age = c.age + seconds;
      return { ...c, age, x: c.x + c.way * critterSpeed(s.sky) * seconds, y: c.height + Math.sin(age * 3) * 9 };
    })
    .filter((c) => c.x > -c.size && c.x < s.sky.width + c.size);
  s.critterIn -= seconds;
  if (s.critterIn <= 0) launchCritter(s);
  if (wasUp && !rightBubble(s) && s.promptAge > crossing * FAIR_SHARE) miss(s, undefined, happened);
  if (s.phase !== "play") return;
  if (!rightBubble(s)) s.spawnIn = Math.min(s.spawnIn, 0.35);
  if (s.spawnIn <= 0 && spawn(s)) s.spawnIn = crossing / bubbles;
}

function shoot(s: Stage, id: number, happened: Happening[]) {
  const critter = s.critters.find((c) => c.id === id);
  const treat = s.treats.find((t) => t.id === id);
  const bubble = s.bubbles.find((b) => b.id === id);
  if (critter) hitCritter(s, critter, happened);
  else if (treat) takeTreat(s, treat, happened);
  else if (bubble) answer(s, bubble, happened);
}

function hitCritter(s: Stage, critter: Critter, happened: Happening[]) {
  s.critters = s.critters.filter((c) => c !== critter);
  const luck = s.random();
  const coins: CoinValue = luck < BRONZE_SHARE ? 5 : luck < BRONZE_SHARE + SILVER_SHARE ? 10 : 20;
  happened.push({ type: "critter", critter, coins });
  pay(s, { coins, diamonds: 0 }, happened);
}

function takeTreat(s: Stage, treat: Treat, happened: Happening[]) {
  s.treats = s.treats.filter((t) => t !== treat);
  happened.push({ type: "treat", treat });
  if (treat.holds === "diamond") pay(s, { coins: 0, diamonds: 1 }, happened);
  else s.lives = Math.min(MAX_LIVES, s.lives + 1);
}

function answer(s: Stage, bubble: Bubble, happened: Happening[]) {
  s.bubbles = s.bubbles.filter((b) => b.id !== bubble.id);
  if (bubble.word.id !== s.prompt.id) return miss(s, bubble, happened);

  const firstTry = !s.missed.includes(s.prompt);
  const pays = firstTry && s.timesAsked.get(s.prompt.id) === 1;
  const xp = !pays ? 0 : s.promptKind === "new" ? XP_NEW_WORD : XP_MET_WORD;
  const coins = pays ? COINS_PER_WORD : 0;
  s.xp += xp;
  s.done++;
  if (firstTry) {
    s.combo++;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
  }
  happened.push({ type: "right", bubble, firstTry, helped: s.missedPrompt, xp, coins });
  if (coins) pay(s, { coins, diamonds: 0 }, happened);
  if (firstTry && s.combo % COMBO_FOR_DIAMOND === 0 && s.done < s.total) {
    s.diamondsDue++;
    happened.push({ type: "diamondDue" });
  }
  if (s.done === s.total) {
    s.phase = "won";
    happened.push({ type: "won", stars: s.lives });
  } else {
    ask(s);
  }
}

function miss(s: Stage, bubble: Bubble | undefined, happened: Happening[]) {
  const free = s.promptKind === "replay" || (s.promptKind === "new" && !s.missedPrompt);
  if (!free) s.lives--;
  s.combo = 0;
  s.missedPrompt = true;
  if (!s.missed.includes(s.prompt)) {
    s.missed = [...s.missed, s.prompt];
    s.replays = [...s.replays, s.prompt];
    s.total++;
  }
  happened.push({ type: "missed", word: s.prompt, bubble, free });
  if (s.lives === 0) {
    s.phase = "lost";
    happened.push({ type: "lost" });
  }
}

/** Move on to the next word: if possible, one already floating low enough to be caught. */
function ask(s: Stage) {
  const next = upcoming(s, s.done);
  const up = new Map(s.bubbles.map((b) => [b.word.id, b.y]));
  const low = next.filter((w) => (up.get(w.id) ?? 0) > s.sky.height * 0.45);
  const away = next.filter((w) => !up.has(w.id));
  s.prompt = pick(low.length ? low : away.length ? away : next, s.random);
  s.timesAsked = new Map(s.timesAsked).set(s.prompt.id, (s.timesAsked.get(s.prompt.id) ?? 0) + 1);
  s.promptKind = kindOf(s.done, s.newAt);
  if (s.promptKind === "replay") s.replays = s.replays.filter((w) => w !== s.prompt);
  s.promptAge = 0;
  s.missedPrompt = false;
  s.hintFor = 0;
}

/** Fit everything to a new sky. Bubbles with no room left are let go; the right one is kept first, then treats. */
function resize(s: Stage, sky: Sky) {
  const before = s.sky;
  s.sky = sky;
  const count = lanes(sky);
  const width = sky.width / count;
  const kept: Floating[] = [];
  const fit = <T extends Floating>(b: T): T[] => {
    const i = Math.min(count - 1, Math.floor((b.lane / before.width) * count));
    const lane = (i + 0.5) * width;
    const y = (b.y / before.height) * sky.height;
    if (kept.some((k) => k.lane === lane && Math.abs(k.y - y) < GAP)) return [];
    const moved = { ...b, lane, y, x: swayed(lane, b.sway) };
    kept.push(moved);
    return [moved];
  };
  const right = rightBubble(s);
  const first = right ? fit(right) : [];
  s.treats = s.treats.flatMap(fit);
  s.bubbles = [...first, ...s.bubbles.filter((b) => b !== right).flatMap(fit)];
  const [wide, high] = [sky.width / before.width, sky.height / before.height];
  s.critters = s.critters.map((c) => ({ ...c, x: c.x * wide, y: c.y * high, height: c.height * high }));
}
