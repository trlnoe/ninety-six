"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { stopAudio } from "@/lib/audio";

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

type RecognitionCtor = new () => RecognitionLike;

function getRecognition(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeechSupported(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => setOk(getRecognition() !== null), []);
  return ok;
}

interface SpeakButtonProps {
  /** Called once with the final transcript when the learner stops (or recognition ends). */
  onResult: (transcript: string) => void;
  label?: string;
  size?: "sm" | "md";
}

/**
 * Tap to speak, tap again to stop. On-device/browser speech recognition only:
 * nothing is recorded or sent by this component itself (Hard Rule 2).
 */
export function SpeakButton({ onResult, label = "Nói", size = "md" }: SpeakButtonProps) {
  const [listening, setListening] = useState(false);
  const [live, setLive] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<RecognitionLike | null>(null);
  const textRef = useRef("");
  const deliveredRef = useRef(false);

  useEffect(() => () => recRef.current?.stop(), []);

  function deliver() {
    if (deliveredRef.current) return;
    deliveredRef.current = true;
    setListening(false);
    onResult(textRef.current.trim());
  }

  function start() {
    const Ctor = getRecognition();
    if (!Ctor) {
      setError("Trình duyệt chưa hỗ trợ nhận giọng nói. Hãy dùng Chrome hoặc Edge.");
      return;
    }
    stopAudio(); // the mic must not pick up the app's own voice
    setError(null);
    setLive("");
    textRef.current = "";
    deliveredRef.current = false;
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      const text = Array.from(ev.results)
        .map((r) => r[0]?.transcript ?? "")
        .join(" ");
      textRef.current = text;
      setLive(text);
    };
    rec.onerror = (ev) => {
      if (ev.error === "not-allowed") setError("Bạn cần cho phép dùng micro trên trình duyệt.");
    };
    rec.onend = deliver;
    try {
      rec.start();
      recRef.current = rec;
      setListening(true);
    } catch {
      setError("Không bật được micro. Thử lại nhé.");
    }
  }

  function stop() {
    recRef.current?.stop();
    // Some browsers never fire onend after stop(); deliver anyway.
    setTimeout(deliver, 600);
  }

  const pad = size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-sm";
  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={listening ? stop : start}
        className={`inline-flex items-center gap-2 rounded-full font-semibold text-white shadow-sm transition ${pad} ${
          listening ? "animate-pulse bg-rose-600 hover:bg-rose-700" : "bg-indigo-600 hover:bg-indigo-700"
        }`}
      >
        {listening ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        {listening ? "Xong" : label}
      </button>
      {listening && live && <p className="text-xs italic text-slate-500">“{live}”</p>}
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}
