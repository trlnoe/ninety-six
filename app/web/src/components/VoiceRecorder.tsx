"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Play, CheckCircle2 } from "lucide-react";
import { extractMatchedWordIds } from "@/lib/speech";
import { stopAudio } from "@/lib/audio";
import type { WordItem } from "@/lib/types";

interface VoiceRecorderProps {
  label: string;
  targetWords: WordItem[];
  onRecorded?: (result: { blob: Blob; transcript: string; matchedWordIds: string[] }) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

export function VoiceRecorder({ label, targetWords, onRecorded }: VoiceRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recogRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef("");

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  async function startRecording() {
    stopAudio();
    setError(null);
    setSeconds(0);
    setTranscript("");
    transcriptRef.current = "";
    setMatchedIds([]);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        const finalText = transcriptRef.current;
        const hits = extractMatchedWordIds(finalText, targetWords);
        setMatchedIds(hits);
        onRecorded?.({ blob, transcript: finalText, matchedWordIds: hits });
      };

      // Optional Web Speech API live transcript
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
      if (SpeechRec) {
        const recog = new SpeechRec();
        recog.lang = "en-US";
        recog.continuous = true;
        recog.interimResults = true;
        recog.onresult = (ev) => {
          const text = Array.from(ev.results)
            .map((r) => r[0]?.transcript ?? "")
            .join(" ")
            .trim();
          transcriptRef.current = text;
          setTranscript(text);
          setMatchedIds(extractMatchedWordIds(text, targetWords));
        };
        try {
          recog.start();
          recogRef.current = recog;
        } catch {
          // Ignore if speech recognition cannot start
        }
      }

      recorder.start();
      mediaRef.current = recorder;
      setRecording(true);
    } catch {
      setError("Không truy cập được micro. Bạn hãy cấp quyền micro trên trình duyệt.");
    }
  }

  function stopRecording() {
    mediaRef.current?.stop();
    try {
      recogRef.current?.stop();
    } catch {
      // ignore
    }
    setRecording(false);
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="text-sm text-slate-700">
            {recording ? `Đang ghi âm... ${seconds}s` : "Bấm nút để ghi âm câu nói của bạn"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!recording ? (
            <button
              type="button"
              onClick={startRecording}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-rose-700"
            >
              <Mic className="h-4 w-4" />
              Ghi âm
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              <Square className="h-4 w-4" />
              Dừng ({seconds}s)
            </button>
          )}
        </div>
      </div>

      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}

      {transcript && (
        <div className="mt-3 rounded-lg bg-white p-3 text-sm text-slate-800 border border-slate-200">
          <span className="text-xs font-medium text-slate-400">Nghe được: </span>
          {transcript}
        </div>
      )}

      {matchedIds.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span className="text-xs font-medium text-emerald-700">Đã dùng được:</span>
          {matchedIds.map((id) => (
            <span key={id} className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
              {id.split("|")[0]}
            </span>
          ))}
        </div>
      )}

      {audioUrl && (
        <div className="mt-3 flex items-center gap-2">
          <Play className="h-4 w-4 text-slate-500" />
          <audio controls src={audioUrl} className="h-8 w-full max-w-md" />
        </div>
      )}
    </div>
  );
}
