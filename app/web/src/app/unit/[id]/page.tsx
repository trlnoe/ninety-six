"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Flame,
  Info,
  Layers,
  List,
  Star,
  Timer,
  Volume2,
} from "lucide-react";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { QuickGames } from "@/components/lesson/QuickGames";
import { DialoguePractice } from "@/components/lesson/DialoguePractice";
import { SpeakingMissions } from "@/components/lesson/SpeakingMissions";
import { RealWorld } from "@/components/lesson/RealWorld";
import {
  addXp,
  getAllWordProgress,
  getStats,
  getUnitProgress,
  getUnitRecordings,
  markWordState,
  saveRecording,
  saveUnitStep,
} from "@/lib/db";
import { speakEnglish } from "@/lib/speech";
import { downloadUnitSubmissionZip } from "@/lib/zipExport";
import type { LearnerStats, RecordingEntry, UnitBundle, WordItem, WordProgress, WordState } from "@/lib/types";

const STEPS = [
  { id: 1, label: "Từ vựng", emoji: "📖" },
  { id: 2, label: "Luyện nhanh", emoji: "⚡" },
  { id: 3, label: "Hội thoại & đóng vai", emoji: "🎭" },
  { id: 4, label: "Nhiệm vụ nói", emoji: "🎤" },
  { id: 5, label: "Ra thế giới thật", emoji: "🌍" },
];

const POS_VI: Record<string, string> = {
  n: "danh từ",
  v: "động từ",
  j: "tính từ",
  r: "trạng từ",
  fw: "từ chức năng",
  u: "thán từ",
  m: "số từ",
  K: "danh từ riêng",
  abbr: "viết tắt",
};

export default function UnitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [unit, setUnit] = useState<UnitBundle | null>(null);
  const [step, setStep] = useState(1);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [progress, setProgress] = useState<Record<string, WordProgress>>({});
  const [recordings, setRecordings] = useState<RecordingEntry[]>([]);
  const [stats, setStats] = useState<LearnerStats>({ xp: 0, streak: 0, lastDay: null });
  const [xpToast, setXpToast] = useState<{ amount: number; key: number } | null>(null);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/data/units/${id}.json`)
      .then((r) => r.json())
      .then((d: UnitBundle) => setUnit(d))
      .catch(() => {});
    getAllWordProgress().then(setProgress).catch(() => {});
    getUnitRecordings(id).then(setRecordings).catch(() => {});
    getStats().then(setStats).catch(() => {});
    getUnitProgress(id)
      .then((up) => {
        if (up) {
          setStep(Math.min(Math.max(up.currentStep || 1, 1), STEPS.length));
          setCompletedSteps((up.completedSteps ?? []).filter((s) => s >= 1 && s <= STEPS.length));
        } else {
          saveUnitStep(id, 1).catch(() => {});
        }
      })
      .catch(() => {});
  }, [id]);

  const gainXp = useCallback(async (amount: number) => {
    setStats(await addXp(amount));
    setXpToast({ amount, key: Date.now() });
  }, []);

  useEffect(() => {
    if (!xpToast) return;
    const t = setTimeout(() => setXpToast(null), 1200);
    return () => clearTimeout(t);
  }, [xpToast]);

  const markWords = useCallback(async (ids: string[], state: WordState, selfMade: boolean) => {
    for (const wid of ids) await markWordState(wid, state, selfMade);
    setProgress(await getAllWordProgress());
  }, []);

  async function goToStep(next: number, markDone?: number) {
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
    const updated = await saveUnitStep(id, next, markDone);
    setCompletedSteps(updated.completedSteps);
  }

  /**
   * `selfMade` = the learner built the sentence themselves (missions, 60s talk).
   * Only those count toward "used" (2 different days), per the product rule in AGENTS.md.
   */
  async function handleSaveRecording(
    label: string,
    res: { blob: Blob; transcript: string; matchedWordIds: string[] },
    selfMade: boolean,
  ) {
    await saveRecording({
      id: `${id}-${Date.now()}`,
      unitId: id,
      label,
      createdAt: new Date().toISOString(),
      transcript: res.transcript,
      matchedWordIds: res.matchedWordIds,
      blob: res.blob,
    });
    await markWords(res.matchedWordIds, "recalled", selfMade);
    setRecordings(await getUnitRecordings(id));
    if (res.matchedWordIds.length > 0) await gainXp(10 * res.matchedWordIds.length);
    const updated = await saveUnitStep(id, step, step);
    setCompletedSteps(updated.completedSteps);
  }

  function highlight(text: string) {
    if (!unit) return text;
    return text.split(/(\s+)/).map((tok, i) => {
      const clean = tok.toLowerCase().replace(/[^a-z'-]/g, "").replace(/'s$/, "");
      const matched = unit.word_details.find(
        (w) => w.lemma.toLowerCase() === clean || w.inflections.some((inf) => inf.toLowerCase() === clean),
      );
      if (!matched) return <span key={i}>{tok}</span>;
      return (
        <button
          key={i}
          type="button"
          onClick={() => {
            setSelectedWord(matched.id);
            speakEnglish(matched.lemma);
          }}
          className="rounded bg-amber-100 px-0.5 font-semibold text-amber-900 underline decoration-amber-300 decoration-dotted underline-offset-4 hover:bg-amber-200"
        >
          {tok}
        </button>
      );
    });
  }

  if (!unit) {
    return <div className="p-8 text-center text-sm text-slate-500">Đang tải bài học {id}...</div>;
  }

  const words = unit.word_details;
  const spokenIds = words.filter((w) => (progress[w.id]?.spokenDays?.length ?? 0) > 0).map((w) => w.id);
  const conversations = unit.conversations ?? [];
  const missions = unit.missions ?? [];
  const selected = words.find((w) => w.id === selectedWord);

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Danh sách bài học
          </Link>
          <div className="flex items-center gap-2 text-sm font-bold">
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-3 py-1 text-orange-700" title="Số ngày học liên tiếp">
              <Flame className="h-4 w-4" /> {stats.streak} ngày
            </span>
            <span className="relative inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-amber-800" title="Điểm kinh nghiệm">
              <Star className="h-4 w-4" /> {stats.xp} XP
              {xpToast && (
                <span key={xpToast.key} className="absolute -top-5 right-1 animate-bounce text-xs text-emerald-600">
                  +{xpToast.amount}
                </span>
              )}
            </span>
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
            {unit.level} · {unit.theme_title_vi ?? unit.title_vi} · {words.length} từ
          </p>
          <h1 className="text-2xl font-bold text-slate-900">
            {unit.title_vi} <span className="font-normal text-slate-400">· {unit.title_en}</span>
          </h1>
          {unit.intro_vi && <p className="mt-1 max-w-3xl text-sm text-slate-600">{unit.intro_vi}</p>}
        </div>

        {!unit.authored && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Bài này <strong>đang được biên soạn</strong>: đã có từ vựng, câu ví dụ, trò chơi và link luyện nghe, nhưng
              chưa có hội thoại và nhiệm vụ nói. Bạn vẫn học được — hoặc thử các bài đã hoàn thiện trước.
            </span>
          </div>
        )}

        <div className="flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${(spokenIds.length / Math.max(words.length, 1)) * 100}%` }}
            />
          </div>
          <span className="text-xs font-semibold text-slate-600">
            Đã tự nói {spokenIds.length}/{words.length} từ
          </span>
        </div>
      </div>

      {/* Steps */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {STEPS.map((s) => {
          const isDone = completedSteps.includes(s.id);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => goToStep(s.id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition ${
                step === s.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : isDone
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : <span>{s.emoji}</span>}
              {s.id}. {s.label}
            </button>
          );
        })}
      </div>

      {step === 1 && (
        <StepShell
          title="Làm quen từ vựng"
          subtitle="Nghe, đọc câu ví dụ, đoán nghĩa trước rồi mới lật xem. Bấm 🔊 và nói to theo."
          next={() => goToStep(2, 1)}
          nextLabel="Chơi luyện nhanh ⚡"
        >
          <Vocabulary words={words} progress={progress} onSeen={(wid) => markWords([wid], "seen", false)} />
          {unit.extra_vocab && Object.keys(unit.extra_vocab).length > 0 && (
            <div className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600">
              <strong>Từ phụ trong hội thoại</strong> (không bắt buộc học):{" "}
              {Object.entries(unit.extra_vocab).map(([en, vi], i) => (
                <span key={en}>
                  {i > 0 && " · "}
                  <em>{en}</em> = {vi}
                </span>
              ))}
            </div>
          )}
        </StepShell>
      )}

      {step === 2 && (
        <StepShell
          title="Luyện nhanh"
          subtitle="Mỗi lượt đi qua tất cả các từ trong bài. Trả lời đúng liên tiếp để ăn combo 🔥"
        >
          <QuickGames
            unit={unit}
            onCorrect={(wid) => markWords([wid], "recognised", false)}
            onXp={gainXp}
            onFinish={() => goToStep(3, 2)}
          />
        </StepShell>
      )}

      {step === 3 && (
        <StepShell
          title="Hội thoại & đóng vai"
          subtitle="Nghe hiểu trước, sau đó vào vai một nhân vật và nói lời thoại của mình."
          next={() => goToStep(4, 3)}
          nextLabel="Sang nhiệm vụ nói 🎤"
        >
          {conversations.length > 0 ? (
            <DialoguePractice
              conversations={conversations}
              words={words}
              highlight={highlight}
              onWordsSpoken={(ids) => markWords(ids, "recalled", false)}
              onXp={gainXp}
            />
          ) : (
            <ShadowingFallback unit={unit} highlight={highlight} onRecorded={(r) => handleSaveRecording("Shadowing", r, false)} />
          )}
        </StepShell>
      )}

      {step === 4 && (
        <StepShell
          title="Nhiệm vụ nói: chuyện của chính bạn"
          subtitle="Đây là bước quan trọng nhất: dùng từ mới để nói về cuộc sống của bạn."
          next={() => goToStep(5, 4)}
          nextLabel="Ra thế giới thật 🌍"
        >
          {missions.length > 0 && (
            <SpeakingMissions
              missions={missions}
              words={words}
              usedIds={spokenIds}
              onRecorded={(label, res) => handleSaveRecording(label, res, true)}
            />
          )}
          <SixtySeconds
            unit={unit}
            spokenIds={spokenIds}
            onRecorded={(res) => handleSaveRecording("Final 60s Task", res, true)}
          />
        </StepShell>
      )}

      {step === 5 && (
        <StepShell
          title="Ra thế giới thật"
          subtitle="Gặp lại từ của bài trong video, bài đọc và giọng nói của người thật."
        >
          <RealWorld unitId={unit.id} resources={unit.resources} words={words} onXp={gainXp} />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 p-5 text-white">
            <div>
              <p className="text-lg font-bold">Hoàn thành bài học! 🎉</p>
              <p className="text-sm text-indigo-100">
                Bạn đã tự nói {spokenIds.length}/{words.length} từ. Quay lại vào ngày mai để ôn tập — từ được tính là
                “thuộc” khi bạn dùng nó ở 2 ngày khác nhau.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await goToStep(5, 5);
                  downloadUnitSubmissionZip(unit, recordings, spokenIds);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
              >
                <Download className="h-4 w-4" /> Tải bài làm (.zip)
              </button>
              <Link
                href="/review"
                className="rounded-xl border border-white/40 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"
              >
                Ôn tập
              </Link>
            </div>
          </div>
        </StepShell>
      )}

      {selected && (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl">
          <div className="min-w-0">
            <strong>{selected.lemma}</strong> <span className="font-mono text-xs text-indigo-300">{selected.ipa}</span>
            <div className="truncate text-slate-200">{selected.gloss_vi}</div>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <button
              type="button"
              onClick={() => speakEnglish(selected.lemma)}
              className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold"
            >
              Nghe
            </button>
            <button type="button" onClick={() => setSelectedWord(null)} className="rounded-lg px-2 py-1 text-xs text-slate-300">
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StepShell({
  title,
  subtitle,
  next,
  nextLabel,
  children,
}: {
  title: string;
  subtitle: string;
  next?: () => void;
  nextLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        <p className="text-sm text-slate-600">{subtitle}</p>
      </div>
      {children}
      {next && (
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={next}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            {nextLabel} →
          </button>
        </div>
      )}
    </section>
  );
}

function Vocabulary({
  words,
  progress,
  onSeen,
}: {
  words: WordItem[];
  progress: Record<string, WordProgress>;
  onSeen: (wordId: string) => void;
}) {
  const [mode, setMode] = useState<"cards" | "flash">("cards");
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [card, setCard] = useState(0);

  function reveal(wid: string) {
    setRevealed((r) => ({ ...r, [wid]: !r[wid] }));
    onSeen(wid);
  }

  return (
    <div className="space-y-3">
      <div className="flex rounded-xl border border-slate-200 bg-white p-1 w-fit">
        <button
          type="button"
          onClick={() => setMode("cards")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
            mode === "cards" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <List className="h-3.5 w-3.5" /> Tất cả
        </button>
        <button
          type="button"
          onClick={() => setMode("flash")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
            mode === "flash" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Layers className="h-3.5 w-3.5" /> Lật thẻ
        </button>
      </div>

      {mode === "cards" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {words.map((w) => (
            <WordCard key={w.id} w={w} shown={!!revealed[w.id]} onReveal={() => reveal(w.id)} state={progress[w.id]?.state} />
          ))}
        </div>
      ) : (
        words[card] && (
          <div className="mx-auto max-w-md space-y-3">
            <p className="text-center text-xs text-slate-500">
              Thẻ {card + 1}/{words.length} — đoán nghĩa trong đầu trước khi lật!
            </p>
            <WordCard
              w={words[card]}
              shown={!!revealed[words[card].id]}
              onReveal={() => reveal(words[card].id)}
              state={progress[words[card].id]?.state}
              big
            />
            <div className="flex justify-between">
              <button
                type="button"
                disabled={card === 0}
                onClick={() => setCard((c) => c - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Trước
              </button>
              <button
                type="button"
                disabled={card >= words.length - 1}
                onClick={() => {
                  setCard((c) => c + 1);
                  speakEnglish(words[card + 1].lemma);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold disabled:opacity-40"
              >
                Tiếp <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
}

const STATE_LABEL: Record<WordState, string> = {
  new: "mới",
  seen: "đã xem",
  recognised: "nhận ra",
  recalled: "đã nói",
  used: "đã thuộc ✓",
};

function WordCard({
  w,
  shown,
  onReveal,
  state,
  big,
}: {
  w: WordItem;
  shown: boolean;
  onReveal: () => void;
  state?: WordState;
  big?: boolean;
}) {
  const example = w.natural_example || w.example;
  return (
    <div className={`flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${big ? "p-6" : ""}`}>
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className={`font-bold text-slate-900 ${big ? "text-3xl" : "text-xl"}`}>{w.lemma}</span>
            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">{POS_VI[w.pos] ?? w.pos}</span>
            <div className="font-mono text-xs text-indigo-600">{w.ipa}</div>
          </div>
          <button
            type="button"
            onClick={() => speakEnglish(w.lemma)}
            className="rounded-full bg-indigo-50 p-2 text-indigo-700 hover:bg-indigo-100"
            aria-label={`Nghe ${w.lemma}`}
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        {example && (
          <button
            type="button"
            onClick={() => speakEnglish(example, 0.9)}
            className="block w-full rounded-lg bg-slate-50 p-2.5 text-left text-sm text-slate-800 hover:bg-indigo-50"
          >
            “{example}”
            {shown && w.example_vi && <span className="mt-1 block text-xs text-slate-500">{w.example_vi}</span>}
          </button>
        )}

        {shown && (
          <div className="space-y-1.5">
            <p className="font-semibold text-emerald-800">{w.gloss_vi}</p>
            {w.note_vi && <p className="rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs text-sky-900">💡 {w.note_vi}</p>}
            {w.chunks.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {w.chunks.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => speakEnglish(c)}
                    className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] text-amber-900 hover:bg-amber-100"
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
        <button
          type="button"
          onClick={onReveal}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
        >
          {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {shown ? "Ẩn nghĩa" : "Xem nghĩa & cách dùng"}
        </button>
        <span className="text-[10px] uppercase tracking-wide text-slate-400">{STATE_LABEL[state ?? "new"]}</span>
      </div>
    </div>
  );
}

function ShadowingFallback({
  unit,
  highlight,
  onRecorded,
}: {
  unit: UnitBundle;
  highlight: (t: string) => React.ReactNode;
  onRecorded: (res: { blob: Blob; transcript: string; matchedWordIds: string[] }) => void;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <p className="text-sm text-slate-600">
        Bài này chưa có hội thoại. Trong lúc chờ, hãy <strong>nhại theo (shadowing)</strong> các câu ví dụ: nghe 1 lần, rồi
        nói đè lên giọng máy, cố bắt đúng nhịp.
      </p>
      {unit.model_sentences.map((s, i) => (
        <div key={i} className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-4 py-2.5">
          <div className="text-sm text-slate-900">{highlight(s)}</div>
          <button
            type="button"
            onClick={() => speakEnglish(s, 0.9)}
            className="shrink-0 rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-100"
            aria-label="Nghe"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <VoiceRecorder label="Ghi âm khi nhại theo" targetWords={unit.word_details} onRecorded={onRecorded} />
    </div>
  );
}

function SixtySeconds({
  unit,
  spokenIds,
  onRecorded,
}: {
  unit: UnitBundle;
  spokenIds: string[];
  onRecorded: (res: { blob: Blob; transcript: string; matchedWordIds: string[] }) => void;
}) {
  const [countdown, setCountdown] = useState(60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    if (countdown <= 0) {
      setRunning(false);
      return;
    }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [running, countdown]);

  const speakable = unit.word_details.filter((w) => !w.dialogue_exempt);

  return (
    <div className="space-y-3 rounded-2xl border-2 border-dashed border-indigo-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold text-slate-900">🏁 Thử thách cuối: nói liên tục 60 giây</h3>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-sm font-bold ${
              countdown <= 10 && running ? "bg-rose-100 text-rose-700" : "bg-indigo-100 text-indigo-800"
            }`}
          >
            <Timer className="h-4 w-4" /> {countdown}s
          </span>
          <button
            type="button"
            onClick={() => {
              if (running) setRunning(false);
              else {
                if (countdown === 0) setCountdown(60);
                setRunning(true);
              }
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            {running ? "Tạm dừng" : "Bắt đầu đếm"}
          </button>
        </div>
      </div>
      <p className="text-sm text-slate-700">{unit.speaking_task}</p>
      <p className="text-xs text-slate-500">
        Mẹo 4-3-2: lần 1 nói thoải mái, lần 2 nói lại cùng nội dung nhanh hơn, lần 3 nhanh hơn nữa. Bạn sẽ thấy mình trôi
        chảy lên rõ rệt.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {speakable.map((w) => {
          const used = spokenIds.includes(w.id);
          return (
            <span
              key={w.id}
              title={w.gloss_vi}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                used ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
              }`}
            >
              {used && "✓ "}
              {w.lemma}
            </span>
          );
        })}
      </div>
      <VoiceRecorder label="Ghi âm bài nói 60 giây" targetWords={speakable} onRecorded={onRecorded} />
    </div>
  );
}
