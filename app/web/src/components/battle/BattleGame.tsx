"use client";

import "../balloon/balloon.css";
import "./battle.css";
import Link from "next/link";
import { Baloo_2 } from "next/font/google";
import { useCallback, useEffect, useRef, useState } from "react";
import { Music, Pause, Volume2, VolumeX } from "lucide-react";
import { stopAudio } from "@/lib/audio";
import type { GameWord } from "@/lib/balloon/engine";
import { hush, sounds } from "@/lib/balloon/sounds";
import { hurryMusic, pauseMusic, playMusic, stopMusic } from "@/lib/music";
import {
  type Battle,
  type BattleEvent,
  type Happening,
  MAX_HEARTS,
  MONSTER_HEALTH,
  PRICES,
  canBuy,
  type Sentence,
  allPlaced,
  isTyped,
  monsterOf,
  timeLeft,
  walkSeconds,
  createBattle,
  step,
} from "@/lib/battle/engine";
import { answerLine } from "@/lib/battle/marking";
import { changeMoney, chooseHero, getBelongings, markWordState, recordBattleAnswer, recordBattleMiss, recordBattleStars } from "@/lib/db";
import { speakEnglish } from "@/lib/speech";
import type { Hero, Outfit } from "@/lib/shop";
import type { Money } from "@/lib/types";
import { Coin, Diamond, Heart } from "../balloon/art";
import { HeroArt } from "../balloon/HeroArt";
import { Overlay, PausedPanel } from "../balloon/panels";
import { Worm, Zombie } from "./art";
import { EndPanel, IntroPanel } from "./panels";

const font = Baloo_2({
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700"],
  variable: "--bln-font",
});

/** How long the English of a right sentence stays up. */
const RIGHT_MS = 2200;

const PRAISE: Record<number, string> = { 3: "Hay quá!", 5: "Tuyệt vời!" };

/** A slow frame must not make the Monster leap. */
const LONGEST_FRAME = 0.05;
/** How long the Monster eats the Hero before it pops out again. */
const EAT_MS = 1500;
/** In the last seconds before the Monster arrives, it trembles and the clock ticks. */
const HURRY_SECONDS = 3;
/** Room the Hero takes at the left of the fight, in pixels. */
const HERO_ROOM = 96;

/** The learner asked their device for less motion. */
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface BattleGameProps {
  /** Which Stage, 1 to 10. */
  number: number;
  /** The sentences it may ask (see the engine). */
  sentences: Sentence[];
  /** All the learner's words, for distractor Tiles and the New Word. */
  words: GameWord[];
  /** Lessons to take the New Word from, best first; empty for none. */
  newFrom: string[];
  /** Each lesson's declared names. */
  names: Record<string, string[]>;
  /** Lesson 1's sentences: nothing is saved. */
  trial: boolean;
  /** What the learner has before the Stage. */
  money: Money;
  newWordsOn: boolean;
  setNewWordsOn: (on: boolean) => void;
  /** The Hero, dressed as the learner left it. */
  outfit: Outfit;
  setOutfit: (outfit: Outfit) => void;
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
  { help: "hint", name: "Gợi ý", look: "bg-amber-200 text-amber-950" },
  { help: "freeze", name: "Đóng băng", look: "bg-sky-200 text-sky-950" },
] as const;

/** What was just answered, shown for a moment. */
interface Said {
  id: number;
  text: string;
  praise?: string;
}

/** One Stage. The rules live in the engine; this draws them, plays them aloud and saves what was earned. */
export function BattleGame(props: BattleGameProps) {
  const { number, sentences, words, newFrom, names, trial, money, outfit, setOutfit, muted, setMuted, musicOn, setMusicOn, playAgain, playNext } = props;
  const [battle, setBattle] = useState<Battle>(() => createBattle({ number, sentences, words, newFrom, names, money, random: Math.random }));
  const live = useRef(battle);
  const [said, setSaid] = useState<Said | null>(null);
  const [hurt, setHurt] = useState(0);
  const [hit, setHit] = useState(0);
  /** The Monster has reached the Hero and is eating it, for a moment. */
  const [eating, setEating] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);
  /** A Diamond was just won for a row of right sentences. */
  const [gift, setGift] = useState(0);
  const mute = useRef(muted);
  mute.current = muted;
  const hero = useRef<HTMLDivElement>(null);
  const monster = useRef<HTMLDivElement>(null);
  const arena = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const typing = useRef<HTMLTextAreaElement>(null);
  /** Stage 10: what the learner is typing. */
  const [text, setText] = useState("");
  const walker = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);

  const save = useCallback(
    (write: () => Promise<unknown>) => {
      if (!trial) write().catch(() => setSaveFailed(true));
    },
    [trial],
  );

  /** The Hero leaps at the Monster, which flinches. */
  const attack = useCallback(() => {
    setHit((n) => n + 1);
    setTimeout(() => setHit((n) => n - 1), 600);
    if (calm()) return;
    hero.current?.animate([{ transform: "none" }, { transform: "translateX(70px) rotate(8deg)", offset: 0.4 }, { transform: "none" }], {
      duration: 450,
      easing: "ease-out",
    });
    monster.current?.animate(
      [
        { transform: "none" },
        { transform: "translateX(14px)", offset: 0.45 },
        { transform: "translateX(-6px)", offset: 0.7 },
        { transform: "none" },
      ],
      { duration: 450, delay: 150 },
    );
  }, []);

  /** The Monster bites, the Hero vanishes into its mouth, and pops out again unhurt. */
  const eat = useCallback(() => {
    setEating((n) => n + 1);
    setTimeout(() => setEating((n) => n - 1), EAT_MS);
    if (calm()) return;
    monster.current?.animate(
      [{ transform: "none" }, { transform: "scale(1.2)", offset: 0.15 }, { transform: "scale(.92)", offset: 0.3 }, { transform: "none" }],
      { duration: 700 },
    );
    hero.current?.animate(
      [
        { transform: "none", opacity: 1 },
        { transform: "translateX(40px) scale(.25) rotate(-25deg)", opacity: 0, offset: 0.25 },
        { transform: "translateX(40px) scale(.25)", opacity: 0, offset: 0.7 },
        { transform: "translateY(-24px) scale(1.15)", opacity: 1, offset: 0.85 },
        { transform: "none", opacity: 1 },
      ],
      { duration: EAT_MS, easing: "ease-out" },
    );
  }, []);

  /** Turn what happened into sound, animation and saved progress. */
  const react = useCallback(
    (happened: Happening[]) => {
      const play = (sound: () => void) => {
        if (!mute.current) sound();
      };
      const { combo } = live.current;
      for (const h of happened) {
        switch (h.type) {
          case "introduced":
            save(() => markWordState(h.word.id, "seen"));
            break;
          case "right": {
            // The Model Sentence as written: the Tiles have lost its capitals and inner punctuation.
            const english = h.sentence.accepted[0];
            const id = Date.now();
            setSaid({
              id,
              text: english,
              praise: h.firstTry ? PRAISE[combo] : undefined,
            });
            setTimeout(() => setSaid((s) => (s?.id === id ? null : s)), RIGHT_MS);
            attack();
            play(() => sounds.right(combo));
            play(() => speakEnglish(h.sentence.accepted[0]));
            if (h.firstTry) save(() => recordBattleAnswer(h.sentence.word.id, h.xp));
            break;
          }
          case "mineWasRight":
            attack();
            play(sounds.heart);
            break;
          case "missed":
            save(() => recordBattleMiss(h.sentence.word.id));
            if (h.reached) {
              eat();
              play(sounds.chomp);
            }
            if (!h.free) {
              setHurt((n) => n + 1);
              setTimeout(() => setHurt((n) => n - 1), 500);
            }
            if (!calm())
              answer.current?.animate(
                [0, 8, -8, 5, 0].map((x) => ({
                  transform: `translateX(${x}px)`,
                })),
                { duration: 300 },
              );
            if (!h.reached) play(sounds.missed);
            break;
          case "money":
            save(() => changeMoney(h.change));
            if (h.change.diamonds > 0) {
              const id = Date.now() + 1;
              setGift(id);
              setTimeout(() => setGift((g) => (g === id ? 0 : g)), 1200);
              play(sounds.diamond);
            }
            break;
          case "bought":
            play(h.help === "revive" ? sounds.heart : sounds.bought);
            break;
          case "won":
            save(() => recordBattleStars(live.current.number, h.stars));
            play(sounds.won);
            break;
          case "lost":
            play(sounds.lost);
            break;
        }
      }
    },
    [attack, eat, save],
  );

  const send = useCallback(
    (event: BattleEvent) => {
      const { battle: next, happened } = step(live.current, event);
      live.current = next;
      // While the Monster only walks, moving it is enough: the loop below does that.
      if (event.type !== "tick" || happened.length) setBattle(next);
      react(happened);
    },
    [react],
  );

  // The game loop: the Monster walks while the learner builds, and steps back after reaching the Hero.
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let shown = 0;
    /** The whole seconds left when the clock last ticked aloud. */
    let ticked = 0;
    let wasFrozen = false;
    let wasHurried = false;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const seconds = Math.min(LONGEST_FRAME, (now - last) / 1000);
      last = now;
      const b = live.current;
      const walking = b.phase === "play" && !b.miss;
      if (walking) send({ type: "tick", seconds });
      if (!arena.current || !walker.current) return;
      // The last seconds: the Monster trembles and the clock ticks.
      const left = timeLeft(live.current);
      const frozen = walking && live.current.frozenFor > 0;
      const hurry = walking && !frozen && !live.current.miss && left <= HURRY_SECONDS;
      walker.current.classList.toggle("btl-hurry", hurry);
      if (hurry !== wasHurried) hurryMusic(hurry);
      wasHurried = hurry;
      walker.current.classList.toggle("btl-frozen", frozen);
      // The freeze is sold again once it is over.
      if (wasFrozen && !frozen) setBattle(live.current);
      wasFrozen = frozen;
      if (hurry && Math.ceil(left) !== ticked) {
        ticked = Math.ceil(left);
        if (!mute.current) sounds.tick();
      } else if (!hurry) ticked = 0;
      const room = arena.current.clientWidth - HERO_ROOM - walker.current.offsetWidth;
      const target = (live.current.walked / walkSeconds(live.current)) * Math.max(0, room);
      // Forwards in step with the clock; back again in a quick hop.
      shown = target >= shown ? target : shown + (target - shown) * Math.min(1, seconds * 8);
      walker.current.style.transform = `translateX(${-shown}px)`;
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      hurryMusic(false);
    };
  }, [send]);

  // Leaving the tab pauses, so that nothing happens while the learner is away. The Shop may have been visited meanwhile.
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

  // Escape pauses, Backspace takes the last Tile back, Enter checks or goes on.
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const { phase, miss, placed } = live.current;
      if (e.key === "Escape" && (phase === "play" || phase === "paused")) {
        send({ type: phase === "play" ? "pause" : "resume" });
        return;
      }
      if (phase !== "play" || (e.target as HTMLElement).closest("input, textarea")) return;
      if (e.key === "Backspace" && !miss && placed.length) {
        e.preventDefault();
        send({ type: "remove", tile: placed[placed.length - 1] });
      } else if (e.key === "Enter" && !e.repeat && !(e.target as HTMLElement).closest("button, a")) {
        e.preventDefault();
        send({ type: miss ? "next" : "check" });
      }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [send]);

  const { phase, sentence, tiles, placed, miss } = battle;

  // Music while playing; it holds during a pause and stops at the end. The sound button silences it too, the music button only it.
  useEffect(() => {
    if (phase === "play" && !muted && musicOn) playMusic(monsterOf(number));
    else if (phase === "paused" || phase === "intro" || muted || !musicOn) pauseMusic();
    else stopMusic();
  }, [phase, muted, musicOn, number]);
  useEffect(() => stopMusic, []);
  const typed = isTyped(battle);

  // Each new sentence starts with an empty box; a pause keeps what was typed.
  useEffect(() => setText(""), [battle.asked.length]);
  useEffect(() => {
    if (phase === "play" && !miss) typing.current?.focus();
  }, [battle.asked.length, phase, miss]);

  // A phone keyboard covers the bottom of the screen: the game shrinks to what is left, so the sentence and the
  // Monster stay in sight.
  useEffect(() => {
    const view = window.visualViewport;
    const el = root.current;
    if (!typed || !view || !el) return;
    const fit = () => {
      el.style.top = `${view.offsetTop}px`;
      el.style.height = `${view.height}px`;
      el.style.bottom = "auto";
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, [typed]);
  const textOf = (id: number) => tiles.find((t) => t.id === id)!.text;
  const shown = placed.map(textOf);
  const line = answerLine(shown);
  const setHero = (h: Hero) => {
    setOutfit({ ...outfit, hero: h });
    save(() => chooseHero(h));
    if (!muted) sounds[h]();
  };
  const pill = "flex items-center gap-1 rounded-full bg-emerald-950/45 px-2.5 py-1 text-base font-bold text-white";
  /** Help to buy with Coins; none in a trial, which has no money. */
  const helpRow = !trial && (
    <div className="mt-3 flex gap-2 text-sm">
      {HELP.map(({ help, name, look }) => (
        <button
          key={help}
          type="button"
          aria-label={`${name}, ${PRICES[help].coins} xu`}
          disabled={!canBuy(battle, help, text)}
          onClick={() => send(help === "hint" ? { type: "hint", text } : { type: help })}
          className={`bln-button flex h-11 flex-1 items-center justify-center gap-1 whitespace-nowrap ${look}`}
        >
          {name} {PRICES[help].coins}
          <Coin size={16} />
        </button>
      ))}
    </div>
  );

  return (
    <div
      ref={root}
      className={`btl-scene ${font.variable} fixed inset-0 z-40 overflow-y-auto`}
      data-testid="battle-game"
      data-phase={phase}
      data-sentence={sentence.word.id}
    >
      {hurt > 0 && <div className="btl-hurt" />}
      <div className="mx-auto flex min-h-full max-w-xl flex-col p-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className={pill} role="img" aria-label={`Còn ${battle.hearts} mạng`}>
            {Array.from({ length: MAX_HEARTS }, (_, i) => (
              <Heart key={i} off={i >= battle.hearts} />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <span className={pill}>{trial ? "Chơi thử" : `${battle.xp} XP`}</span>
            {!trial && (
              // One above the other on a phone, where savings of any size must not push the buttons off the screen.
              <div className="flex gap-1.5 max-[480px]:flex-col max-[480px]:gap-0.5">
                <div className={`${pill} py-0.5 text-sm`} role="img" aria-label={`${battle.money.coins} xu`}>
                  <Coin size={18} /> {battle.money.coins}
                </div>
                <div className={`${pill} py-0.5 text-sm`} role="img" aria-label={`${battle.money.diamonds} kim cương`}>
                  <Diamond size={18} /> {battle.money.diamonds}
                </div>
              </div>
            )}
            <button
              type="button"
              aria-label={musicOn ? "Tắt nhạc" : "Bật nhạc"}
              aria-pressed={!musicOn}
              onClick={() => setMusicOn(!musicOn)}
              className={`${pill} h-11 w-11 justify-center`}
            >
              <span className="relative flex">
                <Music className="h-5 w-5" />
                {!musicOn && <span className="absolute left-1/2 top-1/2 h-0.5 w-7 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded bg-current" />}
              </span>
            </button>
            <button
              type="button"
              aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
              onClick={() => {
                if (!muted) {
                  stopAudio();
                  hush();
                }
                setMuted(!muted);
              }}
              className={`${pill} h-11 w-11 justify-center`}
            >
              {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            <button
              type="button"
              aria-label="Tạm dừng"
              onClick={() => send({ type: "pause" })}
              className={`${pill} h-11 w-11 justify-center`}
            >
              <Pause className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* The fight: the Hero on the left, the Monster and its health on the right. */}
        <div ref={arena} className="relative mt-1 flex h-36 items-end justify-between px-1 max-[380px]:h-32">
          <div ref={hero} className="relative z-10">
            <HeroArt outfit={outfit} />
          </div>
          {eating > 0 && (
            <span className="bln-prompt pointer-events-none absolute left-20 top-12 z-20 text-3xl font-bold text-rose-600" style={{ textShadow: "0 2px 0 #fff" }}>
              Ăm!
            </span>
          )}
          {gift > 0 && (
            <span
              key={gift}
              className="btl-float left-1/2 top-10 flex items-center gap-1 text-2xl font-bold text-sky-700"
              style={{ textShadow: "0 2px 0 #fff" }}
            >
              +1 <Diamond size={30} />
            </span>
          )}
          {said?.praise && (
            <div
              key={said.id}
              className="bln-prompt absolute left-1/2 top-2 -translate-x-1/2 text-2xl font-bold text-amber-300"
              style={{ textShadow: "0 2px 4px #14532d" }}
            >
              {said.praise}
            </div>
          )}
          <div ref={walker} className="relative flex flex-col items-center">
            <div
              className="mb-1 flex gap-0.5 rounded-full bg-emerald-950/45 p-1"
              role="progressbar"
              aria-label="Máu của quái vật"
              aria-valuenow={battle.health}
              aria-valuemax={MONSTER_HEALTH}
            >
              {Array.from({ length: MONSTER_HEALTH }, (_, i) => (
                <span
                  key={i}
                  className={`h-2.5 w-4 rounded-full transition-colors duration-300 ${i < battle.health ? "bg-rose-500" : "bg-white/40"}`}
                />
              ))}
            </div>
            <div ref={monster}>
              <div
                className={`h-24 w-40 ${hit || eating ? "" : phase === "play" && !miss ? "btl-walk" : "btl-idle"}`}
                style={{ transform: "scaleX(-1)" }}
              >
                {monsterOf(number) === "zombie" ? (
                  <Zombie hit={hit > 0} eating={eating > 0} className="h-full w-full" />
                ) : (
                  <Worm hit={hit > 0} eating={eating > 0} className="h-full w-full" />
                )}
              </div>
            </div>
            {hit > 0 && (
              <span className="btl-float left-1/2 top-6 text-3xl font-bold text-rose-600" style={{ textShadow: "0 2px 0 #fff" }}>
                −1
              </span>
            )}
          </div>
        </div>

        {/* What to translate, or the English just built. */}
        <div
          key={`${sentence.word.id}-${battle.asked.length}`}
          aria-live="polite"
          className="bln-prompt mt-2 rounded-2xl bg-white px-4 py-3 text-center font-bold leading-snug text-emerald-950 shadow-lg"
        >
          {phase !== "intro" && battle.kind === "replay" && (
            <span className="mr-2 inline-block rounded-full bg-amber-300 px-2 py-0.5 align-middle text-xs">Hỏi lại</span>
          )}
          {phase !== "intro" && battle.kind === "new" && (
            <span className="mr-2 inline-block rounded-full bg-amber-300 px-2 py-0.5 align-middle text-xs">Từ mới: {sentence.word.lemma}</span>
          )}
          <span className="text-xl">{phase === "intro" ? "..." : sentence.vi}</span>
        </div>
        <p className="mt-1 min-h-6 text-center text-sm font-bold text-emerald-900" aria-live="polite">
          {said && (
            <button type="button" onClick={() => speakEnglish(said.text)} className="inline-flex items-center gap-1">
              <Volume2 className="h-4 w-4 shrink-0 text-pink-600" aria-hidden /> Đúng rồi! {said.text}
            </button>
          )}
        </p>

        {typed ? (
          <form
            className="mt-1 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send({ type: "type", text });
            }}
          >
            <textarea
              ref={typing}
              value={miss ? miss.built.join(" ") : text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              disabled={!!miss || phase !== "play"}
              rows={2}
              lang="en"
              aria-label="Gõ câu tiếng Anh"
              placeholder="Gõ câu tiếng Anh..."
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="done"
              className={`min-w-0 flex-1 resize-none rounded-2xl border-b-4 bg-white px-3 py-2 text-lg font-bold text-emerald-950 outline-none focus-visible:ring-4 focus-visible:ring-pink-400 ${
                miss ? "border-rose-400 bg-rose-50" : "border-emerald-700/30"
              }`}
            />
            {!miss && (
              <button type="submit" disabled={!text.trim()} className="bln-button shrink-0 bg-pink-600 px-4 text-lg text-white">
                Kiểm tra
              </button>
            )}
          </form>
        ) : (
          // The sentence being built: tap a Tile to take it back.
          <div
            ref={answer}
            role="group"
            aria-label={`Câu của bạn: ${line || "chưa có ô nào"}`}
            className={`mt-1 flex min-h-[7.5rem] flex-wrap content-start items-start gap-2 rounded-2xl border-b-4 p-2 ${
              miss ? "border-rose-400 bg-rose-50/90" : "border-emerald-700/30 bg-white/45"
            }`}
          >
            {placed.map((id, i) => {
              const text = i === 0 ? line.split(" ")[0] : textOf(id);
              const end = allPlaced(battle) && i === placed.length - 1 ? sentence.mark : "";
              return (
                <button
                  key={id}
                  type="button"
                  disabled={!!miss}
                  aria-label={`Bỏ ${textOf(id)}`}
                  onClick={() => send({ type: "remove", tile: id })}
                  className="btl-tile"
                >
                  {text}
                  {end}
                </button>
              );
            })}
          </div>
        )}

        {miss ? (
          <div role="alert" className="mt-3 rounded-2xl bg-white p-3 text-center shadow-lg">
            <p className="text-sm font-bold text-rose-600">
              {miss.reached ? "Bị quái vật ăn mất rồi!" : "Chưa đúng."} {miss.costHeart && "−1 mạng."} Câu mẫu:
            </p>
            <button
              type="button"
              onClick={() => speakEnglish(sentence.accepted[0])}
              className="mx-auto mt-1 flex items-center gap-1.5 text-lg font-bold text-emerald-950"
            >
              <Volume2 className="h-5 w-5 shrink-0 text-pink-600" aria-label="Nghe" />
              {sentence.accepted[0]}
            </button>
            <div className="mt-3 flex gap-2">
              {!miss.reached && (
                <button
                  type="button"
                  onClick={() => send({ type: "mineWasRight" })}
                  className="bln-button flex-1 bg-amber-200 px-2 py-3 text-amber-950"
                >
                  Câu của tui cũng đúng
                </button>
              )}
              <button
                type="button"
                autoFocus
                onClick={() => send({ type: "next" })}
                className="bln-button flex-1 bg-pink-600 px-2 py-3 text-white"
              >
                Tiếp tục
              </button>
            </div>
          </div>
        ) : typed ? (
          <>
            {battle.clue && (
              <p className="mt-2 text-center font-bold text-emerald-950" aria-live="polite">
                Gợi ý: từ thứ {battle.clue.at + 1} bắt đầu bằng &quot;{battle.clue.letter}&quot;
              </p>
            )}
            {helpRow}
          </>
        ) : (
          <>
            {/* The Tiles to choose from. A placed one leaves its gap, so nothing jumps around. */}
            <div role="group" aria-label="Các ô chữ" className="mt-3 flex flex-wrap justify-center gap-2">
              {tiles.map((t) =>
                placed.includes(t.id) ? (
                  <span key={t.id} className="btl-gap" aria-hidden>
                    <span className="btl-tile invisible block">{t.text}</span>
                  </span>
                ) : (
                  <button key={t.id} type="button" onClick={() => send({ type: "place", tile: t.id })} className="btl-tile">
                    {t.text}
                  </button>
                ),
              )}
            </div>
            {helpRow}
            <div className="mt-auto pt-4">
              <button
                type="button"
                disabled={!placed.length}
                onClick={() => send({ type: "check" })}
                className="bln-button w-full bg-pink-600 py-3 text-xl text-white"
              >
                Kiểm tra
              </button>
            </div>
          </>
        )}
      </div>

      {phase !== "play" && (
        // Above the Hero, which stands in front of the Monster.
        <div className="absolute inset-0 z-20">
          <Overlay>
            <div className="bln-prompt m-auto w-full max-w-md rounded-3xl bg-white p-5 text-center text-emerald-950 shadow-2xl">
              {phase === "intro" && (
                <IntroPanel
                  battle={battle}
                  trial={trial}
                  newWordsOn={props.newWordsOn}
                  setNewWordsOn={props.setNewWordsOn}
                  hero={outfit.hero}
                  setHero={setHero}
                  start={() => send({ type: "start" })}
                />
              )}
              {phase === "paused" && <PausedPanel resume={() => send({ type: "resume" })} />}
              {(phase === "won" || phase === "lost") && (
                <EndPanel
                  battle={battle}
                  trial={trial}
                  saveFailed={saveFailed}
                  revive={() => send({ type: "revive" })}
                  playAgain={playAgain}
                  playNext={playNext}
                />
              )}
              <div className="mt-3 flex justify-center gap-2 font-bold text-emerald-700">
                <Link href="/games" className="px-3 py-2">
                  Về trang trò chơi
                </Link>
                <Link href="/games/shop" className="px-3 py-2">
                  Cửa hàng
                </Link>
              </div>
            </div>
          </Overlay>
        </div>
      )}
    </div>
  );
}
