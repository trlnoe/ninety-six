"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Search } from "lucide-react";
import { getGameWordIds, tickWords, untickWords } from "@/lib/db";
import type { MapWord, UnitSummary } from "@/lib/types";
import { searchWords } from "@/lib/wordSearch";

type Level = UnitSummary["level"];
const LEVELS: Level[] = ["L1", "L2", "L3"];
const MAX_RESULTS = 60;

export default function TickWordsPage() {
  const [units, setUnits] = useState<UnitSummary[]>([]);
  const [words, setWords] = useState<MapWord[]>([]);
  const [ticked, setTicked] = useState<Set<string> | null>(null);
  const [level, setLevel] = useState<Level>("L1");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  /** The last whole lesson tapped, so that a mistaken tap can be taken back. */
  const [lastLesson, setLastLesson] = useState<{ title: string; ids: string[]; on: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/data/index.json").then((r) => r.json()),
      fetch("/data/word_map.json").then((r) => r.json()),
      getGameWordIds(),
    ])
      .then(([index, map, ids]: [{ units: UnitSummary[] }, MapWord[], Set<string>]) => {
        setUnits(index.units);
        setWords(map);
        setTicked(ids);
      })
      .catch(() => setError("Không tải được danh sách từ. Bạn hãy tải lại trang."));
  }, []);

  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const unitTitle = useMemo(() => new Map(units.map((u) => [u.id, u.title_vi])), [units]);
  const results = useMemo(() => searchWords(words, query), [words, query]);

  async function setTicks(ids: string[], on: boolean) {
    setError(null);
    setLastLesson(null);
    // Show it at once: a quick second tap must see the first one's result.
    setTicked((now) => {
      const next = new Set(now);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
    try {
      await (on ? tickWords(ids) : untickWords(ids));
    } catch {
      setError("Không lưu được. Bạn hãy thử lại.");
      getGameWordIds().then(setTicked).catch(() => {});
    }
  }

  function tapLesson(u: UnitSummary, on: boolean) {
    const ids = u.word_ids.filter((id) => ticked?.has(id) !== on);
    void setTicks(ids, on);
    setLastLesson({ title: u.title_vi, ids, on });
  }

  const wordBox = (w: MapWord, where?: string) => (
    <label
      key={w.id}
      className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 hover:border-indigo-300"
    >
      <input
        type="checkbox"
        checked={ticked?.has(w.id) ?? false}
        onChange={(e) => setTicks([w.id], e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-indigo-600"
      />
      <span className="min-w-0">
        <span className="font-semibold text-slate-900">{w.lemma}</span>{" "}
        <span className="text-xs text-slate-500">({w.pos})</span>
        <span className="block text-sm text-slate-600">{w.gloss_vi}</span>
        {where && <span className="block text-xs text-slate-500">Bài: {where}</span>}
      </span>
    </label>
  );

  return (
    <div className="space-y-5">
      <div>
        <Link href="/games" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-700">
          <ArrowLeft className="h-4 w-4" /> Trò chơi
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Đánh dấu từ đã gặp</h1>
        <p className="text-sm text-slate-600">
          Trò chơi và phần ôn tập sẽ dùng những từ bạn đánh dấu. Riêng từ tục thì không bao giờ có trong trò chơi. Bỏ đánh dấu chỉ đưa từ ra khỏi trò chơi, tiến độ
          của bạn vẫn còn nguyên.
        </p>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Tìm từ tiếng Anh hoặc tiếng Việt"
          placeholder="Tìm từ tiếng Anh hoặc tiếng Việt"
          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-base outline-none focus:border-indigo-500"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-2 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {!ticked && !error && <p className="text-sm text-slate-500">Đang tải danh sách từ...</p>}

      {ticked && query.trim() && (
        <section className="space-y-3">
          <p role="status" className="text-sm text-slate-600">
            {results.length === 0
              ? "Không tìm thấy từ nào."
              : results.length > MAX_RESULTS
                ? `Tìm thấy ${results.length} từ, hiện ${MAX_RESULTS} từ khớp nhất.`
                : `Tìm thấy ${results.length} từ.`}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {results.slice(0, MAX_RESULTS).map((w) => wordBox(w, unitTitle.get(w.unit)))}
          </div>
        </section>
      )}

      {ticked && !query.trim() && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex gap-1.5">
              {LEVELS.map((lv) => (
                <button
                  key={lv}
                  type="button"
                  aria-pressed={level === lv}
                  onClick={() => setLevel(lv)}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                    level === lv ? "bg-indigo-600 text-white" : "border border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {lv}
                </button>
              ))}
            </div>
            <span className="text-sm text-slate-600">
              Đã đánh dấu <b className="text-slate-900">{ticked.size}</b> từ
            </span>
          </div>

          <ul className="space-y-2">
            {units
              .filter((u) => u.level === level)
              .map((u) => {
                const inGames = u.word_ids.filter((id) => ticked.has(id));
                const all = inGames.length === u.word_ids.length;
                const isOpen = open === u.id;
                return (
                  <li key={u.id} className="rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex items-stretch">
                      <label className="flex cursor-pointer items-center px-4">
                        <LessonBox
                          label={`Đã gặp cả bài ${u.title_vi}`}
                          checked={all}
                          some={inGames.length > 0 && !all}
                          onChange={() => tapLesson(u, !all)}
                        />
                      </label>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : u.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 text-left"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-slate-900">{u.title_vi}</span>
                          <span className="block text-xs text-slate-500">{u.title_en}</span>
                        </span>
                        <span className="shrink-0 text-sm tabular-nums text-slate-600">
                          {inGames.length}/{u.word_ids.length} từ
                        </span>
                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-slate-400 transition ${isOpen ? "rotate-180" : ""}`}
                        />
                      </button>
                    </div>
                    {isOpen && (
                      <div className="grid gap-2 border-t border-slate-100 bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-3">
                        {u.word_ids.map((id) => byId.get(id)).map((w) => w && wordBox(w))}
                      </div>
                    )}
                  </li>
                );
              })}
          </ul>
        </section>
      )}

      {lastLesson && (
        <div className="sticky bottom-4 z-20 flex items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">
          <span role="status">
            {lastLesson.on ? "Đã đánh dấu" : "Đã bỏ đánh dấu"} {lastLesson.ids.length} từ của bài {lastLesson.title}.
          </span>
          <button
            type="button"
            onClick={() => setTicks(lastLesson.ids, !lastLesson.on)}
            className="shrink-0 rounded-lg px-3 py-1.5 font-semibold text-amber-300 hover:bg-white/10"
          >
            Hoàn tác
          </button>
        </div>
      )}
    </div>
  );
}

/** A checkbox that shows a dash when only some of the lesson's words are ticked. */
function LessonBox(props: { label: string; checked: boolean; some: boolean; onChange: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = props.some;
  }, [props.some]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={props.label}
      checked={props.checked}
      onChange={props.onChange}
      className="h-6 w-6 accent-indigo-600"
    />
  );
}
