"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ListChecks, Lock } from "lucide-react";
import { Coin, Diamond, Star } from "@/components/balloon/art";
import { HeroArt } from "@/components/balloon/HeroArt";
import { Worm } from "@/components/battle/art";
import { MAX_STARS, STAGES as BALLOON_STAGES } from "@/lib/balloon/engine";
import { STAGES as BATTLE_STAGES } from "@/lib/battle/engine";
import { getBalloonStars, getBattleStars, getBelongings, getGameWordIds } from "@/lib/db";
import type { Belongings } from "@/lib/shop";

const Bubbles = () => (
  <svg viewBox="0 0 200 100" className="h-full" aria-hidden>
    {[[52, 62, 24], [104, 38, 28], [152, 66, 20], [24, 26, 11], [172, 24, 13]].map(([x, y, r]) => (
      <g key={x}>
        <circle cx={x} cy={y} r={r} fill="#ffffff55" stroke="#fff" strokeWidth="2" />
        <ellipse cx={x - r * 0.4} cy={y - r * 0.45} rx={r * 0.26} ry={r * 0.16} fill="#fff" />
      </g>
    ))}
  </svg>
);

/** Every Stage of a Game: open ones can be played, with the best stars so far. Winning one opens the next. */
function StageList({ href, stages, stars }: { href: string; stages: number; stars: number[] }) {
  const open = Math.min(stages, stars.length + 1);
  return (
    <ol className="mt-4 grid grid-cols-5 gap-2">
      {Array.from({ length: stages }, (_, i) => (
        <li key={i}>
          {i < open ? (
            <Link
              href={`${href}?stage=${i + 1}`}
              aria-label={`Màn ${i + 1}, ${stars[i] ? `${stars[i]} trên ${MAX_STARS} sao` : "chưa qua"}`}
              className="flex h-14 flex-col items-center justify-center rounded-xl bg-indigo-50 font-bold text-indigo-700 hover:bg-indigo-100"
            >
              {i + 1}
              <span className="flex">
                {Array.from({ length: MAX_STARS }, (_, s) => (
                  <Star key={s} size={14} fill={s < (stars[i] ?? 0) ? "#fbbf24" : "#cbd5e1"} />
                ))}
              </span>
            </Link>
          ) : (
            <span
              role="img"
              aria-label={`Màn ${i + 1}, chưa mở`}
              className="flex h-14 flex-col items-center justify-center rounded-xl bg-slate-100 font-bold text-slate-400"
            >
              {i + 1}
              <Lock className="h-3.5 w-3.5" />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

const GAMES = [
  {
    href: "/games/balloon",
    title: "Bắn bóng",
    text: "Nhìn nghĩa tiếng Việt, bắn trúng quả bóng mang từ tiếng Anh đúng.",
    look: "from-sky-300 via-indigo-300 to-pink-300",
    Art: Bubbles,
    stages: BALLOON_STAGES,
  },
  {
    href: "/games/battle",
    title: "Đấu câu",
    text: "Dịch câu tiếng Việt sang tiếng Anh để đánh bại quái vật.",
    look: "from-lime-300 via-emerald-300 to-teal-400",
    Art: () => <Worm />,
    stages: BATTLE_STAGES,
  },
];

export default function GamesPage() {
  const [count, setCount] = useState<number | null>(null);
  const [has, setHas] = useState<Belongings | null>(null);
  const [stars, setStars] = useState<Record<string, number[]> | null>(null);

  useEffect(() => {
    getGameWordIds().then((t) => setCount(t.size)).catch(() => {});
    getBelongings().then(setHas).catch(() => {});
    Promise.all([getBalloonStars(), getBattleStars()])
      .then(([balloon, battle]) => setStars({ "/games/balloon": balloon, "/games/battle": battle }))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Trò chơi</h1>
        <p className="text-sm text-slate-600">Vừa chơi vừa ôn những từ bạn đã gặp.</p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2">
        {GAMES.map((g) => (
          <div key={g.title} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className={`flex h-32 items-center justify-center bg-gradient-to-br ${g.look}`}>
              <g.Art />
            </div>
            <div className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">{g.title}</h2>
                <Link href={g.href} className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
                  Chơi ngay
                </Link>
              </div>
              <p className="mt-1 text-sm text-slate-600">{g.text}</p>
              {stars && <StageList href={g.href} stages={g.stages} stars={stars[g.href]} />}
            </div>
          </div>
        ))}
      </section>

      <Link
        href="/games/shop"
        className="flex items-center gap-4 rounded-2xl border border-pink-200 bg-pink-50/70 p-5 hover:border-pink-400"
      >
        {has && (
          <span className="shrink-0" style={{ zoom: 0.7 }}>
            <HeroArt outfit={has.outfit} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-slate-900">Cửa hàng</h2>
          <p className="text-sm text-slate-600">Chọn nhân vật, sắm mũ, kính và súng. Mỗi ngày có một phần quà.</p>
          {has && (
            <p className="mt-1 flex items-center gap-1 text-sm font-bold text-slate-900">
              <Coin size={18} /> {has.money.coins} <span className="sr-only">xu</span>
              <Diamond size={18} /> {has.money.diamonds} <span className="sr-only">kim cương</span>
            </p>
          )}
        </div>
        <ArrowRight className="h-5 w-5 shrink-0 text-pink-600" />
      </Link>

      <Link
        href="/games/words"
        className="flex items-center gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 hover:border-indigo-400"
      >
        <ListChecks className="h-8 w-8 shrink-0 text-indigo-600" />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-slate-900">Đánh dấu từ đã gặp</h2>
          <p className="text-sm text-slate-600">
            {count !== null && <>Bạn đã đánh dấu {count} từ. </>}
            Mới đổi máy? Chạm một lần để đánh dấu cả bài.
          </p>
        </div>
        <ArrowRight className="h-5 w-5 shrink-0 text-indigo-600" />
      </Link>
    </div>
  );
}
