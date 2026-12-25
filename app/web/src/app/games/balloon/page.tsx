"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BalloonGame } from "@/components/balloon/BalloonGame";
import { type GameWord, MIN_MET_WORDS, askableWords } from "@/lib/balloon/engine";
import { getAllWordProgress, getGameWordIds } from "@/lib/db";
import type { MapWord, UnitSummary, WordProgress } from "@/lib/types";
import { isMet } from "@/lib/wordState";

export default function BalloonPage() {
  const [words, setWords] = useState<GameWord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [run, setRun] = useState(0);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/data/word_map.json").then((r) => r.json()),
      fetch("/data/index.json").then((r) => r.json()),
      getGameWordIds(),
      getAllWordProgress(),
    ])
      .then(([map, index, playable, progress]: [MapWord[], { units: UnitSummary[] }, Set<string>, Record<string, WordProgress>]) => {
        const authored = new Set(index.units.filter((u) => u.authored).map((u) => u.id));
        setWords(
          map.map((w) => ({
            ...w,
            standing: playable.has(w.id) ? "met" : isMet(progress[w.id]) ? "unticked" : "new",
            authored: authored.has(w.unit),
          }))
        );
      })
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <p role="alert">Không tải được trò chơi. Bạn hãy tải lại trang.</p>;
  if (!words) return <p className="text-sm text-slate-500">Đang tải trò chơi...</p>;

  const count = askableWords(words).length;
  if (count < MIN_MET_WORDS) {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Bắn bóng</h1>
        <p className="text-slate-600">
          Trò chơi cần ít nhất {MIN_MET_WORDS} từ bạn đã gặp, hiện mới có {count} từ. Bạn hãy đánh dấu một bài đã học,
          hoặc học một bài mới.
        </p>
        <Link href="/games/words" className="block rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white">
          Đánh dấu từ đã gặp
        </Link>
        <Link href="/" className="block py-2 font-semibold text-indigo-700">
          Chọn một bài để học
        </Link>
      </div>
    );
  }
  return <BalloonGame key={run} words={words} muted={muted} setMuted={setMuted} replay={() => setRun((r) => r + 1)} />;
}
