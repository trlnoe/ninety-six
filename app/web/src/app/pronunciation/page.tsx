"use client";

import { useEffect, useState } from "react";
import { Volume2, Mic } from "lucide-react";
import { speakEnglish } from "@/lib/speech";

interface PhonemeEntry {
  arpabet: string;
  ipa: string;
  word_ids: string[];
}

interface MinimalPair {
  a: { id: string; lemma: string; ipa: string };
  b: { id: string; lemma: string; ipa: string };
  contrast: [string, string];
}

const VIETNAMESE_HARD_SOUNDS = [
  { arp: "TH", tip: "Đặt đầu lưỡi nhẹ giữa hai hàm răng, thổi hơi ra (think, thank)." },
  { arp: "DH", tip: "Như /θ/ nhưng rung dây thanh quản (this, that, the)." },
  { arp: "AE", tip: "Mở miệng rộng hơn /e/, hạ hàm dưới (bad, man, cat)." },
  { arp: "SH", tip: "Chu môi nhẹ, đẩy hơi mạnh và dài (she, ship, wish)." },
  { arp: "Z", tip: "Đặt lưỡi như /s/ nhưng rung cổ họng rõ, nhất là ở cuối từ (is, dogs)." },
  { arp: "V", tip: "Răng trên chạm nhẹ môi dưới và rung cổ họng (very, love)." },
];

export default function PronunciationPage() {
  const [phonemes, setPhonemes] = useState<Record<string, PhonemeEntry>>({});
  const [pairs, setPairs] = useState<MinimalPair[]>([]);
  const [selectedArp, setSelectedArp] = useState<string>("TH");

  useEffect(() => {
    fetch("/data/phonemes.json")
      .then((r) => r.json())
      .then((d: { phonemes: Record<string, PhonemeEntry>; minimal_pairs: MinimalPair[] }) => {
        setPhonemes(d.phonemes);
        setPairs(d.minimal_pairs);
      })
      .catch(() => {});
  }, []);

  const current = phonemes[selectedArp];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Luyện phát âm chuẩn IPA (General American)</h1>
        <p className="mt-1 text-sm text-slate-600">
          Mỗi âm được dạy bằng chính các từ phổ biến nhất trong danh sách 5.000 từ. Ưu tiên các âm người Việt hay nhầm.
        </p>
      </div>

      {/* Hard sounds for Vietnamese */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-800">Âm khó với người Việt (học trước)</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {VIETNAMESE_HARD_SOUNDS.map((item) => {
            const ph = phonemes[item.arp];
            return (
              <button
                key={item.arp}
                type="button"
                onClick={() => setSelectedArp(item.arp)}
                className={`rounded-xl border p-4 text-left transition ${
                  selectedArp === item.arp
                    ? "border-indigo-500 bg-indigo-50/70"
                    : "border-slate-200 bg-white hover:border-indigo-300"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xl font-bold font-mono text-indigo-700">/{ph?.ipa ?? item.arp}/</span>
                  <span className="text-xs font-mono text-slate-400">{item.arp}</span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">{item.tip}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Full IPA Chart */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-800">Bảng IPA tương tác ({Object.keys(phonemes).length} âm)</h2>
        <div className="flex flex-wrap gap-2">
          {Object.values(phonemes).map((p) => (
            <button
              key={p.arpabet}
              type="button"
              onClick={() => setSelectedArp(p.arpabet)}
              className={`rounded-lg border px-3 py-2 font-mono text-sm font-semibold transition ${
                selectedArp === p.arpabet
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-white text-slate-800 hover:bg-slate-100"
              }`}
            >
              /{p.ipa}/
            </button>
          ))}
        </div>

        {current && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-100 font-mono text-xl font-bold text-indigo-700">
                /{current.ipa}/
              </span>
              <div>
                <h3 className="font-bold text-slate-900">Âm /{current.ipa}/ (ARPAbet: {current.arpabet})</h3>
                <p className="text-xs text-slate-500">Các từ phổ biến nhất chứa âm này — bấm để nghe:</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {current.word_ids.map((wid) => {
                const lemma = wid.split("|")[0];
                return (
                  <button
                    key={wid}
                    type="button"
                    onClick={() => speakEnglish(lemma)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-indigo-50"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-indigo-600" />
                    {lemma}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Minimal pairs */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Mic className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-800">Cặp âm tối thiểu (Minimal Pairs)</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {pairs.slice(0, 24).map((pair, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-2 text-[11px] font-mono text-slate-400">
                /{pair.contrast[0]}/ vs /{pair.contrast[1]}/
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => speakEnglish(pair.a.lemma)}
                  className="rounded-lg bg-slate-50 p-2 text-left hover:bg-indigo-50"
                >
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    {pair.a.lemma} <Volume2 className="h-3.5 w-3.5 text-indigo-600" />
                  </div>
                  <div className="text-xs font-mono text-slate-500">{pair.a.ipa}</div>
                </button>
                <button
                  type="button"
                  onClick={() => speakEnglish(pair.b.lemma)}
                  className="rounded-lg bg-slate-50 p-2 text-left hover:bg-indigo-50"
                >
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    {pair.b.lemma} <Volume2 className="h-3.5 w-3.5 text-indigo-600" />
                  </div>
                  <div className="text-xs font-mono text-slate-500">{pair.b.ipa}</div>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
