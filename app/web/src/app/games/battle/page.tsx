"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { BattleGame } from "@/components/battle/BattleGame";
import { type GameWord, askableWords } from "@/lib/balloon/engine";
import { gameWords } from "@/lib/balloon/words";
import { MIN_MET_WORDS, MIN_SENTENCES, STAGES, type Sentence, askableSentences, openStages } from "@/lib/battle/engine";
import { getAllWordProgress, getBattleStars, getBelongings, getGameWordIds, getMissedWords } from "@/lib/db";
import { FIRST_OUTFIT } from "@/lib/shop";
import type { MapWord, UnitSummary } from "@/lib/types";

/** What the next Stage is made from. */
interface Setup {
  /** A new one makes a new Stage. */
  key: number;
  number: number;
  sentences: Sentence[];
  words: GameWord[];
  /** Met Words the Games may use. */
  metWords: number;
}

const Loading = () => <p className="text-sm text-slate-500">Đang tải trò chơi...</p>;

/** `?stage=3` plays Stage 3. Without it, or if that Stage is still locked: the highest one open. */
export default function BattlePage() {
  return (
    <Suspense fallback={<Loading />}>
      <SentenceBattle />
    </Suspense>
  );
}

function SentenceBattle() {
  const params = useSearchParams();
  const [asked] = useState(() => Number(params.get("stage")));
  const published = useRef<{ map: MapWord[]; units: UnitSummary[] } | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [outfit, setOutfit] = useState(FIRST_OUTFIT);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(false);

  /** Get a Stage ready. Progress is read again each time: the last Stage changed it. */
  const prepare = useCallback(async (wanted: number) => {
    try {
      published.current ??= await loadPublished();
      const { map, units } = published.current;
      const [playable, progress, missed, stars, has] = await Promise.all([
        getGameWordIds(),
        getAllWordProgress(),
        getMissedWords(),
        getBattleStars(),
        getBelongings(),
      ]);
      setOutfit(has.outfit);
      const open = openStages(stars);
      const words = gameWords(map, units, { playable, progress, missed });
      const names = Object.fromEntries(units.map((u) => [u.id, u.names ?? []]));
      setSetup((last) => ({
        key: (last?.key ?? 0) + 1,
        number: Number.isInteger(wanted) && wanted >= 1 && wanted <= open ? wanted : open,
        sentences: askableSentences(words, names),
        words,
        metWords: askableWords(words).length,
      }));
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => void prepare(asked), [prepare, asked]);

  const playNext = (number: number) => {
    // So that reloading the page stays on it.
    window.history.replaceState(null, "", `?stage=${number}`);
    void prepare(number);
  };

  if (failed) return <p role="alert">Không tải được trò chơi. Bạn hãy tải lại trang.</p>;
  if (!setup) return <Loading />;

  if (setup.metWords < MIN_MET_WORDS || setup.sentences.length < MIN_SENTENCES) {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Đấu câu</h1>
        <p className="text-slate-600">
          {setup.metWords < MIN_MET_WORDS
            ? `Trò chơi cần ít nhất ${MIN_MET_WORDS} từ bạn đã gặp, hiện mới có ${setup.metWords} từ.`
            : "Các từ bạn đã gặp chưa có đủ câu mẫu để chơi."}{" "}
          Bạn hãy đánh dấu một bài đã học.
        </p>
        <Link href="/games/words" className="block rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white">
          Đánh dấu từ đã gặp
        </Link>
      </div>
    );
  }
  return (
    <BattleGame
      key={setup.key}
      number={setup.number}
      sentences={setup.sentences}
      words={setup.words}
      outfit={outfit}
      setOutfit={setOutfit}
      muted={muted}
      setMuted={setMuted}
      playAgain={() => prepare(setup.number)}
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
