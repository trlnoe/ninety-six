"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Eye, EyeOff, Headphones, Lightbulb, Play, RotateCcw, Square, Theater, Volume2 } from "lucide-react";
import { SpeakButton, useSpeechSupported } from "./SpeakButton";
import { firstLetterHint, scoreSpoken, wordsHeard, type SpokenScore } from "@/lib/games";
import { speakAndWait, speakEnglish, speakSequence } from "@/lib/speech";
import type { Conversation, WordItem } from "@/lib/types";

interface DialoguePracticeProps {
  conversations: Conversation[];
  words: WordItem[];
  /** Renders a line with unit words highlighted/clickable. */
  highlight: (text: string) => ReactNode;
  /** Unit words the learner said while reading a scripted line (not self-made: no "used" credit). */
  onWordsSpoken: (wordIds: string[]) => void;
  onXp: (amount: number) => void;
}

const PASS = 70;

export function DialoguePractice({ conversations, words, highlight, onWordsSpoken, onXp }: DialoguePracticeProps) {
  const [convIdx, setConvIdx] = useState(0);
  const [mode, setMode] = useState<"listen" | "roleplay">("listen");
  const conv = conversations[convIdx];

  if (!conv) return null;
  const speakers = Array.from(new Set(conv.lines.map((l) => l.speaker)));

  return (
    <div className="space-y-4">
      {conversations.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {conversations.map((c, i) => (
            <button
              key={c.title}
              type="button"
              onClick={() => {
                setConvIdx(i);
                setMode("listen");
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                i === convIdx ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
              }`}
            >
              {i + 1}. {c.title}
            </button>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{conv.title}</h3>
            {conv.title_en && <p className="text-xs text-slate-400">{conv.title_en}</p>}
            {conv.situation_vi && <p className="mt-1 text-sm text-slate-600">🎬 {conv.situation_vi}</p>}
          </div>
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setMode("listen")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                mode === "listen" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"
              }`}
            >
              <Headphones className="h-3.5 w-3.5" /> Nghe & hiểu
            </button>
            <button
              type="button"
              onClick={() => setMode("roleplay")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                mode === "roleplay" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"
              }`}
            >
              <Theater className="h-3.5 w-3.5" /> Đóng vai
            </button>
          </div>
        </div>

        {mode === "listen" ? (
          <ListenMode key={convIdx} conv={conv} highlight={highlight} />
        ) : (
          <RoleplayMode
            key={`${convIdx}-rp`}
            conv={conv}
            speakers={speakers}
            words={words}
            onWordsSpoken={onWordsSpoken}
            onXp={onXp}
          />
        )}
      </div>
    </div>
  );
}

function ListenMode({ conv, highlight }: { conv: Conversation; highlight: (t: string) => ReactNode }) {
  const [showVi, setShowVi] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  const cancelRef = useRef<() => void>(() => {});

  useEffect(() => () => cancelRef.current(), []);

  function playAll() {
    cancelRef.current();
    cancelRef.current = speakSequence(
      conv.lines.map((l) => l.text),
      { onLine: setPlaying, onDone: () => setPlaying(null) },
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {playing === null ? (
          <button
            type="button"
            onClick={playAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Play className="h-3.5 w-3.5" /> Nghe cả đoạn
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              cancelRef.current();
              setPlaying(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
          >
            <Square className="h-3.5 w-3.5" /> Dừng
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowVi((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          {showVi ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {showVi ? "Ẩn tiếng Việt" : "Hiện tiếng Việt"}
        </button>
        <span className="text-xs text-slate-500">Mẹo: nghe 1 lần không nhìn chữ, đoán ý — rồi mới bật tiếng Việt.</span>
      </div>

      <div className="space-y-2">
        {conv.lines.map((ln, i) => (
          <div
            key={i}
            className={`flex items-start gap-3 rounded-xl p-3 transition ${
              playing === i ? "bg-indigo-50 ring-2 ring-indigo-300" : "bg-slate-50"
            }`}
          >
            <span className="mt-0.5 w-16 shrink-0 text-xs font-bold text-indigo-700">{ln.speaker}</span>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-[15px] leading-relaxed text-slate-900">{highlight(ln.text)}</div>
              {showVi && ln.vi && <div className="text-xs text-slate-500">{ln.vi}</div>}
            </div>
            <button
              type="button"
              onClick={() => speakEnglish(ln.text, 0.9)}
              className="shrink-0 rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-100"
              aria-label="Nghe câu này"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

interface RoleplayProps {
  conv: Conversation;
  speakers: string[];
  words: WordItem[];
  onWordsSpoken: (ids: string[]) => void;
  onXp: (n: number) => void;
}

function RoleplayMode({ conv, speakers, words, onWordsSpoken, onXp }: RoleplayProps) {
  const supported = useSpeechSupported();
  const [role, setRole] = useState<string | null>(null);
  const [pos, setPos] = useState(0);
  const [hintLevel, setHintLevel] = useState(0); // 0 = VI only, 1 = first letters, 2 = full text
  const [result, setResult] = useState<(SpokenScore & { heard: string }) | null>(null);
  const [scores, setScores] = useState<number[]>([]);
  const busy = useRef(false);

  const line = conv.lines[pos];
  const finished = role !== null && pos >= conv.lines.length;

  // Partner lines play automatically, then the scene moves on to the learner.
  useEffect(() => {
    if (!role || !line || line.speaker === role || busy.current) return;
    busy.current = true;
    speakAndWait(line.text, 0.92).then(() => {
      busy.current = false;
      setPos((p) => p + 1);
    });
  }, [role, line]);

  function handleSpoken(heard: string) {
    if (!line) return;
    const s = scoreSpoken(line.text, heard);
    setResult({ ...s, heard });
    if (s.score >= PASS) {
      onXp(hintLevel === 0 ? 20 : hintLevel === 1 ? 15 : 10);
      onWordsSpoken(wordsHeard(words, heard));
    }
  }

  function nextLine(score: number) {
    setScores((list) => [...list, score]);
    setResult(null);
    setHintLevel(0);
    setPos((p) => p + 1);
  }

  if (!role) {
    return (
      <div className="space-y-3 rounded-xl bg-indigo-50 p-4">
        <p className="text-sm font-semibold text-indigo-900">Bạn muốn vào vai ai?</p>
        <p className="text-xs text-indigo-800">
          Máy sẽ đọc lời nhân vật kia. Đến lượt bạn, bạn chỉ thấy nghĩa tiếng Việt — hãy nói câu tiếng Anh. Cần thì bấm
          “Gợi ý” (ít XP hơn một chút).
        </p>
        <div className="flex flex-wrap gap-2">
          {speakers.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setRole(s)}
              className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Vai {s}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (finished) {
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    return (
      <div className="space-y-3 rounded-xl bg-emerald-50 p-5 text-center">
        <p className="text-3xl">{avg >= 85 ? "🎉" : avg >= 60 ? "👏" : "💪"}</p>
        <p className="text-lg font-bold text-emerald-900">Hết cảnh! Điểm trung bình: {avg}%</p>
        <p className="text-sm text-emerald-800">
          {avg >= 85
            ? "Bạn nói trôi chảy rồi. Thử vai còn lại, hoặc tự đổi vài chi tiết trong câu thành chuyện của bạn!"
            : "Nghe lại phần “Nghe & hiểu”, rồi đóng vai lần nữa — lần 2 luôn dễ hơn nhiều."}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {speakers.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setRole(s);
                setPos(0);
                setScores([]);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Vai {s}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {conv.lines.slice(0, pos).map((ln, i) => (
        <div key={i} className={`flex gap-2 text-sm ${ln.speaker === role ? "justify-end" : ""}`}>
          <div
            className={`max-w-[85%] rounded-2xl px-3 py-2 ${
              ln.speaker === role ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-800"
            }`}
          >
            <span className="mr-1 text-[11px] font-bold opacity-70">{ln.speaker}</span>
            {ln.text}
          </div>
        </div>
      ))}

      {line && line.speaker !== role && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Volume2 className="h-4 w-4 animate-pulse" /> {line.speaker} đang nói…
        </div>
      )}

      {line && line.speaker === role && (
        <div className="space-y-3 rounded-2xl border-2 border-indigo-300 bg-indigo-50/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Lượt của bạn ({role})</p>
          <p className="text-base font-medium text-slate-900">🇻🇳 {line.vi}</p>
          {hintLevel >= 1 && (
            <p className="font-mono text-sm tracking-wide text-slate-600">
              {hintLevel === 1 ? firstLetterHint(line.text) : line.text}
            </p>
          )}

          {!result ? (
            <div className="flex flex-wrap items-start gap-2">
              {supported ? (
                <SpeakButton onResult={handleSpoken} label="Nói câu của bạn" />
              ) : (
                <button
                  type="button"
                  onClick={() => setResult({ score: 100, missing: [], heard: "" })}
                  className="rounded-full bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Mình đã nói xong (tự chấm)
                </button>
              )}
              {hintLevel < 2 && (
                <button
                  type="button"
                  onClick={() => setHintLevel((h) => h + 1)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <Lightbulb className="h-3.5 w-3.5" /> {hintLevel === 0 ? "Gợi ý chữ cái đầu" : "Xem cả câu"}
                </button>
              )}
              <button
                type="button"
                onClick={() => speakEnglish(line.text, 0.85)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <Volume2 className="h-3.5 w-3.5" /> Nghe mẫu
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {result.heard && (
                <p className="text-sm text-slate-600">
                  Máy nghe được: <span className="italic">“{result.heard}”</span>
                </p>
              )}
              <p className="text-sm">
                Câu mẫu: <span className="font-semibold text-slate-900">{line.text}</span>
              </p>
              <div
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${
                  result.score >= PASS ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"
                }`}
              >
                {result.score >= PASS ? `Tuyệt! ${result.score}% khớp` : `${result.score}% khớp — thử lại nhé!`}
                {result.missing.length > 0 && result.score < 100 && (
                  <span className="ml-2 font-normal">Thiếu: {result.missing.slice(0, 5).join(", ")}</span>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Nói lại
                </button>
                <button
                  type="button"
                  onClick={() => nextLine(result.score)}
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Câu tiếp →
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
