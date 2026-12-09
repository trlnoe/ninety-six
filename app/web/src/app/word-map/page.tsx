"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getAllWordProgress } from "@/lib/db";
import { speakEnglish } from "@/lib/speech";
import type { WordProgress, WordState } from "@/lib/types";

interface MapWord {
  id: string;
  lemma: string;
  pos: string;
  unit: string;
  level: "L1" | "L2" | "L3";
  ipa: string;
  gloss_vi: string;
}

const STATE_COLOR: Record<WordState, string> = {
  new: "bg-slate-200",
  seen: "bg-sky-300",
  recognised: "bg-amber-400",
  recalled: "bg-emerald-400",
  used: "bg-emerald-600",
};

export default function WordMapPage() {
  const [words, setWords] = useState<MapWord[]>([]);
  const [progress, setProgress] = useState<Record<string, WordProgress>>({});
  const [level, setLevel] = useState<"ALL" | "L1" | "L2" | "L3">("L1");
  const [selected, setSelected] = useState<MapWord | null>(null);

  useEffect(() => {
    fetch("/data/word_map.json")
      .then((r) => r.json())
      .then((d: MapWord[]) => setWords(d))
      .catch(() => {});
    getAllWordProgress().then(setProgress).catch(() => {});
  }, []);

  const visible = useMemo(() => {
    if (level === "ALL") return words;
    return words.filter((w) => w.level === level);
  }, [words, level]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bản đồ 5.062 từ vựng</h1>
          <p className="text-sm text-slate-600">
            Mỗi ô là 1 từ, xếp theo thứ tự bài học. Bấm vào ô để nghe phát âm và xem trạng thái.
          </p>
        </div>

        <div className="flex gap-1.5">
          {(["L1", "L2", "L3", "ALL"] as const).map((lv) => (
            <button
              key={lv}
              type="button"
              onClick={() => setLevel(lv)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                level === lv ? "bg-indigo-600 text-white" : "border border-slate-200 bg-white text-slate-600"
              }`}
            >
              {lv === "ALL" ? "Tất cả (5.062)" : lv}
            </button>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-slate-600">
        {[
          { st: "new" as WordState, label: "Mới" },
          { st: "seen" as WordState, label: "Đã gặp" },
          { st: "recognised" as WordState, label: "Nhận ra" },
          { st: "recalled" as WordState, label: "Nói có gợi ý" },
          { st: "used" as WordState, label: "Dùng tự do (≥2 ngày)" },
        ].map((item) => (
          <span key={item.st} className="inline-flex items-center gap-1.5">
            <span className={`h-3 w-3 rounded-sm ${STATE_COLOR[item.st]}`} />
            {item.label}
          </span>
        ))}
      </div>

      {selected && (
        <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 p-4">
          <div>
            <span className="font-bold text-slate-900">
              {selected.lemma}
            </span>{" "}
            <span className="text-xs text-slate-500">({selected.pos})</span>{" "}
            <span className="font-mono text-xs text-indigo-700">{selected.ipa}</span>
            <div className="text-sm text-slate-700">{selected.gloss_vi}</div>
            <Link href={`/unit/${selected.unit}`} className="text-xs font-semibold text-indigo-700 underline">
              Xem bài học có từ này
            </Link>
          </div>
          <button
            type="button"
            onClick={() => speakEnglish(selected.lemma)}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Nghe
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1">
          {visible.map((w) => {
            const st = progress[w.id]?.state ?? "new";
            return (
              <button
                key={w.id}
                type="button"
                title={`${w.lemma} (${w.ipa})`}
                onClick={() => {
                  setSelected(w);
                  speakEnglish(w.lemma);
                }}
                className={`h-3.5 w-3.5 rounded-[3px] transition hover:scale-125 ${STATE_COLOR[st]}`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
