/** What the Shop sells, and its rules. Everything here changes looks only. Pure functions. */

import type { Animal } from "./balloon/engine";
import type { Money } from "./types";

export type Hat = "party" | "conical" | "crown";
export type Gun = "bubble" | "star" | "carrot" | "rainbow";
/** The bubble gun is not among them: everyone has it from the start. */
export type ItemId = Hat | "sunglasses" | Exclude<Gun, "bubble">;

/** The Hero and what it wears. */
export interface Outfit {
  hero: Animal;
  hat: Hat | null;
  sunglasses: boolean;
  gun: Gun;
}

export type Item = { name: string; price: Money } & (
  | { id: Hat; kind: "hat" }
  | { id: "sunglasses"; kind: "glasses" }
  | { id: Exclude<Gun, "bubble">; kind: "gun" }
);

export const NO_MONEY: Money = { coins: 0, diamonds: 0 };
const coins = (n: number): Money => ({ coins: n, diamonds: 0 });

export const ITEMS: Item[] = [
  { id: "party", kind: "hat", name: "Mũ tiệc", price: coins(20) },
  { id: "conical", kind: "hat", name: "Nón lá", price: coins(50) },
  { id: "sunglasses", kind: "glasses", name: "Kính râm", price: coins(80) },
  { id: "crown", kind: "hat", name: "Vương miện", price: { coins: 0, diamonds: 5 } },
  { id: "star", kind: "gun", name: "Súng sao", price: coins(50) },
  { id: "carrot", kind: "gun", name: "Súng cà rốt", price: coins(100) },
  { id: "rainbow", kind: "gun", name: "Súng cầu vồng", price: coins(200) },
];
export const GIFT_BOX_PRICE = coins(80);
export const DIAMOND_PRICE = coins(50);
export const DAILY_GIFTS = [10, 15, 20, 30];

export const HEROES: { id: Animal; name: string }[] = [
  { id: "pig", name: "Lợn" },
  { id: "duck", name: "Vịt" },
  { id: "chicken", name: "Gà" },
];
export const FIRST_OUTFIT: Outfit = { hero: "pig", hat: null, sunglasses: false, gun: "bubble" };

/** Everything of the learner's that the Shop can change. */
export interface Belongings {
  money: Money;
  items: ItemId[];
  outfit: Outfit;
  /** YYYY-MM-DD (GMT+7) of the last daily gift. */
  lastGiftDay: string | null;
}

export const canPay = (money: Money, price: Money) => money.coins >= price.coins && money.diamonds >= price.diamonds;
export const notOwned = (items: ItemId[]) => ITEMS.filter((i) => !items.includes(i.id));

export function isWorn(outfit: Outfit, item: Item): boolean {
  if (item.kind === "hat") return outfit.hat === item.id;
  return item.kind === "gun" ? outfit.gun === item.id : outfit.sunglasses;
}

/** Put an item on in place of the one before, or take it off. */
export function wear(outfit: Outfit, item: Item, on = true): Outfit {
  if (item.kind === "hat") return { ...outfit, hat: on ? item.id : null };
  if (item.kind === "gun") return { ...outfit, gun: on ? item.id : "bubble" };
  return { ...outfit, sunglasses: on };
}

// Each deal returns what the learner has afterwards, or null if it cannot be made. Nothing is ever half done.

const pay = ({ coins, diamonds }: Money, price: Money): Money => ({
  coins: coins - price.coins,
  diamonds: diamonds - price.diamonds,
});

/** A new item is worn at once. */
function take(has: Belongings, item: Item, price: Money): Belongings | null {
  if (!canPay(has.money, price)) return null;
  return { ...has, money: pay(has.money, price), items: [...has.items, item.id], outfit: wear(has.outfit, item) };
}

export function buyItem(has: Belongings, id: ItemId): Belongings | null {
  const item = notOwned(has.items).find((i) => i.id === id);
  return item ? take(has, item, item.price) : null;
}

export function wearItem(has: Belongings, id: ItemId, on: boolean): Belongings | null {
  const item = has.items.includes(id) && ITEMS.find((i) => i.id === id);
  return item ? { ...has, outfit: wear(has.outfit, item, on) } : null;
}

export const chooseHero = (has: Belongings, hero: Animal): Belongings => ({ ...has, outfit: { ...has.outfit, hero } });

/** One of the items not yet owned, all equally likely. */
export function openGiftBox(has: Belongings, random: () => number): Belongings | null {
  const left = notOwned(has.items);
  return left.length ? take(has, left[Math.floor(random() * left.length)], GIFT_BOX_PRICE) : null;
}

export function takeDailyGift(has: Belongings, day: string, random: () => number): Belongings | null {
  if (has.lastGiftDay === day) return null;
  const gift = DAILY_GIFTS[Math.floor(random() * DAILY_GIFTS.length)];
  return { ...has, lastGiftDay: day, money: { ...has.money, coins: has.money.coins + gift } };
}

export function buyDiamond(has: Belongings): Belongings | null {
  if (!canPay(has.money, DIAMOND_PRICE)) return null;
  const { coins, diamonds } = pay(has.money, DIAMOND_PRICE);
  return { ...has, money: { coins, diamonds: diamonds + 1 } };
}
