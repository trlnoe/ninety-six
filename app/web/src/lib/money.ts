import type { Money } from "./types";

export const NO_MONEY: Money = { coins: 0, diamonds: 0 };

export const canPay = (money: Money, price: Money) => money.coins >= price.coins && money.diamonds >= price.diamonds;
