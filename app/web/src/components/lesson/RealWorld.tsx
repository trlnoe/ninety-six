"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Circle,
  ExternalLink,
  Headphones,
  Mic2,
  Plus,
  Search,
  Trash2,
  Youtube,
} from "lucide-react";
import {
  addCustomResource,
  getCustomResources,
  getDoneResources,
  removeCustomResource,
  toggleDoneResource,
} from "@/lib/db";
import { youglishUrl } from "@/lib/games";
import { extractYouTubeId } from "@/lib/speech";
import type { ResourceItem, WordItem } from "@/lib/types";

const KIND_META: Record<ResourceItem["kind"], { label: string; icon: typeof BookOpen; color: string }> = {
  pronunciation: { label: "Nghe người thật nói", icon: Mic2, color: "text-violet-600 bg-violet-50" },
  video: { label: "Video", icon: Youtube, color: "text-rose-600 bg-rose-50" },
  search: { label: "Tự chọn video", icon: Search, color: "text-rose-600 bg-rose-50" },
  article: { label: "Bài đọc", icon: BookOpen, color: "text-sky-600 bg-sky-50" },
  podcast: { label: "Podcast", icon: Headphones, color: "text-amber-600 bg-amber-50" },
};

interface RealWorldProps {
  unitId: string;
  resources: ResourceItem[];
  words: WordItem[];
  onXp: (amount: number) => void;
}

export function RealWorld({ unitId, resources, words, onXp }: RealWorldProps) {
  const [custom, setCustom] = useState<ResourceItem[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    getCustomResources(unitId).then(setCustom).catch(() => {});
    getDoneResources(unitId).then(setDone).catch(() => {});
  }, [unitId]);

  async function toggle(r: ResourceItem) {
    const wasDone = done.includes(r.url);
    setDone(await toggleDoneResource(unitId, r.url));
    if (!wasDone) onXp(15);
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim() || !title.trim()) return;
    const kind: ResourceItem["kind"] = extractYouTubeId(url.trim()) ? "video" : "article";
    setCustom(
      await addCustomResource(unitId, {
        url: url.trim(),
        title: title.trim(),
        kind,
        source: kind === "video" ? "YouTube" : "Link",
        task_vi: note.trim() || undefined,
      }),
    );
    setUrl("");
    setTitle("");
    setNote("");
  }

  const all = [...resources, ...custom.map((c) => ({ ...c, isCustom: true }))];
  const speakable = words.filter((w) => !w.dialogue_exempt);

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-sky-50 p-4 text-sm text-sky-900">
        <strong>Cách dùng:</strong> đừng chỉ “xem cho biết”. Mỗi tài liệu có một <strong>nhiệm vụ</strong> nhỏ — làm xong
        thì tích ✓. Khi gặp lại từ của bài trong video/bài đọc thật, não bạn sẽ nhớ từ đó lâu hơn rất nhiều.
      </div>

      <div className="space-y-3">
        {all.map((r) => {
          const meta = KIND_META[r.kind] ?? KIND_META.article;
          const Icon = meta.icon;
          const isDone = done.includes(r.url);
          const ytId = extractYouTubeId(r.url);
          return (
            <div
              key={r.url}
              className={`rounded-2xl border p-4 transition ${isDone ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 bg-white"}`}
            >
              <div className="flex items-start gap-3">
                <span className={`rounded-xl p-2 ${meta.color}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{meta.label}</span>
                    <span className="text-[11px] text-slate-400">· {r.source}</span>
                    {r.isCustom && <span className="text-[11px] text-indigo-500">· bạn đã thêm</span>}
                  </div>
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-slate-900 hover:text-indigo-700"
                  >
                    {r.title} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  {(r.task_vi || r.note) && (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
                      🎯 <strong>Nhiệm vụ:</strong> {r.task_vi || r.note}
                    </p>
                  )}
                  {ytId && (
                    <div className="aspect-video w-full max-w-xl overflow-hidden rounded-lg border border-slate-200">
                      <iframe
                        className="h-full w-full"
                        src={`https://www.youtube-nocookie.com/embed/${ytId}`}
                        title={r.title}
                        loading="lazy"
                        allowFullScreen
                      />
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <button
                    type="button"
                    onClick={() => toggle(r)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                      isDone ? "bg-emerald-500 text-white" : "border border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {isDone ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                    {isDone ? "Đã làm" : "Làm xong +15 XP"}
                  </button>
                  {r.isCustom && (
                    <button
                      type="button"
                      onClick={async () => setCustom(await removeCustomResource(unitId, r.url))}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Xoá tài nguyên tự thêm"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-violet-200 bg-violet-50/50 p-4 space-y-3">
        <div>
          <h3 className="font-bold text-slate-900">Nghe người Mỹ thật nói từng từ</h3>
          <p className="text-xs text-slate-600">
            Mỗi link mở YouGlish: hàng trăm đoạn video thật có chứa từ đó. Nghe 3 câu, nhại lại 1 câu bạn thích nhất.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {speakable.map((w) => (
            <a
              key={w.id}
              href={youglishUrl(w.lemma)}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100"
            >
              {w.lemma}
            </a>
          ))}
        </div>
      </div>

      <form onSubmit={add} className="rounded-2xl border border-dashed border-slate-300 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Plus className="h-4 w-4" /> Bạn tìm được video/bài đọc hay? Lưu vào bài này
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tiêu đề"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Nhiệm vụ cho bản thân (vd: nghe đoạn 1:20–2:45, nhại lại 3 câu có từ 'get')"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
        />
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Lưu (chỉ trong trình duyệt của bạn)
        </button>
      </form>
    </div>
  );
}
