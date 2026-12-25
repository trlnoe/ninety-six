"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Upload, Search, Sparkles, BookOpen, Volume2, Link2, ArrowRight } from "lucide-react";
import {
  ProgressFileError,
  exportProgressJson,
  getAllUnitProgress,
  getAllWordProgress,
  getLastActiveUnitId,
  importProgressJson,
} from "@/lib/db";
import { today } from "@/lib/day";
import type { UnitProgress, UnitSummary, WordProgress } from "@/lib/types";
import { isMet } from "@/lib/wordState";

export default function HomePage() {
  const [units, setUnits] = useState<UnitSummary[]>([]);
  const [totalWords, setTotalWords] = useState(5062);
  const [progress, setProgress] = useState<Record<string, WordProgress>>({});
  const [unitProgress, setUnitProgress] = useState<Record<string, UnitProgress>>({});
  const [lastUnitId, setLastUnitId] = useState<string | null>(null);
  const [onlyAuthored, setOnlyAuthored] = useState(false);
  const [levelFilter, setLevelFilter] = useState<"ALL" | "L1" | "L2" | "L3">("L1");
  const [query, setQuery] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/data/index.json")
      .then((r) => r.json())
      .then((d: { units: UnitSummary[]; total_words: number }) => {
        setUnits(d.units);
        setTotalWords(d.total_words);
      })
      .catch(() => {});

    getAllWordProgress().then(setProgress).catch(() => {});
    getAllUnitProgress().then(setUnitProgress).catch(() => {});
    getLastActiveUnitId().then(setLastUnitId).catch(() => {});
  }, []);

  const stats = useMemo(() => {
    const values = Object.values(progress);
    const seen = values.filter(isMet).length;
    const spoken = values.filter((v) => v.state === "recalled" || v.state === "used").length;
    const used = values.filter((v) => v.state === "used").length;
    return { seen, spoken, used };
  }, [progress]);

  const filteredUnits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return units.filter((u) => {
      if (levelFilter !== "ALL" && u.level !== levelFilter) return false;
      if (onlyAuthored && !u.authored) return false;
      if (!q) return true;
      return (
        u.title_en.toLowerCase().includes(q) ||
        u.title_vi.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        u.word_ids.some((wid) => wid.toLowerCase().includes(q))
      );
    });
  }, [units, levelFilter, query, onlyAuthored]);

  async function handleExportProgress() {
    const json = await exportProgressJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ninety-six-progress-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setImportError(null);
    setStatusMsg("Đã xuất tiến độ (progress.json). Hãy lưu lại để sao lưu hoặc chuyển máy.");
  }

  async function handleImportProgress(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ""; // so choosing the same file again still works
    setStatusMsg(null);
    setImportError(null);
    let count: number;
    try {
      count = await importProgressJson(await file.text());
    } catch (err) {
      setImportError(
        err instanceof ProgressFileError
          ? "File này bị hỏng hoặc không phải file tiến độ của Ninety-Six. Tiến độ trên máy vẫn giữ nguyên, bạn hãy chọn file khác."
          : "Không nhập được file. Tiến độ trên máy vẫn giữ nguyên, bạn hãy thử lại."
      );
      return;
    }
    setProgress(await getAllWordProgress());
    setUnitProgress(await getAllUnitProgress());
    setLastUnitId(await getLastActiveUnitId());
    setStatusMsg(`Đã gộp tiến độ của ${count} từ vào máy này. Chỗ nào máy này tốt hơn thì được giữ nguyên.`);
  }

  const lastUnit = lastUnitId ? units.find((u) => u.id === lastUnitId) : null;
  const lastUnitState = lastUnitId ? unitProgress[lastUnitId] : null;

  return (
    <div className="space-y-6">
      {/* Hero + Learner Stats */}
      <section className="rounded-2xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 p-6 text-white shadow-lg">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
              <Sparkles className="h-3.5 w-3.5" />
              Mở · Không cần đăng nhập · Lưu trên trình duyệt
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              5.000 từ phổ biến nhất · Nói được 96% tiếng Anh giao tiếp
            </h1>
            <p className="text-sm text-indigo-100">
              Học theo cụm chủ đề, luyện phát âm IPA Anh–Mỹ, phản xạ nói 6 bước và tự thêm tài nguyên
              YouTube / bài đọc vào từng bài học.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur">
              <div className="text-2xl font-bold">{stats.seen}</div>
              <div className="text-[11px] text-indigo-100">Đã gặp / {totalWords}</div>
            </div>
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur">
              <div className="text-2xl font-bold">{stats.spoken}</div>
              <div className="text-[11px] text-indigo-100">Đã nói được</div>
            </div>
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur">
              <div className="text-2xl font-bold">{stats.used}</div>
              <div className="text-[11px] text-indigo-100">Thuộc (≥2 ngày)</div>
            </div>
          </div>
        </div>

        {/* Backup controls */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/15 pt-4 text-xs">
          <button
            type="button"
            onClick={handleExportProgress}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 font-medium hover:bg-white/25"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất tiến độ (progress.json)
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 font-medium hover:bg-white/25">
            <Upload className="h-3.5 w-3.5" />
            Nhập tiến độ
            <input type="file" accept=".json" className="hidden" onChange={handleImportProgress} />
          </label>
          {statusMsg && <span role="status" className="ml-2 text-emerald-200">{statusMsg}</span>}
          {importError && <span role="alert" className="ml-2 font-semibold text-amber-200">{importError}</span>}
        </div>
      </section>

      {/* Resume learning banner */}
      {lastUnit && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-5 py-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
              Học tiếp bài đang dở
            </div>
            <div className="text-base font-bold text-slate-900">
              {lastUnit.title_vi} <span className="font-normal text-slate-500">· {lastUnit.title_en}</span>
            </div>
            <div className="text-xs text-slate-600">
              Đang dừng ở Bước {Math.min(lastUnitState?.currentStep ?? 1, 5)}/5 · Hoàn thành{" "}
              {Math.min(lastUnitState?.completedSteps?.length ?? 0, 5)}/5 bước
            </div>
          </div>
          <Link
            href={`/unit/${lastUnit.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            Tiếp tục ngay <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      )}

      {/* Filters & Search */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "L1", label: "L1 · Sống sót (1–1.000)" },
            { id: "L2", label: "L2 · Tự tin (1.001–2.500)" },
            { id: "L3", label: "L3 · Tinh tế (2.501–5.062)" },
            { id: "ALL", label: "Tất cả" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLevelFilter(tab.id as "ALL" | "L1" | "L2" | "L3")}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                levelFilter === tab.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOnlyAuthored((v) => !v)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              onlyAuthored
                ? "bg-amber-500 text-white shadow-sm"
                : "bg-white text-amber-700 border border-amber-200 hover:bg-amber-50"
            }`}
          >
            ✨ Bài hoàn chỉnh ({units.filter((u) => u.authored).length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm từ (vd: eat, decision) hoặc bài..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500"
          />
        </div>
      </section>

      {/* Units Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredUnits.map((u) => {
          const spokenInUnit = u.word_ids.filter((wid) => {
            const st = progress[wid]?.state;
            return st === "recalled" || st === "used";
          }).length;
          const pct = u.word_count > 0 ? Math.round((spokenInUnit / u.word_count) * 100) : 0;
          const uProg = unitProgress[u.id];
          const doneSteps = uProg?.completedSteps?.length ?? 0;

          return (
            <Link
              key={u.id}
              href={`/unit/${u.id}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                      {u.level}
                    </span>
                    {u.authored ? (
                      <span className="rounded-md bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                        ✨ Hoàn chỉnh
                      </span>
                    ) : (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-500">Đang biên soạn</span>
                    )}
                    {uProg && (
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                        {Math.min(doneSteps, 5)}/5 bước
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-slate-400">{u.id}</span>
                </div>
                <h2 className="mt-2.5 text-lg font-bold text-slate-900 group-hover:text-indigo-700">
                  {u.title_vi}
                </h2>
                <p className="text-sm text-slate-500">
                  {u.title_en}
                  {u.authored && u.theme_title_vi && <span className="text-slate-400"> · {u.theme_title_vi}</span>}
                </p>
              </div>

              <div className="mt-4 space-y-2.5">
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <BookOpen className="h-3.5 w-3.5" /> {u.word_count} từ
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Volume2 className="h-3.5 w-3.5" /> {u.drill_count} bài nói
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Link2 className="h-3.5 w-3.5" /> {u.resource_count} nguồn
                  </span>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-slate-500">
                    <span>Đã nói được</span>
                    <span>
                      {spokenInUnit}/{u.word_count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </section>

      {units.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải danh sách bài học...
        </div>
      )}
    </div>
  );
}
