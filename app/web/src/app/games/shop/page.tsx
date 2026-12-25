"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Coin, Diamond } from "@/components/balloon/art";
import { Ammo, GiftBox, GunArt, HeroArt, HeroPicker, Wearable } from "@/components/balloon/HeroArt";
import { sounds } from "@/lib/balloon/sounds";
import { buyDiamond, buyItem, chooseHero, getBelongings, openGiftBox, takeDailyGift, wearItem } from "@/lib/db";
import { canPay } from "@/lib/money";
import {
  type Belongings,
  DAILY_GIFTS,
  DIAMOND_PRICE,
  GIFT_BOX_PRICE,
  ITEMS,
  type Item,
  isWorn,
  notOwned,
} from "@/lib/shop";
import { today } from "@/lib/day";
import type { Money } from "@/lib/types";

const TABS = [
  { id: "wearables", name: "Trang trí" },
  { id: "guns", name: "Súng" },
  { id: "gifts", name: "Quà" },
] as const;

/** The second tap of a double tap must not buy again, or take off what the first one bought. */
const DOUBLE_TAP_MS = 500;

const words = ({ coins, diamonds }: Money) => (diamonds ? `${diamonds} kim cương` : `${coins} xu`);

const Price = ({ price }: { price: Money }) =>
  price.diamonds ? (
    <>
      {price.diamonds} <Diamond size={18} />
    </>
  ) : (
    <>
      {price.coins} <Coin size={18} />
    </>
  );

const card = "flex flex-col items-center justify-between gap-1 rounded-2xl p-3 text-center text-sm font-bold text-slate-900";
const button = "flex min-h-11 w-full items-center justify-center gap-1 rounded-xl px-3 py-2 font-bold text-slate-900 disabled:opacity-50";

export default function ShopPage() {
  const [has, setHas] = useState<Belongings | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("wearables");
  const [note, setNote] = useState({ text: "", number: 0 });
  /** Numbered, so that the same words twice are still read out twice. */
  const tell = (text: string) => setNote((last) => ({ text, number: last.number + 1 }));
  const busy = useRef(false);

  useEffect(() => {
    const look = () => {
      getBelongings().then(setHas).catch(() => tell("Không mở được cửa hàng. Bạn hãy tải lại trang."));
    };
    look();
    // Back from another tab: Coins may have been earned there, or a new day begun.
    const back = () => document.hidden || look();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  /** Make a deal and tell the learner what came of it. */
  const act = async (deal: () => Promise<Belongings | null>, say: (after: Belongings, before: Belongings) => string, sound = sounds.bought) => {
    if (busy.current) return;
    busy.current = true;
    setTimeout(() => (busy.current = false), DOUBLE_TAP_MS);
    try {
      // Not what is on the screen: another tab may have changed it since.
      const before = await getBelongings();
      const after = await deal();
      // Refused only if something changed in another tab: show how things are now.
      setHas(after ?? before);
      tell(after ? say(after, before) : "Chưa đổi được. Bạn thử lại nhé!");
      if (after) sound();
    } catch {
      tell("Không lưu được. Xu và kim cương của bạn vẫn còn nguyên.");
    }
  };

  if (!has) return <p className="text-sm text-slate-500">{note.text || "Đang mở cửa hàng..."}</p>;

  const { money, items, outfit } = has;
  const left = notOwned(items);
  const giftTaken = has.lastGiftDay === today();

  const itemCard = (item: Item) => {
    const owned = items.includes(item.id);
    const worn = owned && isWorn(outfit, item);
    return (
      <div key={item.id} data-item={item.id} className={`${card} ${worn ? "bg-pink-100" : "bg-indigo-50"}`}>
        <span className="flex h-12 items-center">
          {item.kind === "gun" ? <Ammo gun={item.id} size={42} /> : <Wearable id={item.id} />}
        </span>
        {item.name}
        {owned ? (
          <button
            type="button"
            aria-label={`${worn ? "Bỏ ra" : "Dùng"}: ${item.name}`}
            onClick={() => act(() => wearItem(item.id, !worn), () => "")}
            className={`${button} border border-pink-300 bg-white`}
          >
            {worn ? "Bỏ ra" : "Dùng"}
          </button>
        ) : (
          <button
            type="button"
            aria-label={`Mua ${item.name}, ${words(item.price)}`}
            disabled={!canPay(money, item.price)}
            onClick={() => act(() => buyItem(item.id), () => `Đã mua ${item.name}!`)}
            className={`${button} bg-amber-200`}
          >
            <Price price={item.price} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-md space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-slate-900">Cửa hàng</h1>
        <div className="flex items-center gap-3 font-bold text-slate-900">
          <span role="img" aria-label={`${money.coins} xu`} className="flex items-center gap-1">
            <Coin /> {money.coins}
          </span>
          <span role="img" aria-label={`${money.diamonds} kim cương`} className="flex items-center gap-1">
            <Diamond /> {money.diamonds}
          </span>
        </div>
      </div>

      <div className="flex items-end justify-center gap-1 rounded-2xl bg-gradient-to-b from-sky-200 to-emerald-200 pt-9" data-testid="preview">
        <HeroArt outfit={outfit} />
        <GunArt gun={outfit.gun} />
      </div>
      <HeroPicker hero={outfit.hero} choose={(hero) => act(() => chooseHero(hero), () => "", sounds[hero])} />

      <div className="flex gap-1 rounded-2xl bg-slate-100 p-1 text-sm font-bold" role="group" aria-label="Quầy hàng">
        {TABS.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-11 flex-1 rounded-xl ${tab === id ? "bg-white text-slate-900 shadow" : "text-slate-600"}`}
          >
            {name}
          </button>
        ))}
      </div>
      {/* Just below the site's header, so that it is seen even from the last card. */}
      <p role="status" className={`sticky top-16 z-10 mx-auto min-h-7 w-fit rounded-full px-4 py-1 text-center text-sm font-bold text-pink-700 ${note.text && "bg-white shadow"}`}>
        <span key={note.number}>{note.text}</span>
      </p>

      {tab === "gifts" ? (
        <div className="grid grid-cols-2 gap-2">
          <div className={`${card} bg-indigo-50`}>
            <GiftBox />
            Hộp quà
            <span className="text-xs font-semibold text-slate-600">
              {left.length ? "Chắc chắn ra món bạn chưa có" : "Bạn đã có đủ mọi món"}
            </span>
            <button
              type="button"
              aria-label={`Mở hộp quà, ${words(GIFT_BOX_PRICE)}`}
              disabled={!left.length || !canPay(money, GIFT_BOX_PRICE)}
              onClick={() =>
                act(openGiftBox, (after, before) => `Hộp quà có: ${notOwned(before.items).find((i) => after.items.includes(i.id))?.name}!`)
              }
              className={`${button} bg-amber-200`}
            >
              {left.length ? <Price price={GIFT_BOX_PRICE} /> : "Đã đủ bộ"}
            </button>
          </div>
          <div className={`${card} bg-indigo-50`}>
            <span className="flex h-12 items-center">
              <Coin size={26} value={5} />
              <Coin size={30} value={10} />
              <Coin size={34} value={20} />
            </span>
            Quà hôm nay
            <span className="text-xs font-semibold text-slate-600">
              Mỗi ngày một lần, {DAILY_GIFTS[0]}–{DAILY_GIFTS[DAILY_GIFTS.length - 1]} xu
            </span>
            <button
              type="button"
              disabled={giftTaken}
              onClick={() => act(takeDailyGift, (after, before) => `Quà hôm nay: +${after.money.coins - before.money.coins} xu`, sounds.coins)}
              className={`${button} bg-emerald-200`}
            >
              {giftTaken ? "Đã nhận" : "Nhận quà"}
            </button>
          </div>
          <div className={`${card} col-span-2 bg-indigo-50`}>
            Đổi xu lấy kim cương
            <button
              type="button"
              aria-label={`Đổi ${words(DIAMOND_PRICE)} lấy 1 kim cương`}
              disabled={!canPay(money, DIAMOND_PRICE)}
              onClick={() => act(buyDiamond, () => "+1 kim cương", sounds.diamond)}
              className={`${button} bg-sky-200`}
            >
              <Price price={DIAMOND_PRICE} /> = 1 <Diamond size={18} />
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">{ITEMS.filter((i) => (i.kind === "gun") === (tab === "guns")).map(itemCard)}</div>
      )}

      <div className="flex justify-center gap-2 font-bold text-indigo-600">
        <Link href="/games" className="px-3 py-2">
          Về trang trò chơi
        </Link>
        <Link href="/games/balloon" className="px-3 py-2">
          Chơi Bắn bóng
        </Link>
      </div>
    </div>
  );
}
