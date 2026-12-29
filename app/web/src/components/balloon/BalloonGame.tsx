"use client";

import "./balloon.css";
import Link from "next/link";
import { Baloo_2 } from "next/font/google";
import { useCallback, useEffect, useRef, useState } from "react";
import { Music, Pause, Volume2, VolumeX } from "lucide-react";
import {
  type GameWord,
  type Happening,
  MAX_LIVES,
  PRICES,
  type Stage,
  type StageEvent,
  bubbleText,
  canBuy,
  createStage,
  inSky,
  isGlowing,
  isListening,
  shownMeaning,
  step,
} from "@/lib/balloon/engine";
import { hush, sounds } from "@/lib/balloon/sounds";
import { pauseMusic, playMusic, stopMusic } from "@/lib/music";
import { stopAudio } from "@/lib/audio";
import { changeMoney, chooseHero, getBelongings, markWordState, recordGameAnswer, recordGameMiss, recordStars } from "@/lib/db";
import { speakAndWait, speakEnglish } from "@/lib/speech";
import type { Hero, Outfit } from "@/lib/shop";
import type { Money } from "@/lib/types";
import { CRITTERS, hitLasts } from "./CritterHit";
import { Beams, EffectView, type Effect, type NewEffect, hue } from "./Effects";
import { GUN_X, type Point, aimAt, nearest, towards, under } from "./aiming";
import { Coin, Diamond, Heart } from "./art";
import { GunArt, HeroArt } from "./HeroArt";
import { EndPanel, IntroPanel, Overlay, PausedPanel } from "./panels";

const font = Baloo_2({ subsets: ["latin", "vietnamese"], weight: ["600", "700"], variable: "--bln-font" });

/** The strip of grass at the bottom, with the Hero, the help for sale and how far the Stage has come. */
const DOCK = 104;
/** A slow frame must not throw the bubbles forward. */
const LONGEST_FRAME = 0.05;

const PRAISE: Record<number, string> = { 3: "Hay quá!", 5: "Tuyệt vời!", 10: "Siêu đỉnh!", 15: "Không cản nổi!", 20: "Hoàn hảo!" };

const EFFECT_MS = 1100;

/** The learner asked their device for less motion. */
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function shake(el: HTMLElement | null, pixels: number) {
  if (calm()) return;
  const steps = [0, 1, -1, 0.7, -0.5, 0].map((k) => ({ transform: `translate(${k * pixels}px, ${-k * pixels * 0.5}px)` }));
  el?.animate(steps, { duration: 240 });
}

/** What the learner is aiming with, and at what (its ID). */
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
  /** What the learner has to spend. */
  money: Money;
  /** The Hero, dressed as the learner left it. */
  outfit: Outfit;
  setOutfit: (outfit: Outfit) => void;
  /** Nothing is saved, and no XP is shown. */
  trial: boolean;
  newWordsOn: boolean;
  setNewWordsOn: (on: boolean) => void;
  muted: boolean;
  setMuted: (muted: boolean) => void;
  /** Background music; the sound button silences it too. */
  musicOn: boolean;
  setMusicOn: (on: boolean) => void;
  playAgain: () => void;
  /** Play the Stage this one opens. Null after the last. */
  playNext: (() => void) | null;
}

const HELP = [
  { help: "slow", name: "Chậm lại", look: "bg-sky-200 text-sky-950" },
  { help: "hint", name: "Gợi ý", look: "bg-amber-200 text-amber-950" },
] as const;

/** One Stage. The rules live in the engine; this draws them, plays them aloud and saves what was earned. */
export function BalloonGame(props: BalloonGameProps) {
  const { number, words, newFrom, money, outfit, setOutfit, trial, muted, setMuted, musicOn, setMusicOn, playAgain, playNext } = props;
  const [first] = useState(() => createStage({ number, words, newFrom, money, sky: { width: 375, height: 560 }, random: Math.random }));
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
  const purse = useRef<HTMLDivElement>(null);
  /** The elements of everything in the sky, by ID. */
  const els = useRef(new Map<number, HTMLElement>());
  const effectId = useRef(0);
  /** Settles once the last answer has been read aloud. */
  const said = useRef<Promise<void>>(Promise.resolve());

  const show = useCallback((effect: NewEffect, ms = EFFECT_MS) => {
    const id = ++effectId.current;
    setEffects((all) => [...all, { ...effect, id } as Effect]);
    setTimeout(() => setEffects((all) => all.filter((e) => e.id !== id)), ms);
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
      const play = (sound: () => void) => {
        if (!mute.current) sound();
      };
      const { sky, combo } = live.current;
      const middle = { x: sky.width / 2, y: sky.height * 0.36 };
      const praise = (text: string) => {
        show({ kind: "praise", at: middle, text });
        shake(root.current, 3);
      };
      for (const h of happened) {
        switch (h.type) {
          case "introduced":
            save(() => Promise.all(h.words.map((w) => markWordState(w.id, "seen"))));
            break;
          case "right": {
            const { word } = h.bubble;
            const listened = isListening(before);
            const turned = !listened && isListening(live.current);
            const text = `${listened ? `${word.lemma} ` : ""}${h.xp && !trial ? `+${h.xp} XP` : "Đúng rồi!"}`;
            show({ kind: "pop", at: h.bubble, bubble: h.bubble, right: true });
            show({ kind: "text", at: h.bubble, text, gain: h.coins ? { count: h.coins, of: "coin" } : undefined });
            play(() => sounds.right(combo));
            if (turned) praise(mute.current ? "Giờ đổi chiều!" : "Giờ hãy nghe!");
            if (h.firstTry) {
              save(() => recordGameAnswer(word.id, h.xp));
              if (PRAISE[combo]) {
                if (!turned) praise(PRAISE[combo]);
                play(sounds.praise);
              }
            } else if (!h.helped) save(() => markWordState(word.id, "recognised"));
            // While listening, the learner has just heard it, and the next word is about to be said.
            if (!listened) play(() => (said.current = speakAndWait(word.lemma)));
            break;
          }
          case "missed": {
            const at = h.bubble ?? { x: middle.x, y: 170 };
            if (h.bubble) show({ kind: "pop", at, bubble: h.bubble, right: false });
            show({ kind: "text", at, text: `${h.bubble ? "" : "Bay mất rồi! "}${h.free ? "Thử lại nhé!" : "−1 mạng"}`, bad: !h.free });
            if (!h.free) show({ kind: "hurt", at });
            shake(root.current, 7);
            save(() => recordGameMiss(h.word.id));
            play(sounds.missed);
            break;
          }
          case "critter": {
            const { critter, coins } = h;
            const { animal, x, y } = critter;
            const box = root.current!.getBoundingClientRect();
            const to = purse.current!.getBoundingClientRect();
            const { says, sayBelow } = CRITTERS[animal];
            show({ kind: "critter", at: critter, critter, sky, calm: calm() }, hitLasts(critter, sky));
            show({ kind: "say", at: { x, y: Math.min(y + sayBelow, sky.height - 30) }, text: says[Math.floor(Math.random() * says.length)] }, 1300);
            show({ kind: "text", at: { x, y: y + 34 }, gain: { count: coins, of: "coin", value: coins } });
            show({ kind: "coins", at: critter, value: coins, to: { x: to.x - box.x + 18, y: to.y - box.y + 16 } });
            play(sounds[animal]);
            play(sounds.coins);
            break;
          }
          case "treat": {
            const { treat } = h;
            show({ kind: "pop", at: treat, bubble: treat, right: true });
            show({ kind: "text", at: treat, gain: { count: 1, of: treat.holds } });
            play(sounds[treat.holds]);
            break;
          }
          case "money":
            save(() => changeMoney(h.change));
            break;
          case "won":
            save(() => recordStars(live.current.number, h.stars));
            play(sounds.won);
            break;
          default:
            play(sounds[h.type]);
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
      // While things only drift, moving their elements is enough.
      if (event.type !== "tick" || happened.length || picture(next) !== picture(before)) {
        setStage(next);
      }
    },
    [react]
  );

  const shoot = useCallback(
    (id: number) => {
      const hit = inSky(live.current).find((t) => t.id === id);
      if (!hit || live.current.phase !== "play") return;
      show({ kind: "shot", at: aimAt(hit, live.current.sky).mouth, to: { x: hit.x, y: hit.y }, gun: outfit.gun });
      if (!calm()) {
        recoil.current?.animate(
          [{ transform: "none" }, { transform: "translateY(13px) scale(1.18, .8)" }, { transform: "none" }],
          { duration: 230, easing: "ease-out" }
        );
      }
      if (!mute.current) sounds.shot();
      send({ type: "shoot", id });
    },
    [send, show, outfit.gun]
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

  // Leaving the tab pauses, so that nobody loses lives while away. The Shop may have been visited meanwhile.
  useEffect(() => {
    const leftOrBack = () => {
      if (document.hidden) send({ type: "pause" });
      else
        save(async () => {
          const has = await getBelongings();
          send({ type: "recount", money: has.money });
          setOutfit(has.outfit);
        });
    };
    document.addEventListener("visibilitychange", leftOrBack);
    return () => {
      document.removeEventListener("visibilitychange", leftOrBack);
      stopAudio();
      hush();
    };
  }, [send, save, setOutfit]);

  // The game loop: advance the engine, then move elements directly.
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const place = () => {
      if (!gun.current) return; // leaving the page
      const { sky, phase } = live.current;
      const targets = inSky(live.current);
      for (const t of targets) {
        const el = els.current.get(t.id);
        if (el) el.style.transform = `translate3d(${t.x - t.size / 2}px, ${t.y - t.size / 2}px, 0)`;
      }
      const a = aim.current;
      let locked = a && targets.find((t) => t.id === a.target);
      if (a && a.by === "pointer" && !a.held) {
        // A hovering mouse picks whatever drifts under it. A held shot stays on its target.
        a.target = under(targets, a.at);
        locked = targets.find((t) => t.id === a.target);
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

  // Music while playing; it holds during a pause and stops at the end. The sound button silences it too, the music button only it.
  useEffect(() => {
    if (phase === "play" && !muted && musicOn) playMusic("balloon");
    else if (phase === "paused" || phase === "intro" || muted || !musicOn) pauseMusic();
    else stopMusic();
  }, [phase, muted, musicOn]);
  useEffect(() => stopMusic, []);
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
    aim.current = { by: "pointer", pointer: e.pointerId, at, held, target: under(inSky(live.current), at) };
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

  // Arrows choose a target, Space or Enter shoots, Escape pauses.
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const { phase, sky } = live.current;
      if (e.key === "Escape" && (phase === "play" || phase === "paused")) {
        send({ type: phase === "play" ? "pause" : "resume" });
        return;
      }
      if (phase !== "play") return;
      const way = ARROWS[e.key];
      const now = aim.current;
      if (way) {
        e.preventDefault();
        const targets = inSky(live.current);
        const from = now?.by === "keys" ? now.at : { x: sky.width / 2, y: sky.height };
        const next = now?.by === "keys" && now.target !== null ? towards(targets, now.target, from, way) : nearest(targets, from);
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
  const setHero = (hero: Hero) => {
    setOutfit({ ...outfit, hero });
    save(() => chooseHero(hero));
    if (!muted) sounds[hero]();
  };
  const keep = (id: number) => (el: HTMLElement | null) => {
    if (el) els.current.set(id, el);
    else els.current.delete(id);
  };
  const pill = "flex items-center gap-1 rounded-full bg-indigo-950/45 px-2.5 py-1 text-base font-bold text-white";
  const small = "max-[480px]:py-0 max-[480px]:text-sm";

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
          ref={keep(b.id)}
          data-word={b.word.id}
          className="bln-bubble pointer-events-none"
          style={{ width: b.size, height: b.size, ...AWAY }}
        >
          <div
            className={`bln-skin ${isGlowing(stage) && b.word.id === prompt.id ? "bln-glow" : ""}`}
            style={{ "--h": hue(b), animationDelay: `-${b.id % 3}s`, fontSize: fontSize(bubbleText(stage, b)) } as React.CSSProperties}
          >
            <span className="line-clamp-4">{bubbleText(stage, b)}</span>
          </div>
        </div>
      ))}
      {stage.treats.map((t) => (
        <div key={t.id} ref={keep(t.id)} data-treat={t.holds} className="bln-bubble pointer-events-none" style={{ width: t.size, height: t.size, ...AWAY }}>
          <div className="bln-skin" style={{ "--h": hue(t) } as React.CSSProperties}>
            {t.holds === "diamond" ? <Diamond size={36} /> : <Heart size={36} />}
          </div>
        </div>
      ))}
      {stage.critters.map((c) => {
        const { Art } = CRITTERS[c.animal];
        return (
          <div key={c.id} ref={keep(c.id)} data-critter={c.animal} className="bln-bubble pointer-events-none" style={{ width: c.size, height: c.size, ...AWAY }}>
            <div style={{ transform: `scaleX(${c.way})` }}>
              <Art />
            </div>
          </div>
        );
      })}

      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <svg className="absolute inset-0 h-full w-full">
          <line ref={line} className="bln-aim" stroke="#fff" strokeWidth="5" strokeLinecap="round" style={{ opacity: 0, filter: "drop-shadow(0 0 5px #ec4899)" }} />
          <circle ref={target} fill="none" stroke="#fde047" strokeWidth="4" strokeDasharray="14 8" style={{ opacity: 0 }} />
          {effects.map(
            (e) =>
              e.kind === "shot" && <Beams key={e.id} at={e.at} to={e.to} gun={e.gun} />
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
            {/* One above the other on a phone, where savings of any size must not push the buttons off the screen. */}
            <div ref={purse} className="flex gap-1.5 max-[480px]:flex-col max-[480px]:gap-0.5">
              <div className={`${pill} ${small}`} role="img" aria-label={`${stage.money.coins} xu`}>
                <Coin size={20} /> {stage.money.coins}
              </div>
              <div className={`${pill} ${small}`} role="img" aria-label={`${stage.money.diamonds} kim cương`}>
                <Diamond size={20} /> {stage.money.diamonds}
              </div>
            </div>
            <button
              type="button"
              aria-label={musicOn ? "Tắt nhạc" : "Bật nhạc"}
              aria-pressed={!musicOn}
              onClick={(e) => {
                setMusicOn(!musicOn);
                e.currentTarget.blur();
              }}
              className={`${pill} pointer-events-auto h-11 w-11 justify-center`}
            >
              <span className="relative flex">
                <Music className="h-5 w-5" />
                {!musicOn && <span className="absolute left-1/2 top-1/2 h-0.5 w-7 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded bg-current" />}
              </span>
            </button>
            <button
              type="button"
              aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
              onClick={(e) => {
                if (!muted) {
                  stopAudio();
                  hush();
                }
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
              {...onPress(() => send({ type: "pause" }))}
              className={`${pill} pointer-events-auto h-11 w-11 justify-center`}
            >
              <Pause className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div
          key={`${prompt.id}-${stage.done}`}
          data-ui
          aria-live="polite"
          className="bln-prompt pointer-events-auto mx-auto mt-2 flex min-h-12 w-fit min-w-48 max-w-md items-center justify-center rounded-2xl bg-white px-3 py-1 text-center font-bold leading-tight text-indigo-950 shadow-lg"
          style={{ fontSize: promptText.length > 28 ? 15 : promptText.length > 16 ? 19 : 24 }}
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
              {...onPress(() => speakEnglish(prompt.lemma))}
              className="inline-flex min-h-11 items-center gap-2 text-pink-600"
            >
              <Volume2 className="h-7 w-7" /> Nghe lại
            </button>
          ) : (
            <span className="line-clamp-3">{promptText}</span>
          )}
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
          <HeroArt outfit={outfit} />
        </div>
        <div ref={gun} className="pointer-events-none absolute -top-2 left-[74px]" style={{ transformOrigin: "15px 50px" }}>
          <div ref={recoil} style={{ transformOrigin: "15px 50px" }}>
            <GunArt gun={outfit.gun} />
          </div>
        </div>
        <div className="absolute inset-y-0 left-[124px] right-3 mx-auto flex max-w-xl flex-col justify-center gap-2 pt-1">
          <div className="flex gap-2 text-sm">
            {HELP.map(({ help, name, look }) => (
              <button
                key={help}
                type="button"
                aria-label={`${name}, ${PRICES[help].coins} xu`}
                disabled={!canBuy(stage, help)}
                {...onPress(() => send({ type: help }))}
                className={`bln-button flex h-11 flex-1 items-center justify-center gap-1 whitespace-nowrap ${look}`}
              >
                {name} {PRICES[help].coins}
                <Coin size={16} />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <div
              className="h-3 flex-1 overflow-hidden rounded-full bg-indigo-950/35"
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
            {trial ? "Chơi thử" : `${stage.xp} XP`}
          </div>
        </div>
      </div>

      {phase !== "play" && (
        <Overlay>
          <div className="bln-prompt m-auto w-full max-w-md rounded-3xl bg-white p-5 text-center text-indigo-950 shadow-2xl">
            {phase === "intro" && <IntroPanel stage={stage} trial={trial} newWordsOn={props.newWordsOn} setNewWordsOn={props.setNewWordsOn} hero={outfit.hero} setHero={setHero} start={() => send({ type: "start" })} />}
            {phase === "paused" && <PausedPanel resume={() => send({ type: "resume" })} />}
            {(phase === "won" || phase === "lost") && <EndPanel stage={stage} trial={trial} saveFailed={saveFailed} revive={() => send({ type: "revive" })} playAgain={playAgain} playNext={playNext} />}
            <div className="mt-3 flex justify-center gap-2 font-bold text-indigo-600">
              <Link href="/games" className="px-3 py-2">
                Về trang trò chơi
              </Link>
              {!trial && (
                <Link href="/games/shop" className="px-3 py-2">
                  Cửa hàng
                </Link>
              )}
            </div>
          </div>
        </Overlay>
      )}
    </div>
  );
}

/** Out of sight, until the game loop puts it in its place. */
const AWAY = { transform: "translate3d(-300px, 0, 0)" };

/** Changes whenever the Stage looks different by more than where things are. */
const picture = (s: Stage) =>
  [s.nextId, s.bubbles.length, s.treats.length, s.critters.length, s.slowFor > 0, isGlowing(s)].join();

/**
 * For buttons used while playing. They work on press, because browsers drop the click of a tap that comes right
 * after a quick slide; a click without a press comes from the keyboard. Focus is given back to the game.
 */
const onPress = (act: () => void) => ({
  onPointerDown: act,
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => (e.detail === 0 ? act() : e.currentTarget.blur()),
});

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
