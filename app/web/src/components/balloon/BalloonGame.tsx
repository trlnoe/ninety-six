"use client";

import "./balloon.css";
import Link from "next/link";
import { Baloo_2 } from "next/font/google";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Volume2, VolumeX } from "lucide-react";
import {
  type GameWord,
  type Happening,
  MAX_LIVES,
  type Stage,
  type StageEvent,
  bubbleText,
  createStage,
  isListening,
  shownMeaning,
  step,
} from "@/lib/balloon/engine";
import { sounds } from "@/lib/balloon/sounds";
import { stopAudio } from "@/lib/audio";
import { markWordState, recordGameAnswer, recordGameMiss, recordStars } from "@/lib/db";
import { speakAndWait, speakEnglish } from "@/lib/speech";
import { EffectView, type Effect, type NewEffect, hue } from "./Effects";
import { GUN_X, type Point, aimAt, nearest, towards, under } from "./aiming";
import { Gun, Heart, Pig } from "./art";
import { EndPanel, IntroPanel, Overlay, PausedPanel } from "./panels";

const font = Baloo_2({ subsets: ["latin", "vietnamese"], weight: ["600", "700"], variable: "--bln-font" });

/** The strip of grass at the bottom, with the Hero and the prompt. */
const DOCK = 124;
/** A slow frame must not throw the bubbles forward. */
const LONGEST_FRAME = 0.05;

const PRAISE: Record<number, string> = { 3: "Hay quá!", 5: "Tuyệt vời!", 10: "Siêu đỉnh!", 15: "Không cản nổi!", 20: "Hoàn hảo!" };

const EFFECT_MS = 1100;

/** What the learner is aiming with, and at what. `target` is a bubble's ID. */
type Aim =
  | { by: "pointer"; pointer: number; at: Point; held: boolean; target: number | null }
  | { by: "keys"; at: Point; target: number | null }
  | null;

export interface BalloonGameProps {
  /** Which Stage, 1 to 10. */
  number: number;
  words: GameWord[];
  /** Lessons to take New Words from (see the engine). */
  newFrom: string[];
  /** Nothing is saved, and no XP is shown. */
  trial: boolean;
  newWordsOn: boolean;
  setNewWordsOn: (on: boolean) => void;
  muted: boolean;
  setMuted: (muted: boolean) => void;
  playAgain: () => void;
  /** Play the Stage this one opens. Null after the last. */
  playNext: (() => void) | null;
}

/** One Stage. The rules live in the engine; this draws them, plays them aloud and saves what was earned. */
export function BalloonGame(props: BalloonGameProps) {
  const { number, words, newFrom, trial, muted, setMuted, playAgain, playNext } = props;
  const [first] = useState(() => createStage({ number, words, newFrom, sky: { width: 375, height: 560 }, random: Math.random }));
  // The engine runs every frame, far more often than React needs to draw, so the live Stage is a ref.
  const live = useRef<Stage>(first);
  const [stage, setStage] = useState<Stage>(first);
  const [effects, setEffects] = useState<Effect[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);
  const aim = useRef<Aim>(null);
  const mute = useRef(muted);
  mute.current = muted;

  const root = useRef<HTMLDivElement>(null);
  const gun = useRef<HTMLDivElement>(null);
  const recoil = useRef<HTMLDivElement>(null);
  const line = useRef<SVGLineElement>(null);
  const target = useRef<SVGCircleElement>(null);
  const bubbleEls = useRef(new Map<number, HTMLElement>());
  const effectId = useRef(0);
  /** Settles once the last answer has been read aloud. */
  const said = useRef<Promise<void>>(Promise.resolve());

  const show = useCallback((effect: NewEffect) => {
    const id = ++effectId.current;
    setEffects((all) => [...all, { ...effect, id } as Effect]);
    setTimeout(() => setEffects((all) => all.filter((e) => e.id !== id)), EFFECT_MS);
  }, []);

  const save = useCallback(
    (write: () => Promise<unknown>) => {
      if (!trial) write().catch(() => setSaveFailed(true));
    },
    [trial]
  );

  /** Turn what happened into sound, animation and saved progress. */
  const react = useCallback(
    (happened: Happening[], before: Stage) => {
      const sound = !mute.current;
      const listened = isListening(before);
      const turned = !listened && isListening(live.current);
      for (const h of happened) {
        if (h.type === "introduced") {
          save(() => Promise.all(h.words.map((w) => markWordState(w.id, "seen"))));
        } else if (h.type === "right") {
          const { combo } = live.current;
          show({ kind: "pop", at: h.bubble, bubble: h.bubble, right: true });
          show({ kind: "text", at: h.bubble, text: `${listened ? `${h.bubble.word.lemma} ` : ""}${h.xp && !trial ? `+${h.xp} XP` : "Đúng rồi!"}` });
          const middle = { x: live.current.sky.width / 2, y: live.current.sky.height * 0.36 };
          if (turned) show({ kind: "praise", at: middle, text: sound ? "Giờ hãy nghe!" : "Giờ đổi chiều!" });
          if (h.firstTry) {
            save(() => recordGameAnswer(h.bubble.word.id, h.xp));
            if (PRAISE[combo] && !turned) show({ kind: "praise", at: middle, text: PRAISE[combo] });
          }
          if (!h.firstTry && !h.helped) save(() => markWordState(h.bubble.word.id, "recognised"));
          if (sound) {
            sounds.right(combo);
            if (h.firstTry && PRAISE[combo]) sounds.praise();
            // While listening, the learner has just heard it, and the next word is about to be said.
            if (!listened) said.current = speakAndWait(h.bubble.word.lemma);
          }
        } else if (h.type === "missed") {
          const at = h.bubble ?? { x: live.current.sky.width / 2, y: 120 };
          if (h.bubble) show({ kind: "pop", at, bubble: h.bubble, right: false });
          show({ kind: "text", at, text: `${h.bubble ? "" : "Bay mất rồi! "}${h.free ? "Thử lại nhé!" : "−1 mạng"}`, bad: !h.free });
          if (!h.free) show({ kind: "hurt", at });
          save(() => recordGameMiss(h.word.id));
          if (sound) sounds.missed();
        } else {
          if (h.type === "won") save(() => recordStars(live.current.number, h.stars));
          if (sound) sounds[h.type]();
        }
      }
    },
    [save, show, trial]
  );

  const send = useCallback(
    (event: StageEvent) => {
      const before = live.current;
      const { stage: next, happened } = step(before, event);
      live.current = next;
      react(happened, before);
      // While bubbles only drift, moving their elements is enough.
      if (event.type !== "tick" || happened.length || next.nextId !== before.nextId || next.bubbles.length !== before.bubbles.length) {
        setStage(next);
      }
    },
    [react]
  );

  const shoot = useCallback(
    (id: number) => {
      const bubble = live.current.bubbles.find((b) => b.id === id);
      if (!bubble || live.current.phase !== "play") return;
      show({ kind: "shot", at: aimAt(bubble, live.current.sky).mouth, to: { x: bubble.x, y: bubble.y } });
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        recoil.current?.animate(
          [{ transform: "none" }, { transform: "translateY(13px) scale(1.18, .8)" }, { transform: "none" }],
          { duration: 230, easing: "ease-out" }
        );
      }
      if (!mute.current) sounds.shot();
      send({ type: "shoot", id });
    },
    [send, show]
  );

  // The sky is whatever the screen leaves above the dock.
  useEffect(() => {
    const el = root.current!;
    const measure = () => send({ type: "resize", sky: { width: el.clientWidth, height: Math.max(200, el.clientHeight - DOCK) } });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [send]);

  // Leaving the tab pauses, so that nobody loses lives while away.
  useEffect(() => {
    const away = () => document.hidden && send({ type: "pause" });
    document.addEventListener("visibilitychange", away);
    return () => {
      document.removeEventListener("visibilitychange", away);
      stopAudio();
    };
  }, [send]);

  // The game loop: advance the engine, then move elements directly.
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const place = () => {
      if (!gun.current) return; // leaving the page
      const { bubbles, sky, phase } = live.current;
      for (const b of bubbles) {
        const el = bubbleEls.current.get(b.id);
        if (el) el.style.transform = `translate3d(${b.x - b.size / 2}px, ${b.y - b.size / 2}px, 0)`;
      }
      const a = aim.current;
      let locked = a && bubbles.find((b) => b.id === a.target);
      if (a && a.by === "pointer" && !a.held) {
        // A hovering mouse picks whatever drifts under it. A held shot stays on its bubble.
        a.target = under(bubbles, a.at);
        locked = bubbles.find((b) => b.id === a.target);
      } else if (a && a.by === "keys") {
        // Once it is gone the learner chooses again: aiming at another by itself could cost a life.
        if (locked) a.at = { x: locked.x, y: locked.y };
        else a.target = null;
      } else if (a && !locked) a.target = null;

      const visible = a && phase === "play";
      line.current!.style.opacity = visible ? (locked ? "1" : "0.35") : "0";
      target.current!.style.opacity = visible ? (locked ? "1" : "0.5") : "0";
      if (!visible) return;
      const to = locked ?? a.at;
      const { angle, mouth } = aimAt(to, sky);
      gun.current!.style.transform = `rotate(${angle}rad)`;
      set(line.current!, { x1: mouth.x, y1: mouth.y, x2: to.x, y2: to.y });
      set(target.current!, { cx: to.x, cy: to.y, r: locked ? locked.size / 2 + 6 : 10 });
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const seconds = Math.min(LONGEST_FRAME, (now - last) / 1000);
      last = now;
      if (live.current.phase === "play") send({ type: "tick", seconds });
      place();
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [send]);

  const { phase, prompt } = stage;
  const listening = isListening(stage);
  // Without sound, the English word is shown instead.
  const hears = listening && !muted && "speechSynthesis" in window;

  // Say each word to listen for: when it comes up, after its first miss, and when play goes on after a pause.
  useEffect(() => {
    if (!hears || phase !== "play") return;
    let current = true;
    said.current.then(() => {
      if (current) speakEnglish(prompt.lemma);
    });
    return () => {
      current = false;
    };
  }, [hears, phase, prompt, stage.done, stage.missedPrompt]);

  // Press to aim, slide to change target, let go to shoot. Letting go over empty sky does nothing.
  const point = (e: React.PointerEvent, down: boolean) => {
    const now = aim.current?.by === "pointer" && aim.current.held ? aim.current : null;
    if (now && now.pointer !== e.pointerId) return; // another finger resting on the screen
    const held = down || !!now;
    if (live.current.phase !== "play" || (!held && e.pointerType !== "mouse")) return;
    if (!held && (e.target as HTMLElement).closest("[data-ui]")) {
      aim.current = null;
      return;
    }
    const box = root.current!.getBoundingClientRect();
    const at = { x: e.clientX - box.left, y: e.clientY - box.top };
    aim.current = { by: "pointer", pointer: e.pointerId, at, held, target: under(live.current.bubbles, at) };
  };
  useEffect(() => {
    const release = (e: PointerEvent) => {
      const a = aim.current;
      if (a?.by !== "pointer" || !a.held || a.pointer !== e.pointerId) return;
      aim.current = e.pointerType === "mouse" ? { ...a, held: false } : null;
      if (e.type === "pointerup" && a.target !== null) shoot(a.target);
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [shoot]);

  // Arrows choose a bubble, Space or Enter shoots, Escape pauses.
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const { phase, bubbles, sky } = live.current;
      if (e.key === "Escape" && (phase === "play" || phase === "paused")) {
        send({ type: phase === "play" ? "pause" : "resume" });
        return;
      }
      if (phase !== "play") return;
      const way = ARROWS[e.key];
      const now = aim.current;
      if (way) {
        e.preventDefault();
        const from = now?.by === "keys" ? now.at : { x: sky.width / 2, y: sky.height };
        const next = now?.by === "keys" && now.target !== null ? towards(bubbles, now.target, from, way) : nearest(bubbles, from);
        if (next) aim.current = { by: "keys", at: { x: next.x, y: next.y }, target: next.id };
      } else if ((e.key === " " || e.key === "Enter") && !(e.target as HTMLElement).closest("button, a")) {
        e.preventDefault();
        if (!e.repeat && now?.by === "keys" && now.target !== null) shoot(now.target);
      }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [send, shoot]);

  const promptText = listening ? prompt.lemma : shownMeaning(prompt);
  const pill = "flex items-center gap-1 rounded-full bg-indigo-950/45 px-2.5 py-1 text-base font-bold text-white";

  return (
    <div
      ref={root}
      className={`bln-sky-scene ${font.variable} fixed inset-0 z-40 overflow-hidden`}
      data-testid="balloon-game"
      data-phase={phase}
      data-prompt={prompt.id}
      onPointerDown={(e) => {
        if (e.button === 0 && !(e.target as HTMLElement).closest("[data-ui]")) point(e, true);
      }}
      onPointerMove={(e) => point(e, false)}
      onPointerLeave={() => {
        if (aim.current?.by === "pointer" && !aim.current.held) aim.current = null;
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="bln-cloud" style={{ top: "16%", width: 90, animationDuration: "70s", animationDelay: "-20s" }} />
      <div className="bln-cloud" style={{ top: "38%", width: 70, animationDuration: "95s", animationDelay: "-60s" }} />
      <div className="bln-cloud" style={{ top: "58%", width: 110, animationDuration: "80s", animationDelay: "-42s" }} />

      {stage.bubbles.map((b) => (
        <div
          key={b.id}
          ref={(el) => {
            if (el) bubbleEls.current.set(b.id, el);
            else bubbleEls.current.delete(b.id);
          }}
          data-word={b.word.id}
          className="bln-bubble pointer-events-none"
          // The game loop moves it from here on.
          style={{ width: b.size, height: b.size, transform: "translate3d(-300px, 0, 0)" }}
        >
          <div
            className={`bln-skin ${stage.missedPrompt && b.word.id === prompt.id ? "bln-glow" : ""}`}
            style={{ "--h": hue(b), animationDelay: `-${b.id % 3}s`, fontSize: fontSize(bubbleText(stage, b)) } as React.CSSProperties}
          >
            <span className="line-clamp-4">{bubbleText(stage, b)}</span>
          </div>
        </div>
      ))}

      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <svg className="absolute inset-0 h-full w-full">
          <line ref={line} className="bln-aim" stroke="#fff" strokeWidth="5" strokeLinecap="round" style={{ opacity: 0, filter: "drop-shadow(0 0 5px #ec4899)" }} />
          <circle ref={target} fill="none" stroke="#fde047" strokeWidth="4" strokeDasharray="14 8" style={{ opacity: 0 }} />
          {effects.map(
            (e) =>
              e.kind === "shot" && (
                <line key={e.id} className="bln-beam" x1={e.at.x} y1={e.at.y} x2={e.to.x} y2={e.to.y} stroke="#fbcfe8" strokeWidth="9" strokeLinecap="round" />
              )
          )}
        </svg>
        {effects.map((e) => (
          <EffectView key={e.id} effect={e} />
        ))}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto max-w-3xl p-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className={pill} role="img" aria-label={`Còn ${stage.lives} mạng`}>
            {Array.from({ length: MAX_LIVES }, (_, i) => (
              <Heart key={i} off={i >= stage.lives} />
            ))}
          </div>
          <div className="flex items-center gap-1.5" data-ui>
            <div className={pill}>{trial ? "Chơi thử" : `${stage.xp} XP`}</div>
            <button
              type="button"
              aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
              onClick={(e) => {
                if (!muted) stopAudio();
                setMuted(!muted);
                e.currentTarget.blur();
              }}
              className={`${pill} pointer-events-auto h-11 w-11 justify-center`}
            >
              {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            <button
              type="button"
              aria-label="Tạm dừng"
              // On press too: browsers drop the click of a tap that comes right after a quick slide.
              onPointerDown={() => send({ type: "pause" })}
              onClick={() => send({ type: "pause" })}
              className={`${pill} pointer-events-auto h-11 w-11 justify-center`}
            >
              <Pause className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div
          className="mt-2 h-3 overflow-hidden rounded-full bg-indigo-950/35"
          role="progressbar"
          aria-label="Số từ đã xong"
          aria-valuenow={stage.done}
          aria-valuemax={stage.total}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-300 to-pink-400 transition-all duration-500"
            style={{ width: `${(stage.done / stage.total) * 100}%` }}
          />
        </div>
        {stage.combo >= 2 && (
          <div key={stage.combo} className="bln-prompt mt-1 text-center text-lg font-bold text-amber-200" style={{ textShadow: "0 2px 4px #312e81" }}>
            Combo ×{stage.combo}
          </div>
        )}
      </div>

      <div data-ui className="absolute inset-x-0 bottom-0" style={{ height: DOCK }}>
        <svg className="pointer-events-none absolute -top-7 h-9 w-full" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden>
          <path d="M0 10V6Q18 0 40 5T80 4T100 6V10z" fill="#34d399" />
        </svg>
        <div className="absolute inset-0 top-1 bg-gradient-to-b from-emerald-400 to-emerald-600" />
        <div className="pointer-events-none absolute -top-6 left-1">
          <Pig />
        </div>
        <div ref={gun} className="pointer-events-none absolute -top-2 left-[74px]" style={{ transformOrigin: "15px 50px" }}>
          <div ref={recoil} style={{ transformOrigin: "15px 50px" }}>
            <Gun />
          </div>
        </div>
        <div className="absolute inset-y-0 left-[124px] right-3 mx-auto flex max-w-xl items-center">
          <div
            key={`${prompt.id}-${stage.done}`}
            aria-live="polite"
            className="bln-prompt line-clamp-3 w-full rounded-2xl bg-white px-3 py-3 text-center font-bold leading-tight text-indigo-950 shadow-lg"
            style={{ fontSize: promptText.length > 28 ? 17 : 24 }}
          >
            {phase !== "intro" && stage.promptKind !== "met" && (
              <span className="mr-2 inline-block rounded-full bg-amber-300 px-2 py-0.5 align-middle text-xs">
                {stage.promptKind === "new" ? "Từ mới" : "Hỏi lại"}
              </span>
            )}
            {phase === "intro" ? (
              "..."
            ) : hears ? (
              <button
                type="button"
                // On press, like the pause button. A click without a press comes from the keyboard.
                onPointerDown={() => speakEnglish(prompt.lemma)}
                onClick={(e) => (e.detail === 0 ? speakEnglish(prompt.lemma) : e.currentTarget.blur())}
                className="inline-flex min-h-11 items-center gap-2 align-middle text-pink-600"
              >
                <Volume2 className="h-7 w-7" /> Nghe lại
              </button>
            ) : (
              promptText
            )}
          </div>
        </div>
      </div>

      {phase !== "play" && (
        <Overlay>
          <div className="bln-prompt m-auto w-full max-w-md rounded-3xl bg-white p-5 text-center text-indigo-950 shadow-2xl">
            {phase === "intro" && <IntroPanel stage={stage} trial={trial} newWordsOn={props.newWordsOn} setNewWordsOn={props.setNewWordsOn} start={() => send({ type: "start" })} />}
            {phase === "paused" && <PausedPanel resume={() => send({ type: "resume" })} />}
            {(phase === "won" || phase === "lost") && <EndPanel stage={stage} trial={trial} saveFailed={saveFailed} playAgain={playAgain} playNext={playNext} />}
            <Link href="/games" className="mt-3 inline-block px-4 py-2 font-bold text-indigo-600">
              Về trang trò chơi
            </Link>
          </div>
        </Overlay>
      )}
    </div>
  );
}

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

function set(el: SVGElement, attributes: Record<string, number>) {
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, String(value));
}

/** Small enough for the longest part that cannot wrap, and for all the lines of a long meaning. */
function fontSize(text: string): number {
  const longest = Math.max(...text.split(/[\s-]/).map((part) => part.length));
  const forWidth = longest > 12 ? 11 : longest > 10 ? 13 : longest > 7 ? 15 : 20;
  const forHeight = text.length > 32 ? 11 : text.length > 22 ? 13 : text.length > 14 ? 15 : 20;
  return Math.min(forWidth, forHeight);
}
