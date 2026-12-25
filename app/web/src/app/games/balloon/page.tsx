"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BalloonGame } from "@/components/balloon/BalloonGame";
import { type GameWord, MIN_MET_WORDS, askableWords } from "@/lib/balloon/engine";
import { gameWords, lessonsForNewWords, trialWords } from "@/lib/balloon/words";
import {
  getAllUnitProgress,
  getAllWordProgress,
  getGameSettings,
  getGameWordIds,
  getMissedWords,
  saveGameSettings,
} from "@/lib/db";
import type { MapWord, UnitSummary } from "@/lib/types";

interface Round {
  /** A new one makes a new Stage. */
  key: number;
  words: GameWord[];
  newFrom: string[];
  newWords: boolean;
  trial: boolean;
}

export default function BalloonPage() {
  const published = useRef<{ map: MapWord[]; units: UnitSummary[] } | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(false);

  /** Get a Stage ready. Progress is read again each time: the last Stage changed it. */
  const prepare = useCallback(async (trial: boolean) => {
    try {
      published.current ??= await loadPublished();
      const { map, units } = published.current;
      const [playable, progress, missed, lessons, { newWords }] = await Promise.all([
        getGameWordIds(),
        getAllWordProgress(),
        getMissedWords(),
        getAllUnitProgress(),
        getGameSettings(),
      ]);
      setRound((last) => ({
        key: (last?.key ?? 0) + 1,
        words: trial ? trialWords(map, units) : gameWords(map, units, { playable, progress, missed }),
        newFrom: newWords && !trial ? lessonsForNewWords(units, lessons) : [],
        newWords,
        trial,
      }));
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => void prepare(false), [prepare]);

  if (failed) return <p role="alert">Không tải được trò chơi. Bạn hãy tải lại trang.</p>;
  if (!round) return <p className="text-sm text-slate-500">Đang tải trò chơi...</p>;

  const count = askableWords(round.words).length;
  if (!round.trial && count < MIN_MET_WORDS) {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Bắn bóng</h1>
        <p className="text-slate-600">
          Trò chơi cần ít nhất {MIN_MET_WORDS} từ bạn đã gặp, hiện mới có {count} từ. Bạn hãy đánh dấu một bài đã học,
          hoặc chơi thử với các từ của bài 1.
        </p>
        <Link href="/games/words" className="block rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white">
          Đánh dấu từ đã gặp
        </Link>
        <button
          type="button"
          onClick={() => prepare(true)}
          className="block w-full rounded-xl border border-indigo-200 px-4 py-3 font-semibold text-indigo-700"
        >
          Chơi thử
        </button>
        <p className="text-sm text-slate-500">Chơi thử không lưu điểm hay tiến độ.</p>
      </div>
    );
  }
  return (
    <BalloonGame
      key={round.key}
      words={round.words}
      newFrom={round.newFrom}
      trial={round.trial}
      newWords={round.newWords}
      setNewWords={(newWords) =>
        saveGameSettings({ newWords })
          .then(() => prepare(false))
          .catch(() => setFailed(true))
      }
      muted={muted}
      setMuted={setMuted}
      replay={() => prepare(round.trial)}
    />
  );
}

async function loadPublished() {
  const [map, index]: [MapWord[], { units: UnitSummary[] }] = await Promise.all([
    fetch("/data/word_map.json").then((r) => r.json()),
    fetch("/data/index.json").then((r) => r.json()),
  ]);
  return { map, units: index.units };
}
