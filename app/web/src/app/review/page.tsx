"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, RotateCcw, Shuffle, Trophy, Volume2, XCircle } from "lucide-react";
import { addXp, getAllWordProgress, markWordState } from "@/lib/db";
import { speakEnglish } from "@/lib/speech";
import {
  POS_VI,
  buildReviewRound,
  learnedWords,
  type DirectionMode,
  type ReviewQuestion,
  type ReviewWord,
} from "@/lib/reviewQuiz";
import type { WordProgress } from "@/lib/types";

const ROUND_SIZE = 10;
const XP_PER_CORRECT = 2;
const MIN_LEARNED = 4;
const STARTER_SIZE = 40;

const MODES: { id: DirectionMode; label: string }[] = [
  { id: "mixed", label: "Trộn ngẫu nhiên" },
  { id: "en2vi", label: "Anh → Việt" },
  { id: "vi2en", label: "Việt → Anh" },
];

export default function ReviewPage() {
  const [allWords, setAllWords] = useState<ReviewWord[]>([]);
  const [progress, setProgress] = useState<Record<string, WordProgress>>({});
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<DirectionMode>("mixed");

  const [queue, setQueue] = useState<ReviewQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [roundSize, setRoundSize] = useState(0);
  const [missed, setMissed] = useState<ReviewWord[]>([]);
  const [requeued, setRequeued] = useState<Set<string>>(new Set());

  useEffect(() => {
    Promise.all([fetch("/data/word_map.json").then((r) => r.json()), getAllWordProgress()])
      .then(([words, prog]: [ReviewWord[], Record<string, WordProgress>]) => {
        setAllWords(words);
        setProgress(prog);
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const learned = useMemo(() => learnedWords(allWords, progress), [allWords, progress]);
  const usingStarter = learned.length < MIN_LEARNED;
  const studyPool = usingStarter ? allWords.slice(0, STARTER_SIZE) : learned;
  const distractorPool = useMemo(() => {
    // Wrong answers come from the same levels as the words being reviewed (L1 at least).
    const levels = new Set(["L1", ...studyPool.map((w) => w.level)]);
    return allWords.filter((w) => levels.has(w.level));
  }, [allWords, studyPool]);

  const newRound = useCallback(
    (m: DirectionMode = mode) => {
      const round = buildReviewRound(studyPool, distractorPool, m, ROUND_SIZE);
      setQueue(round);
      setRoundSize(round.length);
      setFirstTryCorrect(0);
      setIdx(0);
      setPicked(null);
      setCorrect(0);
      setMissed([]);
      setRequeued(new Set());
    },
    // studyPool changes identity every render; key the round on the loaded data instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, allWords, learned.length, distractorPool]
  );

  // Start the first round once data is in.
  useEffect(() => {
    if (loaded && allWords.length && queue.length === 0) newRound();
  }, [loaded, allWords.length, queue.length, newRound]);

  const q = queue[idx];
  const done = queue.length > 0 && idx >= queue.length;

  const choose = useCallback(
    async (option: string) => {
      if (!q || picked) return;
      setPicked(option);
      if (q.direction === "en2vi" || option === q.answer) speakEnglish(q.word.lemma);
      if (option === q.answer) {
        setCorrect((c) => c + 1);
        if (idx < roundSize) setFirstTryCorrect((c) => c + 1);
        await markWordState(q.word.id, "recognised");
        await addXp(XP_PER_CORRECT);
      } else {
        setMissed((m) => (m.some((w) => w.id === q.word.id) ? m : [...m, q.word]));
        // A missed word comes back once at the end of the round, in the other direction.
        if (!requeued.has(q.word.id)) {
          setRequeued((s) => new Set(s).add(q.word.id));
          const other = buildReviewRound([q.word], distractorPool, q.direction === "en2vi" ? "vi2en" : "en2vi", 1);
          setQueue((qs) => [...qs, ...other]);
        }
      }
    },
    [q, picked, requeued, distractorPool, idx, roundSize]
  );

  const next = useCallback(() => {
    setPicked(null);
    setIdx((i) => i + 1);
  }, []);

  // Keyboard: 1–4 to answer, Enter / Space for the next question.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!q) return;
      const n = Number(e.key);
      if (!picked && n >= 1 && n <= q.options.length) choose(q.options[n - 1]);
      else if (picked && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        next();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [q, picked, choose, next]);

  if (!loaded) {
    return <div className="mx-auto max-w-2xl py-16 text-center text-sm text-slate-500">Đang tải từ vựng…</div>;
  }

  const pct = roundSize ? Math.round((firstTryCorrect / roundSize) * 100) : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ôn tập từ đã học</h1>
          <p className="text-sm text-slate-600">
            Trắc nghiệm ngẫu nhiên, dịch xuôi ngược Anh ↔ Việt. Phím tắt: <kbd className="rounded bg-slate-100 px-1">1</kbd>–
            <kbd className="rounded bg-slate-100 px-1">4</kbd> để chọn, <kbd className="rounded bg-slate-100 px-1">Enter</kbd> để
            sang câu tiếp.
          </p>
        </div>
        <div className="flex rounded-xl border border-slate-200 bg-white p-1">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                newRound(m.id);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === m.id ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900">
        {usingStarter ? (
          <>
            Bạn mới học {learned.length} từ, nên vòng này dùng {STARTER_SIZE} từ đầu tiên của Level 1 để làm quen.{" "}
            <Link href="/" className="font-semibold underline">
              Học một bài
            </Link>{" "}
            để ôn đúng từ của bạn.
          </>
        ) : (
          <>Đang ôn ngẫu nhiên từ {learned.length} từ bạn đã học. Từ lâu chưa gặp được ưu tiên ra trước.</>
        )}
      </div>

      {done ? (
        <div className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
          <Trophy className="mx-auto h-12 w-12 text-amber-500" />
          <div>
            <div className="text-4xl font-extrabold text-slate-900">{pct}%</div>
            <div className="text-sm text-slate-600">
              Đúng {firstTryCorrect}/{roundSize} câu ngay lần đầu · +{correct * XP_PER_CORRECT} XP
            </div>
          </div>
          {missed.length > 0 && (
            <div className="rounded-xl bg-rose-50 p-4 text-left">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-rose-700">Cần ôn lại</div>
              <ul className="space-y-1.5">
                {missed.map((w) => (
                  <li key={w.id} className="flex items-center justify-between gap-3 text-sm">
                    <button
                      type="button"
                      onClick={() => speakEnglish(w.lemma)}
                      className="inline-flex items-center gap-1.5 font-bold text-slate-900"
                    >
                      {w.lemma} <Volume2 className="h-3.5 w-3.5 text-indigo-600" />
                    </button>
                    <span className="text-right text-slate-600">{w.gloss_vi}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button
            type="button"
            onClick={() => newRound()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Shuffle className="h-4 w-4" /> Vòng mới
          </button>
        </div>
      ) : q ? (
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Câu {idx + 1}/{queue.length} · {q.direction === "en2vi" ? "Anh → Việt" : "Việt → Anh"}
            </span>
            <span className="font-semibold text-emerald-700">✓ {correct}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-indigo-500 transition-all" style={{ width: `${(idx / queue.length) * 100}%` }} />
          </div>

          <div className="py-4 text-center">
            <div className="text-sm text-slate-500">
              {q.direction === "en2vi" ? "Từ này nghĩa là gì?" : "Chọn từ tiếng Anh có nghĩa:"}
            </div>
            {q.direction === "en2vi" ? (
              <button
                type="button"
                onClick={() => speakEnglish(q.word.lemma)}
                className="mt-2 inline-flex items-center gap-2 text-4xl font-extrabold text-slate-900"
              >
                {q.prompt} <Volume2 className="h-6 w-6 text-indigo-600" />
              </button>
            ) : (
              <div className="mt-2 text-3xl font-extrabold text-slate-900">{q.prompt}</div>
            )}
            <div className="mt-1 text-xs text-slate-500">
              {q.direction === "en2vi" && <span className="font-mono text-indigo-600">{q.word.ipa} · </span>}
              {POS_VI[q.word.pos] ?? q.word.pos}
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {q.options.map((opt, i) => {
              const isAnswer = opt === q.answer;
              let cls = "border-slate-200 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50";
              if (picked) {
                if (isAnswer) cls = "border-emerald-500 bg-emerald-50 text-emerald-900";
                else if (opt === picked) cls = "border-rose-400 bg-rose-50 text-rose-900";
                else cls = "border-slate-200 bg-white text-slate-400";
              }
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={!!picked}
                  onClick={() => choose(opt)}
                  className={`flex items-center gap-3 rounded-xl border-2 p-3.5 text-left text-sm font-semibold transition ${cls}`}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white text-xs text-slate-500 shadow-sm">
                    {i + 1}
                  </span>
                  <span className="flex-1">{opt}</span>
                  {picked && isAnswer && <CheckCircle2 className="h-5 w-5 text-emerald-600" />}
                  {picked && opt === picked && !isAnswer && <XCircle className="h-5 w-5 text-rose-500" />}
                </button>
              );
            })}
          </div>

          {picked && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="text-sm">
                {picked === q.answer ? (
                  <span className="font-semibold text-emerald-700">Chính xác! +{XP_PER_CORRECT} XP</span>
                ) : (
                  <span className="text-slate-700">
                    <strong>{q.word.lemma}</strong> = {q.word.gloss_vi}
                    <span className="block text-xs text-rose-600">Từ này sẽ quay lại cuối vòng.</span>
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={next}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Tiếp <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center">
          <button
            type="button"
            onClick={() => newRound()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white"
          >
            <RotateCcw className="h-4 w-4" /> Bắt đầu
          </button>
        </div>
      )}
    </div>
  );
}
