/** What covers the sky while nothing is flying: before, during a pause, and after a Stage. */

import { Volume2 } from "lucide-react";
import { type Stage, shownMeaning } from "@/lib/balloon/engine";
import { speakEnglish } from "@/lib/speech";

export function IntroPanel({ stage, start }: { stage: Stage; start: () => void }) {
  return (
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
      <MainButton focus onClick={start}>
        Bắt đầu
      </MainButton>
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

export function EndPanel({ stage, saveFailed, replay }: { stage: Stage; saveFailed: boolean; replay: () => void }) {
  const won = stage.phase === "won";
  return (
    <>
      <h1 className="text-3xl font-bold">{won ? "Qua màn!" : "Hết mạng rồi"}</h1>
      <p className="mt-1 text-sm">
        {won ? `Bạn đã xong ${stage.total} từ.` : `Bạn đã xong ${stage.done}/${stage.total} từ. XP vẫn được giữ.`}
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
          Trình duyệt không lưu được một phần tiến độ của màn này.
        </p>
      )}
      {/* Not focused: a last press of Space must not skip this screen. */}
      <MainButton onClick={replay}>Chơi lại</MainButton>
    </>
  );
}

const MainButton = ({ onClick, focus, children }: { onClick: () => void; focus?: boolean; children: React.ReactNode }) => (
  <button type="button" autoFocus={focus} onClick={onClick} className="bln-button w-full bg-pink-600 py-3 text-xl text-white">
    {children}
  </button>
);

const Score = ({ name, value }: { name: string; value: React.ReactNode }) => (
  <div className="flex flex-col-reverse">
    <dt className="text-sm">{name}</dt>
    <dd className="text-3xl font-bold text-pink-600">{value}</dd>
  </div>
);
