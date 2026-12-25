"use client";

import "./balloon.css";
import Link from "next/link";
import { Baloo_2 } from "next/font/google";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Volume2, VolumeX } from "lucide-react";
import {
  type Bubble,
  type Event,
  type GameWord,
  type Happening,
  MAX_LIVES,
  type Stage,
  createStage,
  shownMeaning,
  step,
} from "@/lib/balloon/engine";
import { sounds } from "@/lib/balloon/sounds";
import { stopAudio } from "@/lib/audio";
import { recordGameAnswer } from "@/lib/db";
import { speakEnglish } from "@/lib/speech";
import { Gun, Heart, Pig, Star } from "./art";

const font = Baloo_2({ subsets: ["latin", "vietnamese"], weight: ["600", "700"], variable: "--bg-font" });

/** The strip of grass at the bottom, with the Hero and the prompt. */
const DOCK = 124;
/** Where the gun turns: from the left edge, and below the sky. */
const GUN_X = 89;
const GUN_Y = 42;
const GUN_LENGTH = 46;
/** How far off a bubble a thumb may be and still aim at it. */
const FORGIVENESS = 12;
/** A slow frame must not throw the bubbles forward. */
const LONGEST_FRAME = 0.05;

const PRAISE: Record<number, string> = { 3: "Hay quá!", 5: "Tuyệt vời!", 10: "Siêu đỉnh!", 15: "Không cản nổi!", 20: "Hoàn hảo!" };

type Point = { x: number; y: number };
type Effect = { id: number; at: Point } & (
  | { kind: "shot"; to: Point }
  | { kind: "pop"; bubble: Bubble; right: boolean }
  | { kind: "text"; text: string; bad?: boolean }
  | { kind: "praise"; text: string }
  | { kind: "hurt" }
);
type NewEffect = Effect extends infer E ? (E extends Effect ? Omit<E, "id"> : never) : never;
const EFFECT_MS = 1100;

/** What the learner is aiming with, and at what. `target` is a bubble's ID. */
type Aim = { by: "pointer" | "keys"; at: Point; held: boolean; target: number | null } | null;

const hue = (b: Bubble) => (b.id * 137) % 360;
const ring = (i: number, of: number, radius: number) => {
  const angle = (i / of) * Math.PI * 2;
  return { "--dx": `${Math.cos(angle) * radius}px`, "--dy": `${Math.sin(angle) * radius}px`, "--r": `${(i * 47) % 80}deg` };
};

export interface BalloonGameProps {
  words: GameWord[];
  muted: boolean;
  setMuted: (muted: boolean) => void;
  replay: () => void;
}

/** One Stage. The rules live in the engine; this draws them, plays them aloud and saves what was earned. */
export function BalloonGame({ words, muted, setMuted, replay }: BalloonGameProps) {
  const [first] = useState(() => createStage({ words, sky: { width: 375, height: 560 }, random: Math.random }));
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

  const show = useCallback((effect: NewEffect) => {
    const id = ++effectId.current;
    setEffects((all) => [...all, { ...effect, id } as Effect]);
    setTimeout(() => setEffects((all) => all.filter((e) => e.id !== id)), EFFECT_MS);
  }, []);

  /** Turn what happened into sound, animation and saved progress. */
  const react = useCallback(
    (happened: Happening[]) => {
      const sound = !mute.current;
      for (const h of happened) {
        if (h.type === "right") {
          const { combo } = live.current;
          show({ kind: "pop", at: h.bubble, bubble: h.bubble, right: true });
          show({ kind: "text", at: h.bubble, text: h.xp ? `+${h.xp} XP` : "Đúng rồi!" });
          if (h.firstTry) {
            recordGameAnswer(h.bubble.word.id, h.xp).catch(() => setSaveFailed(true));
            if (PRAISE[combo]) show({ kind: "praise", at: { x: live.current.sky.width / 2, y: live.current.sky.height * 0.36 }, text: PRAISE[combo] });
          }
          if (sound) {
            sounds.right(combo);
            if (h.firstTry && PRAISE[combo]) sounds.praise();
            speakEnglish(h.bubble.word.lemma);
          }
        } else if (h.type === "missed") {
          const at = h.bubble ?? { x: live.current.sky.width / 2, y: 120 };
          if (h.bubble) show({ kind: "pop", at, bubble: h.bubble, right: false });
          show({ kind: "text", at, text: h.bubble ? "−1 mạng" : "Bay mất rồi! −1 mạng", bad: true });
          show({ kind: "hurt", at });
          if (sound) sounds.missed();
        } else if (sound) {
          sounds[h.type]();
        }
      }
    },
    [show]
  );

  const send = useCallback(
    (event: Event) => {
      const before = live.current;
      const { stage: next, happened } = step(before, event);
      live.current = next;
      react(happened);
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
      const pivot = { x: GUN_X, y: live.current.sky.height + GUN_Y };
      const far = Math.hypot(bubble.x - pivot.x, bubble.y - pivot.y) || 1;
      const muzzle = {
        x: pivot.x + ((bubble.x - pivot.x) / far) * GUN_LENGTH,
        y: pivot.y + ((bubble.y - pivot.y) / far) * GUN_LENGTH,
      };
      show({ kind: "shot", at: muzzle, to: { x: bubble.x, y: bubble.y } });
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

  /** The bubble under a point, or just beside it. */
  const under = (at: Point): number | null => {
    let [best, gap]: [number | null, number] = [null, FORGIVENESS];
    for (const b of live.current.bubbles) {
      const d = Math.hypot(b.x - at.x, b.y - at.y) - b.size / 2;
      if (d < gap) [best, gap] = [b.id, d];
    }
    return best;
  };

  // The game loop: advance the engine, then move elements directly.
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const place = () => {
      const { bubbles, sky, phase } = live.current;
      for (const b of bubbles) {
        const el = bubbleEls.current.get(b.id);
        if (el) el.style.transform = `translate3d(${b.x - b.size / 2}px, ${b.y - b.size / 2}px, 0)`;
      }
      const a = aim.current;
      let locked = a && bubbles.find((b) => b.id === a.target);
      if (a && a.by === "pointer" && !a.held) {
        // A hovering mouse picks whatever drifts under it. A held shot stays on its bubble.
        a.target = under(a.at);
        locked = bubbles.find((b) => b.id === a.target);
      } else if (a && a.by === "keys") {
        if (locked) a.at = { x: locked.x, y: locked.y };
        else {
          locked = nearest(bubbles, a.at);
          a.target = locked?.id ?? null;
        }
      } else if (a && !locked) a.target = null;

      const visible = a && phase === "play";
      line.current!.style.opacity = visible ? (locked ? "1" : "0.35") : "0";
      target.current!.style.opacity = visible ? (locked ? "1" : "0.5") : "0";
      if (!visible) return;
      const to = locked ?? a.at;
      const pivot = sky.height + GUN_Y;
      const angle = Math.atan2(to.x - GUN_X, pivot - to.y);
      gun.current!.style.transform = `rotate(${angle}rad)`;
      set(line.current!, { x1: GUN_X + Math.sin(angle) * GUN_LENGTH, y1: pivot - Math.cos(angle) * GUN_LENGTH, x2: to.x, y2: to.y });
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

  // Press to aim, slide to change target, let go to shoot. Letting go over empty sky does nothing.
  const point = (e: React.PointerEvent, down: boolean) => {
    const held = down || (aim.current?.by === "pointer" && aim.current.held) || false;
    if (live.current.phase !== "play" || (!held && e.pointerType !== "mouse")) return;
    if (!held && (e.target as HTMLElement).closest("[data-ui]")) {
      aim.current = null;
      return;
    }
    const box = root.current!.getBoundingClientRect();
    const at = { x: e.clientX - box.left, y: e.clientY - box.top };
    aim.current = { by: "pointer", at, held, target: under(at) };
  };
  useEffect(() => {
    const release = (e: PointerEvent) => {
      const a = aim.current;
      if (!a || a.by !== "pointer" || !a.held) return;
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
        const next = now?.by === "keys" ? towards(bubbles, now.target, from, way) : nearest(bubbles, from);
        if (next) aim.current = { by: "keys", at: { x: next.x, y: next.y }, held: false, target: next.id };
      } else if ((e.key === " " || e.key === "Enter") && !(e.target as HTMLElement).closest("button, a")) {
        e.preventDefault();
        if (!e.repeat && now?.by === "keys" && now.target !== null) shoot(now.target);
      }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [send, shoot]);

  const { phase, prompt } = stage;
  const pill = "flex items-center gap-1 rounded-full bg-indigo-950/45 px-2.5 py-1 text-base font-bold text-white";

  return (
    <div
      ref={root}
      className={`bg-sky-scene ${font.variable} fixed inset-0 z-40 overflow-hidden`}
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
      <div className="bg-cloud" style={{ top: "16%", width: 90, animationDuration: "70s", animationDelay: "-20s" }} />
      <div className="bg-cloud" style={{ top: "38%", width: 70, animationDuration: "95s", animationDelay: "-60s" }} />
      <div className="bg-cloud" style={{ top: "58%", width: 110, animationDuration: "80s", animationDelay: "-42s" }} />

      {stage.bubbles.map((b) => (
        <div
          key={b.id}
          ref={(el) => {
            if (el) bubbleEls.current.set(b.id, el);
            else bubbleEls.current.delete(b.id);
          }}
          data-word={b.word.id}
          className="bg-bubble pointer-events-none"
          // The game loop moves it from here on.
          style={{ width: b.size, height: b.size, transform: "translate3d(-300px, 0, 0)" }}
        >
          <div
            className={`bg-skin ${stage.missedPrompt && b.word.id === prompt.id ? "bg-glow" : ""}`}
            style={{ "--h": hue(b), animationDelay: `-${b.id % 3}s`, fontSize: fontSize(b.word.lemma) } as React.CSSProperties}
          >
            {b.word.lemma}
          </div>
        </div>
      ))}

      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <svg className="absolute inset-0 h-full w-full">
          <line ref={line} className="bg-aim" stroke="#fff" strokeWidth="5" strokeLinecap="round" style={{ opacity: 0, filter: "drop-shadow(0 0 5px #ec4899)" }} />
          <circle ref={target} fill="none" stroke="#fde047" strokeWidth="4" strokeDasharray="14 8" style={{ opacity: 0 }} />
          {effects.map(
            (e) =>
              e.kind === "shot" && (
                <line key={e.id} className="bg-beam" x1={e.at.x} y1={e.at.y} x2={e.to.x} y2={e.to.y} stroke="#fbcfe8" strokeWidth="9" strokeLinecap="round" />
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
            <div className={pill}>{stage.xp} XP</div>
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
          <div key={stage.combo} className="bg-prompt mt-1 text-center text-lg font-bold text-amber-200" style={{ textShadow: "0 2px 4px #312e81" }}>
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
            className="bg-prompt line-clamp-3 w-full rounded-2xl bg-white px-3 py-3 text-center font-bold leading-tight text-indigo-950 shadow-lg"
            style={{ fontSize: shownMeaning(prompt).length > 28 ? 17 : 24 }}
          >
            {phase === "intro" ? "..." : shownMeaning(prompt)}
          </div>
        </div>
      </div>

      {phase !== "play" && (
        <div data-ui className="absolute inset-0 flex overflow-auto bg-indigo-950/55 p-3" style={{ touchAction: "pan-y" }}>
          <div className="bg-prompt m-auto w-full max-w-md rounded-3xl bg-white p-5 text-center text-indigo-950 shadow-2xl">
            {phase === "intro" && (
              <>
                <h1 className="text-3xl font-bold">Bắn bóng</h1>
                <p className="font-bold text-indigo-600">Màn 1 · {stage.total} từ</p>
                <ul className="my-4 space-y-2 rounded-2xl bg-indigo-50 p-4 text-left text-sm">
                  <li>Đọc nghĩa tiếng Việt, rồi bắn quả bóng mang từ tiếng Anh đúng.</li>
                  <li>
                    <b>Điện thoại:</b> giữ để ngắm, trượt để đổi bóng, thả tay để bắn.
                  </li>
                  <li>
                    <b>Máy tính:</b> bấm chuột vào bóng, hoặc dùng phím mũi tên rồi nhấn phím cách.
                  </li>
                  <li>Bắn nhầm hoặc để bóng đúng bay mất thì mất một mạng.</li>
                </ul>
                <MainButton focus onClick={() => send({ type: "start" })}>Bắt đầu</MainButton>
              </>
            )}
            {phase === "paused" && (
              <>
                <h1 className="mb-4 text-3xl font-bold">Tạm dừng</h1>
                <MainButton focus onClick={() => send({ type: "resume" })}>Chơi tiếp</MainButton>
              </>
            )}
            {(phase === "won" || phase === "lost") && (
              <>
                <h1 className="text-3xl font-bold">{phase === "won" ? "Qua màn!" : "Hết mạng rồi"}</h1>
                <p className="mt-1 text-sm">
                  {phase === "won" ? `Bạn đã xong ${stage.total} từ.` : `Bạn đã xong ${stage.done}/${stage.total} từ. Điểm vẫn được giữ.`}
                </p>
                <dl className="my-4 flex justify-center gap-10">
                  <Score name="XP" value={`+${stage.xp}`} />
                  <Score name="Combo dài nhất" value={stage.bestCombo} />
                </dl>
                {stage.missed.length > 0 && (
                  <div className="mb-4 rounded-2xl bg-indigo-50 p-3 text-left">
                    <h2 className="mb-1 font-bold">Cần ôn lại</h2>
                    {stage.missed.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => speakEnglish(w.lemma)}
                        className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-white"
                      >
                        <Volume2 className="h-5 w-5 shrink-0 text-pink-600" aria-label="Nghe" />
                        <span className="min-w-0">
                          <b>{w.lemma}</b> {shownMeaning(w)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {saveFailed && (
                  <p role="alert" className="mb-3 text-sm font-bold text-red-600">
                    Trình duyệt không lưu được một phần tiến độ của ván này.
                  </p>
                )}
                {/* Not focused: a last press of Space must not skip this screen. */}
                <MainButton onClick={replay}>Chơi lại</MainButton>
              </>
            )}
            <Link href="/games" className="mt-3 inline-block px-4 py-2 font-bold text-indigo-600">
              Về trang trò chơi
            </Link>
          </div>
        </div>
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

function closest(bubbles: Bubble[], distance: (b: Bubble) => number): Bubble | undefined {
  return bubbles.reduce<Bubble | undefined>((best, b) => (!best || distance(b) < distance(best) ? b : best), undefined);
}
const nearest = (bubbles: Bubble[], at: Point) => closest(bubbles, (b) => Math.hypot(b.x - at.x, b.y - at.y));

/** The next bubble in the direction of an arrow key, straight ahead before off to the side. */
function towards(bubbles: Bubble[], current: number | null, from: Point, way: Point) {
  const ahead = (b: Bubble) => (b.x - from.x) * way.x + (b.y - from.y) * way.y;
  const aside = (b: Bubble) => Math.abs((b.x - from.x) * way.y) + Math.abs((b.y - from.y) * way.x);
  return closest(
    bubbles.filter((b) => b.id !== current && ahead(b) > 10),
    (b) => ahead(b) + aside(b) * 2
  );
}

function set(el: SVGElement, attributes: Record<string, number>) {
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, String(value));
}

/** Small enough for the longest part of a word that cannot wrap. */
function fontSize(text: string): number {
  const longest = Math.max(...text.split(/[\s-]/).map((part) => part.length));
  return longest > 12 ? 11 : longest > 10 ? 13 : longest > 7 ? 15 : 20;
}

const MainButton = ({ onClick, focus, children }: { onClick: () => void; focus?: boolean; children: React.ReactNode }) => (
  <button type="button" autoFocus={focus} onClick={onClick} className="bg-button w-full bg-pink-600 py-3 text-xl text-white">
    {children}
  </button>
);

const Score = ({ name, value }: { name: string; value: React.ReactNode }) => (
  <div className="flex flex-col-reverse">
    <dt className="text-sm">{name}</dt>
    <dd className="text-3xl font-bold text-pink-600">{value}</dd>
  </div>
);

function EffectView({ effect: e }: { effect: Effect }) {
  const at = { left: e.at.x, top: e.at.y };
  switch (e.kind) {
    case "hurt":
      return <div className="bg-hurt" />;
    case "shot":
      return (
        <>
          <div className="bg-flash" style={at} />
          <div className="bg-ammo" style={{ ...at, "--dx": `${e.to.x - e.at.x}px`, "--dy": `${e.to.y - e.at.y}px` } as React.CSSProperties} />
        </>
      );
    case "text":
      return (
        <div
          className={`bg-float text-2xl font-bold ${e.bad ? "text-rose-600" : "text-white"}`}
          // Kept clear of the edges, where half of it would be cut off.
          style={{ left: `clamp(110px, ${e.at.x}px, 100% - 110px)`, top: e.at.y, textShadow: e.bad ? "0 0 6px #fff, 0 0 6px #fff" : "0 2px 6px #312e81" }}
        >
          {e.text}
        </div>
      );
    case "praise":
      return (
        <div className="absolute" style={at}>
          {Array.from({ length: 22 }, (_, i) => (
            <div key={i} className="bg-fling" style={{ ...ring(i, 22, 55 + ((i * 37) % 80)), width: 11, height: 17, borderRadius: 3, background: `hsl(${i * 47} 90% 65%)` } as React.CSSProperties} />
          ))}
          <div className="bg-float text-4xl font-bold text-amber-200" style={{ textShadow: "0 3px 0 #db2777, 0 0 14px #312e81" }}>
            {e.text}
          </div>
        </div>
      );
    case "pop":
      return (
        <div className="absolute" style={at}>
          <div className="bg-ring" style={{ width: e.bubble.size, height: e.bubble.size, borderColor: e.right ? "#fff" : "#fb7185" }} />
          {e.right &&
            [0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="bg-fling" style={ring(i, 6, 80) as React.CSSProperties}>
                <Star size={20} fill={i % 2 ? "#f9a8d4" : "#fde047"} />
              </div>
            ))}
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="bg-drop" style={{ ...ring(i, 10, 62), background: e.right ? `hsl(${hue(e.bubble) + i * 24} 90% 80%)` : "#fb7185" } as React.CSSProperties} />
          ))}
        </div>
      );
  }
}
