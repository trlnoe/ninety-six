"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ListChecks } from "lucide-react";
import { getGameWordIds } from "@/lib/db";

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

const Worm = () => (
  <svg viewBox="0 0 200 100" className="h-full" aria-hidden>
    {[[48, 74], [68, 66], [89, 72], [110, 64]].map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r="16" fill="#a3e635" stroke="#4d7c0f" strokeWidth="2.5" />
    ))}
    <path d="M128 26l-6-14M146 25l7-13" stroke="#4d7c0f" strokeWidth="3" strokeLinecap="round" />
    <circle cx="137" cy="48" r="25" fill="#bef264" stroke="#4d7c0f" strokeWidth="2.5" />
    <circle cx="129" cy="43" r="7" fill="#fff" />
    <circle cx="147" cy="43" r="7" fill="#fff" />
    <circle cx="131" cy="44" r="3" fill="#1e293b" />
    <circle cx="149" cy="44" r="3" fill="#1e293b" />
    <path d="M127 58q11 9 22 0" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const GAMES = [
  {
    href: "/games/balloon",
    title: "Bắn bóng",
    text: "Nhìn nghĩa tiếng Việt, bắn trúng quả bóng mang từ tiếng Anh đúng.",
    look: "from-sky-300 via-indigo-300 to-pink-300",
    Art: Bubbles,
  },
  {
    href: null,
    title: "Đấu câu",
    text: "Dịch câu tiếng Việt sang tiếng Anh để đánh bại quái vật.",
    look: "from-lime-300 via-emerald-300 to-teal-400",
    Art: Worm,
  },
];

export default function GamesPage() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    getGameWordIds().then((t) => setCount(t.size)).catch(() => {});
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
                {g.href ? (
                  <Link href={g.href} className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
                    Chơi ngay
                  </Link>
                ) : (
                  <span className="shrink-0 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                    Sắp ra mắt
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-600">{g.text}</p>
            </div>
          </div>
        ))}
      </section>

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
