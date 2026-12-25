/** What covers the sky while nothing is flying: before, during a pause, and after a Stage. */

import Link from "next/link";
import { useRef } from "react";
import { Volume2 } from "lucide-react";
import { LISTENING_FROM, MAX_STARS, NEW_WORDS, PRICES, type Stage, canBuy, shownMeaning } from "@/lib/balloon/engine";
import { speakEnglish } from "@/lib/speech";
import type { Outfit } from "@/lib/shop";
import { Coin, Diamond, Star } from "./art";
import { HeroPicker } from "./HeroArt";

/**
 * Covers the game. It can appear under a finger that was still shooting, so a click counts
 * only if it was also pressed here. Clicks made with the keyboard have no `detail`.
 */
export function Overlay({ children }: { children: React.ReactNode }) {
  const pressed = useRef(false);
  return (
    <div
      data-ui
      className="absolute inset-0 flex overflow-auto bg-indigo-950/55 p-3"
      style={{ touchAction: "pan-y" }}
      onPointerDownCapture={() => {
        pressed.current = true;
      }}
      onClickCapture={(e) => {
        if (pressed.current || e.detail === 0) return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {children}
    </div>
  );
}

interface IntroProps {
  stage: Stage;
  trial: boolean;
  newWordsOn: boolean;
  setNewWordsOn: (on: boolean) => void;
  outfit: Outfit;
  setHero: (hero: Outfit["hero"]) => void;
  start: () => void;
}

export function IntroPanel({ stage, trial, newWordsOn, setNewWordsOn, outfit, setHero, start }: IntroProps) {
  return (
    <>
      <h1 className="text-3xl font-bold">Bắn bóng</h1>
      <p className="font-bold text-indigo-600">
        {trial ? "Chơi thử" : `Màn ${stage.number}`} · {stage.total} từ
      </p>
      <p className="mb-3 mt-1 text-sm">
        {trial
          ? "Đây là các từ của bài 1. Chơi thử không lưu điểm hay tiến độ."
          : "Đọc nghĩa tiếng Việt, rồi bắn quả bóng mang từ tiếng Anh đúng."}
        {stage.number >= LISTENING_FROM && " Nửa sau thì ngược lại: nghe từ tiếng Anh, rồi bắn nghĩa tiếng Việt."}
      </p>
      <HeroPicker outfit={outfit} choose={setHero} />
      {!trial && (
        <label className="mb-3 flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-indigo-50 px-4 py-3 text-left font-bold">
          <span>
            Học thêm từ mới
            <span className="block text-sm font-normal">
              {newWordsOn && stage.newWords.length === 0
                ? "Các bài tiếp theo không còn từ mới."
                : `Tối đa ${NEW_WORDS} từ mỗi màn, được nhiều XP hơn.`}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={newWordsOn}
            onChange={(e) => setNewWordsOn(e.target.checked)}
            className="h-6 w-6 shrink-0 accent-pink-600"
          />
        </label>
      )}
      {stage.newWords.length > 0 && (
        <ul className="mb-3 space-y-2" aria-label="Từ mới của màn này">
          {stage.newWords.map((w) => (
            <li key={w.id} className="flex items-center gap-2 rounded-2xl border-2 border-amber-200 bg-amber-50 py-1 pl-3 pr-1 text-left leading-tight">
              <div className="min-w-0 flex-1">
                <span className="text-lg font-bold">{w.lemma}</span>{" "}
                <span className="font-mono text-sm text-indigo-600">{w.ipa}</span> <b>{shownMeaning(w)}</b>
                {w.example && <span className="block text-sm">{w.example}</span>}
              </div>
              <button
                type="button"
                aria-label={`Nghe ${w.lemma}`}
                onClick={() => speakEnglish(w.lemma)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-pink-600 hover:bg-white"
              >
                <Volume2 className="h-6 w-6" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <details className="mb-3 rounded-2xl bg-indigo-50 px-4 py-3 text-left text-sm">
        <summary className="cursor-pointer font-bold">Cách chơi</summary>
        <ul className="mt-2 space-y-2">
          <li>
            <b>Điện thoại:</b> giữ để ngắm, trượt để đổi bóng, thả tay để bắn.
          </li>
          <li>
            <b>Máy tính:</b> bấm chuột vào bóng, hoặc dùng phím mũi tên rồi nhấn phím cách.
          </li>
          <li>Bắn nhầm hoặc để bóng đúng bay mất thì mất một mạng. Lần nhầm đầu tiên ở mỗi từ mới được tha.</li>
          {stage.number >= LISTENING_FROM && <li>Nếu bạn tắt âm thanh, từ cần nghe sẽ hiện thành chữ.</li>}
          <li>Mỗi từ đúng được 1 xu. Bắn trúng lợn, vịt, gà bay ngang thì được nhiều xu hơn.</li>
          <li>Đúng 4 từ liền thì có bóng kim cương bay lên. Xu mua được trợ giúp, kim cương mua được thêm một mạng.</li>
          <li>Từ nào nhầm sẽ được hỏi lại ở cuối màn, không mất mạng.</li>
        </ul>
      </details>
      {/* Always in reach, however long the cards are. */}
      <div className="sticky -bottom-3 bg-white pb-3">
        <MainButton focus onClick={start}>
          Bắt đầu
        </MainButton>
      </div>
    </>
  );
}

export const PausedPanel = ({ resume }: { resume: () => void }) => (
  <>
    <h1 className="mb-4 text-3xl font-bold">Tạm dừng</h1>
    <MainButton focus onClick={resume}>
      Chơi tiếp
    </MainButton>
  </>
);

interface EndProps {
  stage: Stage;
  trial: boolean;
  saveFailed: boolean;
  revive: () => void;
  playAgain: () => void;
  /** Null after the last Stage. */
  playNext: (() => void) | null;
}

export function EndPanel({ stage, trial, saveFailed, revive, playAgain, playNext }: EndProps) {
  const won = stage.phase === "won";
  return (
    <>
      <h1 className="text-3xl font-bold">{won ? "Qua màn!" : "Hết mạng rồi"}</h1>
      {won && !trial && (
        <div className="my-2 flex justify-center gap-1" role="img" aria-label={`Được ${stage.lives} trên ${MAX_STARS} sao`}>
          {Array.from({ length: MAX_STARS }, (_, i) => (
            <Star key={i} size={48} fill={i < stage.lives ? "#fbbf24" : "#e2e8f0"} />
          ))}
        </div>
      )}
      <p className="mt-1 text-sm">
        {won ? (trial || playNext ? "Bạn đã bắn đúng tất cả các từ." : "Bạn đã qua màn cuối cùng!") : `Bạn đã trả lời ${stage.done} từ.`}{" "}
        {trial ? "Đây là chơi thử nên không lưu gì." : !won && "XP, xu và kim cương vẫn được giữ."}
      </p>
      <dl className="my-4 flex flex-wrap justify-center gap-x-7 gap-y-2">
        {!trial && <Score name="XP" value={`+${stage.xp}`} />}
        {!trial && <Score name={<Coin size={26} />} label="Xu" value={`+${stage.earned.coins}`} />}
        {!trial && <Score name={<Diamond size={26} />} label="Kim cương" value={`+${stage.earned.diamonds}`} />}
        <Score name="Combo" value={stage.bestCombo} />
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
          Trình duyệt không lưu được một phần tiến độ của màn này.
        </p>
      )}
      {!won && (
        <button
          type="button"
          disabled={!canBuy(stage, "revive")}
          onClick={revive}
          className="bln-button mb-3 flex w-full items-center justify-center gap-1.5 bg-sky-200 py-3 text-lg text-sky-950"
        >
          Hồi sinh {PRICES.revive.diamonds} <Diamond /> <span className="text-sm">(bạn có {stage.money.diamonds})</span>
        </button>
      )}
      {/* Not focused: a last press of Space must not skip this screen. */}
      {won && !trial && playNext ? (
        <>
          <MainButton onClick={playNext}>Màn tiếp theo</MainButton>
          <button type="button" onClick={playAgain} className="mt-3 w-full rounded-2xl bg-indigo-50 px-4 py-3 font-bold text-indigo-700">
            Chơi lại
          </button>
        </>
      ) : (
        <MainButton onClick={playAgain}>Chơi lại</MainButton>
      )}
      {trial && (
        <Link href="/games/words" className="mt-3 block rounded-2xl bg-indigo-50 px-4 py-3 font-bold text-indigo-700">
          Đánh dấu từ đã gặp để chơi thật
        </Link>
      )}
    </>
  );
}

const MainButton = ({ onClick, focus, children }: { onClick: () => void; focus?: boolean; children: React.ReactNode }) => (
  <button type="button" autoFocus={focus} onClick={onClick} className="bln-button w-full bg-pink-600 py-3 text-xl text-white">
    {children}
  </button>
);

const Score = ({ name, label, value }: { name: React.ReactNode; label?: string; value: React.ReactNode }) => (
  <div className="flex flex-col-reverse">
    <dt className="flex h-7 items-center justify-center text-sm" aria-label={label}>
      {name}
    </dt>
    <dd className="text-3xl font-bold text-pink-600">{value}</dd>
  </div>
);
