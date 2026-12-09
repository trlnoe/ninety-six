"use client";

import { useEffect, useMemo, useState } from "react";
import { Flame, RotateCcw, Sparkles, Trophy, Volume2 } from "lucide-react";
import { buildRound, type Question } from "@/lib/games";
import { speakEnglish } from "@/lib/speech";
import type { UnitBundle } from "@/lib/types";

interface QuickGamesProps {
  unit: UnitBundle;
  /** A word was recognised correctly. */
  onCorrect: (wordId: string) => void;
  onXp: (amount: number) => void;
  onFinish: () => void;
}

const KIND_LABEL: Record<Question["kind"], string> = {
  meaning: "Nghĩa này là từ nào?",
  gap: "Điền từ còn thiếu",
  listen: "Nghe và chọn từ đúng",
};

export function QuickGames({ unit, onCorrect, onXp, onFinish }: QuickGamesProps) {
  const [seed, setSeed] = useState(0);
  const initial = useMemo(() => buildRound(unit), [unit, seed]);
  const [queue, setQueue] = useState<Question[]>(initial);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [earned, setEarned] = useState(0);
  const [retried, setRetried] = useState<Set<string>>(new Set());

  useEffect(() => {
    setQueue(initial);
    setIdx(0);
    setPicked(null);
    setCombo(0);
    setBestCombo(0);
    setCorrect(0);
    setEarned(0);
    setRetried(new Set());
  }, [initial]);

  const q = queue[idx];
  const done = idx >= queue.length;

  useEffect(() => {
    if (q?.kind === "listen") speakEnglish(q.prompt, 0.85);
  }, [q]);

  function choose(option: string) {
    if (!q || picked) return;
    setPicked(option);
    const ok = option.toLowerCase() === q.answer.toLowerCase();
    if (ok) {
      const nextCombo = combo + 1;
      // 10 XP, +5 bonus from a 3-answer streak on.
      const gain = 10 + (nextCombo >= 3 ? 5 : 0);
      setCombo(nextCombo);
      setBestCombo((b) => Math.max(b, nextCombo));
      setCorrect((c) => c + 1);
      setEarned((e) => e + gain);
      onXp(gain);
      onCorrect(q.wordId);
      if (q.kind !== "listen") speakEnglish(q.kind === "gap" ? q.prompt.replace("_____", q.answer) : q.answer);
    } else {
      setCombo(0);
      // Ask a missed word once more at the end of the round.
      if (!retried.has(q.wordId)) {
        setRetried((r) => new Set(r).add(q.wordId));
        setQueue((list) => [...list, { ...q, options: [...q.options].reverse() }]);
      }
    }
  }

  function next() {
    setPicked(null);
    setIdx((i) => i + 1);
  }

  if (done) {
    const pct = queue.length ? Math.round((correct / queue.length) * 100) : 0;
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50 to-white p-6 text-center">
        <Trophy className="mx-auto h-12 w-12 text-amber-500" />
        <h3 className="text-xl font-bold text-slate-900">
          {pct >= 90 ? "Xuất sắc!" : pct >= 70 ? "Làm tốt lắm!" : "Cố thêm một lượt nữa nhé!"}
        </h3>
        <div className="grid grid-cols-3 gap-2 text-sm">
          <Stat label="Đúng" value={`${correct}/${queue.length}`} />
          <Stat label="Combo dài nhất" value={`${bestCombo}🔥`} />
          <Stat label="XP" value={`+${earned}`} />
        </div>
        <div className="flex justify-center gap-2">
          <button
            type="button"
            onClick={() => setSeed((s) => s + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" /> Chơi lại
          </button>
          <button
            type="button"
            onClick={onFinish}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Sang hội thoại →
          </button>
        </div>
      </div>
    );
  }

  const isRight = picked !== null && picked.toLowerCase() === q.answer.toLowerCase();

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
        <span>
          Câu {idx + 1}/{queue.length}
        </span>
        <span className={`inline-flex items-center gap-1 ${combo >= 3 ? "text-orange-600" : ""}`}>
          <Flame className="h-4 w-4" /> Combo {combo}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full bg-amber-400 transition-all" style={{ width: `${(idx / queue.length) * 100}%` }} />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">{KIND_LABEL[q.kind]}</p>

        {q.kind === "listen" ? (
          <button
            type="button"
            onClick={() => speakEnglish(q.prompt, 0.85)}
            className="mx-auto mt-4 flex h-20 w-20 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg hover:bg-indigo-700"
            aria-label="Nghe lại"
          >
            <Volume2 className="h-9 w-9" />
          </button>
        ) : (
          <p className={`mt-3 font-semibold text-slate-900 ${q.kind === "meaning" ? "text-2xl" : "text-lg leading-relaxed"}`}>
            {q.prompt}
          </p>
        )}
        {q.kind === "gap" && q.hint && <p className="mt-1 text-sm text-slate-500">→ {q.hint}</p>}

        <div className="mt-5 grid grid-cols-2 gap-2">
          {q.options.map((opt) => {
            const isAnswer = opt.toLowerCase() === q.answer.toLowerCase();
            const style =
              picked === null
                ? "border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50"
                : isAnswer
                  ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                  : picked === opt
                    ? "border-rose-400 bg-rose-50 text-rose-800"
                    : "border-slate-200 bg-white opacity-50";
            return (
              <button
                key={opt}
                type="button"
                onClick={() => choose(opt)}
                className={`rounded-xl border-2 px-4 py-3 text-base font-semibold transition ${style}`}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {picked !== null && (
          <div
            className={`mt-4 flex items-center justify-between gap-3 rounded-xl p-3 text-sm ${
              isRight ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900"
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {isRight ? (
                <>
                  <Sparkles className="h-4 w-4" /> Chính xác! +{combo >= 3 ? 15 : 10} XP
                </>
              ) : (
                <>Đáp án: {q.answer}. Từ này sẽ quay lại cuối lượt.</>
              )}
            </span>
            <button
              type="button"
              onClick={next}
              autoFocus
              className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Tiếp →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white p-2 shadow-sm">
      <div className="text-lg font-bold text-slate-900">{value}</div>
      <div className="text-[11px] text-slate-500">{label}</div>
    </div>
  );
}
