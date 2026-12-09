"use client";

import { useState } from "react";
import { CheckCircle2, Eye, Target, Volume2 } from "lucide-react";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { speakEnglish } from "@/lib/speech";
import type { Mission, WordItem } from "@/lib/types";

interface SpeakingMissionsProps {
  missions: Mission[];
  words: WordItem[];
  /** Word ids the learner has already produced in a self-made sentence. */
  usedIds: string[];
  onRecorded: (label: string, res: { blob: Blob; transcript: string; matchedWordIds: string[] }) => void;
}

export function SpeakingMissions({ missions, words, usedIds, onRecorded }: SpeakingMissionsProps) {
  const [open, setOpen] = useState(0);
  const [showSample, setShowSample] = useState<Record<number, boolean>>({});
  const byId = new Map(words.map((w) => [w.id, w]));

  return (
    <div className="space-y-3">
      {missions.map((m, i) => {
        const targets = m.targets.map((id) => byId.get(id)).filter((w): w is WordItem => !!w);
        const hit = targets.filter((w) => usedIds.includes(w.id)).length;
        const complete = targets.length > 0 && hit >= Math.min(2, targets.length);
        const isOpen = open === i;
        return (
          <div
            key={i}
            className={`rounded-2xl border bg-white transition ${isOpen ? "border-indigo-300 shadow-sm" : "border-slate-200"}`}
          >
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="flex w-full items-start justify-between gap-3 p-4 text-left"
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    complete ? "bg-emerald-500 text-white" : "bg-indigo-100 text-indigo-700"
                  }`}
                >
                  {complete ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                </span>
                <div>
                  <p className="font-semibold text-slate-900">{m.prompt_vi}</p>
                  {isOpen && <p className="mt-0.5 text-sm text-slate-500">{m.prompt_en}</p>}
                </div>
              </div>
              <span className="shrink-0 text-xs font-semibold text-slate-400">
                {hit}/{targets.length} từ
              </span>
            </button>

            {isOpen && (
              <div className="space-y-3 border-t border-slate-100 p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Target className="h-4 w-4 text-indigo-500" />
                  <span className="text-xs font-medium text-slate-500">Cố dùng:</span>
                  {targets.map((w) => {
                    const used = usedIds.includes(w.id);
                    return (
                      <span
                        key={w.id}
                        title={w.gloss_vi}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          used ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {used && "✓ "}
                        {w.lemma}
                      </span>
                    );
                  })}
                </div>

                <p className="text-xs text-slate-500">
                  Nói về <strong>chính bạn</strong> — câu đơn giản cũng được. Nói sai không sao, quan trọng là nói ra! Mỗi từ
                  bạn tự dùng trong câu của mình ở <strong>2 ngày khác nhau</strong> sẽ được tính là “đã thuộc”.
                </p>

                <VoiceRecorder
                  label={`Nhiệm vụ ${i + 1}`}
                  targetWords={targets}
                  onRecorded={(res) => onRecorded(`Mission ${i + 1}`, res)}
                />

                <div>
                  {!showSample[i] ? (
                    <button
                      type="button"
                      onClick={() => setShowSample((s) => ({ ...s, [i]: true }))}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <Eye className="h-3.5 w-3.5" /> Bí quá? Xem câu trả lời mẫu (nên thử nói trước!)
                    </button>
                  ) : (
                    <div className="flex items-start justify-between gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                      <span>💡 {m.sample}</span>
                      <button
                        type="button"
                        onClick={() => speakEnglish(m.sample, 0.9)}
                        className="shrink-0 text-amber-700"
                        aria-label="Nghe câu mẫu"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {i < missions.length - 1 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setOpen(i + 1)}
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Nhiệm vụ tiếp →
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
