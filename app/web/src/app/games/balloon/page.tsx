"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { BalloonGame } from "@/components/balloon/BalloonGame";
import { type GameWord, MIN_MET_WORDS, STAGES, askableWords, openStages } from "@/lib/balloon/engine";
import { gameWords, lessonsForNewWords, trialWords } from "@/lib/balloon/words";
import {
  getAllUnitProgress,
  getAllWordProgress,
  getBalloonStars,
  getGameSettings,
  getGameWordIds,
  getMissedWords,
  getBelongings,
  saveGameSettings,
} from "@/lib/db";
import { NO_MONEY } from "@/lib/money";
import { FIRST_OUTFIT } from "@/lib/shop";
import type { MapWord, Money, UnitSummary } from "@/lib/types";

/** What the next Stage is made from. */
interface Setup {
  /** A new one makes a new Stage. */
  key: number;
  number: number;
  words: GameWord[];
  money: Money;
  newFrom: string[];
  newWordsOn: boolean;
  trial: boolean;
}

const Loading = () => <p className="text-sm text-slate-500">Đang tải trò chơi...</p>;

/** `?stage=3` plays Stage 3. Without it, or if that Stage is still locked: the highest one open. */
export default function BalloonPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Balloon />
    </Suspense>
  );
}

function Balloon() {
  const params = useSearchParams();
  const [asked] = useState(() => Number(params.get("stage")));
  const published = useRef<{ map: MapWord[]; units: UnitSummary[] } | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [outfit, setOutfit] = useState(FIRST_OUTFIT);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicOn, setMusicOn] = useState(true);
  useEffect(() => {
    getGameSettings()
      .then((s) => setMusicOn(s.music ?? true))
      .catch(() => {});
  }, []);

  /** Get a Stage ready. Progress is read again each time: the last Stage changed it. */
  const prepare = useCallback(async (trial: boolean, wanted: number) => {
    try {
      published.current ??= await loadPublished();
      const { map, units } = published.current;
      const [playable, progress, missed, lessons, { newWords }, stars, has] = await Promise.all([
        getGameWordIds(),
        getAllWordProgress(),
        getMissedWords(),
        getAllUnitProgress(),
        getGameSettings(),
        getBalloonStars(),
        getBelongings(),
      ]);
      // A trial saves nothing, so there the Hero just chosen is known only here.
      if (!trial) setOutfit(has.outfit);
      const open = openStages(stars);
      setSetup((last) => ({
        key: (last?.key ?? 0) + 1,
        number: trial ? 1 : Number.isInteger(wanted) && wanted >= 1 && wanted <= open ? wanted : open,
        words: trial ? trialWords(map, units) : gameWords(map, units, { playable, progress, missed }),
        money: trial ? NO_MONEY : has.money,
        newFrom: newWords && !trial ? lessonsForNewWords(units, lessons) : [],
        newWordsOn: newWords,
        trial,
      }));
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => void prepare(false, asked), [prepare, asked]);

  const playNext = (number: number) => {
    // So that reloading the page stays on it.
    window.history.replaceState(null, "", `?stage=${number}`);
    void prepare(false, number);
  };

  if (failed) return <p role="alert">Không tải được trò chơi. Bạn hãy tải lại trang.</p>;
  if (!setup) return <Loading />;

  const count = askableWords(setup.words).length;
  if (!setup.trial && count < MIN_MET_WORDS) {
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
          onClick={() => prepare(true, 1)}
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
      key={setup.key}
      number={setup.number}
      words={setup.words}
      newFrom={setup.newFrom}
      money={setup.money}
      outfit={outfit}
      setOutfit={setOutfit}
      trial={setup.trial}
      newWordsOn={setup.newWordsOn}
      setNewWordsOn={(newWords) =>
        saveGameSettings({ newWords })
          .then(() => prepare(false, setup.number))
          .catch(() => setFailed(true))
      }
      muted={muted}
      setMuted={setMuted}
      musicOn={musicOn}
      setMusicOn={(on) => {
        setMusicOn(on);
        // A choice, not progress: kept in a trial too. Music goes on either way if it cannot be saved.
        saveGameSettings({ music: on }).catch(() => {});
      }}
      playAgain={() => prepare(setup.trial, setup.number)}
      playNext={setup.number < STAGES ? () => playNext(setup.number + 1) : null}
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
