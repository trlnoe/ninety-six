"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  PenLine,
  RotateCcw,
  Shuffle,
  TextCursorInput,
  Trophy,
  Volume2,
  XCircle,
} from "lucide-react";
import { XP_PER_WRITTEN_SENTENCE, addXp, getAllWordProgress, markWordState, recordWrittenSentence } from "@/lib/db";
import { shuffle } from "@/lib/games";
import { speakEnglish } from "@/lib/speech";
import {
  POS_VI,
  buildReviewRound,
  learnedWords,
  makeClozePrompt,
  validateWrittenSentence,
  type DirectionMode,
  type ReviewQuestion,
  type ReviewWord,
} from "@/lib/reviewQuiz";
import type { WordProgress } from "@/lib/types";

const XP_PER_CORRECT = 2;
const MIN_LEARNED = 4;
const STARTER_SIZE = 40;

type PracticeType = "choice" | "cloze" | "write";

const PRACTICE_TABS: { id: PracticeType; label: string; icon: typeof CheckCircle2 }[] = [
  { id: "choice", label: "Trắc nghiệm", icon: CheckCircle2 },
  { id: "cloze", label: "Điền từ", icon: TextCursorInput },
  { id: "write", label: "Luyện viết câu", icon: PenLine },
];

const MODES: { id: DirectionMode; label: string }[] = [
  { id: "mixed", label: "Trộn ngẫu nhiên" },
  { id: "en2vi", label: "Anh → Việt" },
  { id: "vi2en", label: "Việt → Anh" },
];

export default function ReviewPage() {
  const [allWords, setAllWords] = useState<ReviewWord[]>([]);
  const [progress, setProgress] = useState<Record<string, WordProgress>>({});
  const [loaded, setLoaded] = useState(false);

  const [practiceType, setPracticeType] = useState<PracticeType>("choice");
  const [mode, setMode] = useState<DirectionMode>("mixed");
  const [limit10, setLimit10] = useState(false);

  // Multiple-choice state
  const [queue, setQueue] = useState<ReviewQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [roundSize, setRoundSize] = useState(0);
  const [missed, setMissed] = useState<ReviewWord[]>([]);
  const [requeued, setRequeued] = useState<Set<string>>(new Set());

  // Cloze & Write state (shared shuffled list of all studyPool words)
  const [wordQueue, setWordQueue] = useState<ReviewWord[]>([]);
  const [wordIdx, setWordIdx] = useState(0);
  const [clozeInput, setClozeInput] = useState("");
  const [clozeResult, setClozeResult] = useState<"correct" | "wrong" | null>(null);
  const [clozeCorrectCount, setClozeCorrectCount] = useState(0);

  const [writeInput, setWriteInput] = useState("");
  const [writeFeedback, setWriteFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [showSample, setShowSample] = useState(false);
  const [writtenSentences, setWrittenSentences] = useState<{ word: string; sentence: string }[]>([]);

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
  const studyPool = useMemo(
    () => (usingStarter ? allWords.slice(0, STARTER_SIZE) : learned),
    [usingStarter, allWords, learned]
  );
  const distractorPool = useMemo(() => {
    const levels = new Set(["L1", ...studyPool.map((w) => w.level)]);
    return allWords.filter((w) => levels.has(w.level));
  }, [allWords, studyPool]);

  const newRound = useCallback(
    (m: DirectionMode = mode, useLimit10: boolean = limit10) => {
      const size = useLimit10 ? 10 : studyPool.length;
      const round = buildReviewRound(studyPool, distractorPool, m, size);
      setQueue(round);
      setRoundSize(round.length);
      setFirstTryCorrect(0);
      setIdx(0);
      setPicked(null);
      setCorrect(0);
      setMissed([]);
      setRequeued(new Set());

      const shuffledWords = shuffle(studyPool);
      setWordQueue(useLimit10 ? shuffledWords.slice(0, 10) : shuffledWords);
      setWordIdx(0);
      setClozeInput("");
      setClozeResult(null);
      setClozeCorrectCount(0);
      setWriteInput("");
      setWriteFeedback(null);
      setShowSample(false);
    },
    [mode, limit10, studyPool, distractorPool]
  );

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

  // Keyboard shortcuts for Multiple Choice: 1–4 + Enter/Space
  useEffect(() => {
    if (practiceType !== "choice") return;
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
  }, [practiceType, q, picked, choose, next]);

  const currentWord = wordQueue[wordIdx];
  const wordRoundDone = wordQueue.length > 0 && wordIdx >= wordQueue.length;
  const clozeData = useMemo(() => (currentWord ? makeClozePrompt(currentWord) : null), [currentWord]);

  async function handleCheckCloze(e: React.FormEvent) {
    e.preventDefault();
    if (!currentWord || !clozeData || clozeResult) return;
    const ans = clozeInput.trim().toLowerCase();
    if (!ans) return;
    const ok = clozeData.expectedForms.some((f) => f.toLowerCase() === ans);
    setClozeResult(ok ? "correct" : "wrong");
    speakEnglish(currentWord.example || currentWord.lemma);
    if (ok) {
      setClozeCorrectCount((c) => c + 1);
      await markWordState(currentWord.id, "recalled");
      await addXp(XP_PER_CORRECT);
    }
  }

  function handleNextCloze() {
    setClozeInput("");
    setClozeResult(null);
    setWordIdx((i) => i + 1);
  }

  async function handleCheckWrite(e: React.FormEvent) {
    e.preventDefault();
    if (!currentWord) return;
    const res = validateWrittenSentence(writeInput, currentWord);
    if (!res.ok) {
      setWriteFeedback({ ok: false, msg: res.reason ?? "Hãy thử lại." });
      return;
    }
    setWriteFeedback({ ok: true, msg: `Câu hợp lệ! Tuyệt vời +${XP_PER_WRITTEN_SENTENCE} XP` });
    speakEnglish(writeInput.trim());
    setWrittenSentences((prev) => [{ word: currentWord.lemma, sentence: writeInput.trim() }, ...prev]);
    await recordWrittenSentence(currentWord.id);
  }

  function handleNextWrite() {
    setWriteInput("");
    setWriteFeedback(null);
    setShowSample(false);
    setWordIdx((i) => i + 1);
  }

  if (!loaded) {
    return <div className="mx-auto max-w-2xl py-16 text-center text-sm text-slate-500">Đang tải từ vựng…</div>;
  }

  const pct = roundSize ? Math.round((firstTryCorrect / roundSize) * 100) : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ôn tập tất cả từ đã học</h1>
          <p className="text-sm text-slate-600">
            Luyện tập toàn bộ từ đã học với 3 dạng: trắc nghiệm, điền từ vào câu, và tự viết câu.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const nextLimit = !limit10;
            setLimit10(nextLimit);
            newRound(mode, nextLimit);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          {limit10 ? `Đang chọn: 10 từ (bấm để ôn tất cả ${studyPool.length})` : `Đang ôn: Tất cả ${studyPool.length} từ`}
        </button>
      </div>

      {/* Practice Type Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-xl border border-slate-200 bg-white p-1">
          {PRACTICE_TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setPracticeType(t.id);
                  setWordIdx(0);
                  setClozeInput("");
                  setClozeResult(null);
                  setWriteInput("");
                  setWriteFeedback(null);
                  setShowSample(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  practiceType === t.id ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {practiceType === "choice" && (
          <div className="flex rounded-xl border border-slate-200 bg-white p-1">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  newRound(m.id, limit10);
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  mode === m.id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900">
        {usingStarter ? (
          <>
            Bạn mới học {learned.length} từ, nên vòng này dùng {STARTER_SIZE} từ đầu tiên của Level 1 để làm quen.{" "}
            <Link href="/" className="font-semibold underline">
              Học một bài
            </Link>{" "}
            để ôn đúng tất cả các từ của bạn.
          </>
        ) : (
          <>Đang luyện tập trên toàn bộ {learned.length} từ bạn đã học.</>
        )}
      </div>

      {/* MODE 1: MULTIPLE CHOICE */}
      {practiceType === "choice" && (
        <>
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
        </>
      )}

      {/* MODE 2: FILL IN THE BLANK */}
      {practiceType === "cloze" && (
        <>
          {wordRoundDone ? (
            <div className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
              <Trophy className="mx-auto h-12 w-12 text-amber-500" />
              <div className="text-2xl font-bold text-slate-900">
                Hoàn thành {clozeCorrectCount}/{wordQueue.length} câu điền từ!
              </div>
              <button
                type="button"
                onClick={() => newRound()}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Shuffle className="h-4 w-4" /> Ôn lại vòng mới
              </button>
            </div>
          ) : (
            currentWord &&
            clozeData && (
              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Câu {wordIdx + 1}/{wordQueue.length} · Điền từ vào chỗ trống
                  </span>
                  <span className="font-semibold text-emerald-700">✓ {clozeCorrectCount}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-indigo-500 transition-all"
                    style={{ width: `${(wordIdx / wordQueue.length) * 100}%` }}
                  />
                </div>

                <div className="space-y-3 rounded-xl bg-slate-50 p-4 border border-slate-200">
                  <div className="text-base font-medium leading-relaxed text-slate-900">“{clozeData.masked}”</div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <span>
                      Gợi ý: <strong>{currentWord.gloss_vi}</strong> ({POS_VI[currentWord.pos] ?? currentWord.pos})
                    </span>
                    <button
                      type="button"
                      onClick={() => speakEnglish(currentWord.lemma)}
                      className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                    >
                      <Volume2 className="h-3.5 w-3.5" /> Nghe từ gợi ý
                    </button>
                  </div>
                </div>

                <form onSubmit={handleCheckCloze} className="flex gap-2">
                  <input
                    type="text"
                    value={clozeInput}
                    disabled={!!clozeResult}
                    onChange={(e) => setClozeInput(e.target.value)}
                    placeholder="Nhập từ tiếng Anh còn thiếu..."
                    className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-indigo-500 disabled:bg-slate-50"
                  />
                  {!clozeResult ? (
                    <button
                      type="submit"
                      className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                    >
                      Kiểm tra
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleNextCloze}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                    >
                      Tiếp <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </form>

                {clozeResult && (
                  <div
                    className={`rounded-xl p-3 text-sm ${
                      clozeResult === "correct"
                        ? "bg-emerald-50 text-emerald-900"
                        : "bg-rose-50 text-rose-900"
                    }`}
                  >
                    {clozeResult === "correct" ? (
                      <span className="font-semibold">Chính xác! +{XP_PER_CORRECT} XP</span>
                    ) : (
                      <span>
                        Đáp án đúng: <strong>{clozeData.answer}</strong> ({currentWord.ipa})
                      </span>
                    )}
                    {currentWord.example && (
                      <div className="mt-1 text-xs opacity-80">Câu đầy đủ: “{currentWord.example}”</div>
                    )}
                  </div>
                )}
              </div>
            )
          )}
        </>
      )}

      {/* MODE 3: WRITE A SENTENCE */}
      {practiceType === "write" && (
        <>
          {wordRoundDone ? (
            <div className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
              <Trophy className="mx-auto h-12 w-12 text-amber-500" />
              <div className="text-2xl font-bold text-slate-900">
                Bạn đã hoàn thành vòng luyện viết {writtenSentences.length} câu!
              </div>
              <button
                type="button"
                onClick={() => newRound()}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Shuffle className="h-4 w-4" /> Vòng viết mới
              </button>
            </div>
          ) : (
            currentWord && (
              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Từ {wordIdx + 1}/{wordQueue.length} · Tự đặt 1 câu tiếng Anh
                  </span>
                  <span>Đã viết: {writtenSentences.length} câu</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-indigo-500 transition-all"
                    style={{ width: `${(wordIdx / wordQueue.length) * 100}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 border border-slate-200">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-extrabold text-slate-900">{currentWord.lemma}</span>
                      <span className="rounded bg-white px-2 py-0.5 text-xs font-medium text-slate-600 border border-slate-200">
                        {POS_VI[currentWord.pos] ?? currentWord.pos}
                      </span>
                      <span className="font-mono text-xs text-indigo-600">{currentWord.ipa}</span>
                    </div>
                    <div className="mt-1 text-sm text-slate-700">{currentWord.gloss_vi}</div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => speakEnglish(currentWord.lemma)}
                      className="rounded-lg bg-indigo-50 p-2 text-indigo-700 hover:bg-indigo-100"
                      title="Nghe phát âm"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                    {currentWord.example && (
                      <button
                        type="button"
                        onClick={() => setShowSample((s) => !s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" /> {showSample ? "Ẩn mẫu" : "Xem câu mẫu"}
                      </button>
                    )}
                  </div>
                </div>

                {showSample && currentWord.example && (
                  <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 border border-amber-200">
                    Câu mẫu: “{currentWord.example}”
                  </div>
                )}

                <form onSubmit={handleCheckWrite} className="space-y-3">
                  <textarea
                    rows={3}
                    value={writeInput}
                    onChange={(e) => setWriteInput(e.target.value)}
                    placeholder={`Viết 1 câu tiếng Anh có chứa từ "${currentWord.lemma}"...`}
                    className="w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-indigo-500"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="submit"
                      className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                    >
                      Kiểm tra & Lưu câu
                    </button>
                    <button
                      type="button"
                      onClick={handleNextWrite}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Từ tiếp theo <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>

                {writeFeedback && (
                  <div
                    className={`rounded-xl p-3 text-sm font-medium ${
                      writeFeedback.ok ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900"
                    }`}
                  >
                    {writeFeedback.msg}
                  </div>
                )}

                {writtenSentences.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Các câu bạn vừa viết ({writtenSentences.length})
                    </div>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {writtenSentences.slice(0, 5).map((item, i) => (
                        <li key={i} className="rounded-lg bg-slate-50 px-3 py-1.5">
                          <strong className="text-indigo-700">{item.word}:</strong> {item.sentence}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}
