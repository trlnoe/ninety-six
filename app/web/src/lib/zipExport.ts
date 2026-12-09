import JSZip from "jszip";
import type { RecordingEntry, UnitBundle } from "./types";

export async function downloadUnitSubmissionZip(
  unit: UnitBundle,
  recordings: RecordingEntry[],
  matchedWordIds: string[]
): Promise<void> {
  const zip = new JSZip();

  const result = {
    unitId: unit.id,
    titleEn: unit.title_en,
    titleVi: unit.title_vi,
    exportedAt: new Date().toISOString(),
    totalWords: unit.words.length,
    spokenWordIds: matchedWordIds,
    recordingsCount: recordings.length,
    recordings: recordings.map((r, idx) => ({
      file: `recording-${idx + 1}.webm`,
      label: r.label,
      createdAt: r.createdAt,
      transcript: r.transcript,
      matchedWordIds: r.matchedWordIds,
    })),
  };

  zip.file("result.json", JSON.stringify(result, null, 2));

  recordings.forEach((rec, idx) => {
    zip.file(`recording-${idx + 1}.webm`, rec.blob);
  });

  const html = `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8"><title>Ninety-Six Report — ${unit.title_en}</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:2rem auto;padding:0 1rem;line-height:1.5}
.badge{display:inline-block;padding:2px 8px;border-radius:99px;background:#e0f2fe;color:#0369a1;font-size:12px}</style>
</head>
<body>
<h1>${unit.title_vi} (${unit.title_en})</h1>
<p><span class="badge">${unit.id}</span> · Xuất lúc ${new Date().toLocaleString("vi-VN")}</p>
<p><strong>Từ đã nói được:</strong> ${matchedWordIds.length} / ${unit.words.length}</p>
<ul>${matchedWordIds.map((id) => `<li>${id}</li>`).join("")}</ul>
<h2>Bản ghi âm (${recordings.length})</h2>
<ul>${recordings.map((r, i) => `<li><strong>#${i + 1} ${r.label}</strong>: ${r.transcript || "(không có transcript)"}</li>`).join("")}</ul>
</body></html>`;

  zip.file("report.html", html);

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${unit.id}-bai-lam.zip`;
  a.click();
  URL.revokeObjectURL(url);
}
