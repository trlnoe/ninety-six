/** What covers the battle before it starts and after it ends. */

import { Volume2 } from "lucide-react";
import { type Battle, MAX_STARS, MONSTER_HEALTH, isTyped, monsterOf } from "@/lib/battle/engine";
import { HEROES } from "@/lib/shop";
import { speakEnglish } from "@/lib/speech";
import type { Hero } from "@/lib/shop";
import { Star } from "../balloon/art";
import { HeroPicker } from "../balloon/HeroArt";
import { MainButton, Score } from "../balloon/panels";

interface IntroProps {
  battle: Battle;
  hero: Hero;
  setHero: (hero: Hero) => void;
  start: () => void;
}

export function IntroPanel({ battle, hero, setHero, start }: IntroProps) {
  const extras = battle.tiles.some((t) => t.extra);
  const typed = isTyped(battle);
  const name = HEROES.find((h) => h.id === hero)!.name;
  return (
    <>
      <h1 className="text-3xl font-bold">Đấu câu</h1>
      <p className="font-bold text-emerald-700">
        Màn {battle.number} · {MONSTER_HEALTH} câu
      </p>
      <p className="mb-3 mt-1 text-sm">
        {typed
          ? "Màn cuối: đọc câu tiếng Việt, rồi tự gõ cả câu tiếng Anh. Câu dài ngắn lẫn lộn."
          : "Đọc câu tiếng Việt, rồi ghép các ô chữ thành câu tiếng Anh để tấn công quái vật."}
        {extras && " Có vài ô chữ thừa: đừng dùng chúng."}
        {` Nhanh lên: ${monsterOf(battle.number) === "zombie" ? "zombie" : "con sâu"} đang bò tới ăn ${name.toLowerCase()} đấy!`}
      </p>
      <HeroPicker hero={hero} choose={setHero} />
      <details className="mb-3 rounded-2xl bg-emerald-50 px-4 py-3 text-left text-sm">
        <summary className="cursor-pointer font-bold">Cách chơi</summary>
        <ul className="mt-2 space-y-2">
          {typed ? (
            <>
              <li>Gõ xong thì nhấn Enter hoặc bấm &quot;Kiểm tra&quot;.</li>
              <li>
                Không cần lo chữ hoa, dấu câu hay cách viết tắt: &quot;don&apos;t&quot; và &quot;do not&quot; đều được. Nhưng phải đúng
                chính tả.
              </li>
            </>
          ) : (
            <>
              <li>Chạm vào ô chữ để đặt vào câu, chạm lần nữa để lấy ra. Xong thì bấm &quot;Kiểm tra&quot;.</li>
              <li>
                <b>Máy tính:</b> dùng phím Tab và Enter để chọn ô, phím xoá lùi để lấy ô cuối ra.
              </li>
              <li>Không cần lo chữ hoa và dấu câu: trò chơi tự thêm.</li>
            </>
          )}
          <li>Mỗi câu đúng đánh quái vật mất một máu. Sai thì mất một mạng, và câu đó được hỏi lại ở cuối màn, không mất mạng.</li>
          <li>Nếu câu bạn ghép cũng đúng, bấm &quot;Câu của tui cũng đúng&quot; để lấy lại mạng. Khi đó không được XP.</li>
          <li>
            Quái vật đi tới từ đầu mỗi câu: câu càng dài, nó đi càng lâu. Nếu nó tới nơi, nó ăn {name.toLowerCase()} (rồi nhả ra), bạn mất
            một mạng và câu đó được hỏi lại ở cuối màn.
          </li>
        </ul>
      </details>
      {/* Always in reach, however long the panel is. */}
      <div className="sticky -bottom-3 bg-white pb-3">
        <MainButton focus onClick={start}>
          Bắt đầu
        </MainButton>
      </div>
    </>
  );
}

interface EndProps {
  battle: Battle;
  saveFailed: boolean;
  playAgain: () => void;
  /** Null after the last Stage. */
  playNext: (() => void) | null;
}

export function EndPanel({ battle, saveFailed, playAgain, playNext }: EndProps) {
  const won = battle.phase === "won";
  const done = MONSTER_HEALTH - battle.health;
  return (
    <>
      <h1 className="text-3xl font-bold">{won ? "Thắng rồi!" : "Hết mạng rồi"}</h1>
      {won && (
        <div className="my-2 flex justify-center gap-1" role="img" aria-label={`Được ${battle.hearts} trên ${MAX_STARS} sao`}>
          {Array.from({ length: MAX_STARS }, (_, i) => (
            <Star key={i} size={48} fill={i < battle.hearts ? "#fbbf24" : "#e2e8f0"} />
          ))}
        </div>
      )}
      <p className="mt-1 text-sm">
        {won
          ? playNext
            ? "Bạn đã đánh bại quái vật."
            : "Bạn đã qua màn cuối cùng!"
          : `Bạn đã ghép đúng ${done} trên ${MONSTER_HEALTH} câu. XP vẫn được giữ.`}
      </p>
      <dl className="my-4 flex flex-wrap justify-center gap-x-7 gap-y-2">
        <Score name="XP" value={`+${battle.xp}`} />
        <Score name="Combo" value={battle.bestCombo} />
      </dl>
      {battle.missed.length > 0 && (
        <div className="mb-4 rounded-2xl bg-emerald-50 p-3 text-left">
          <h2 className="mb-1 font-bold">Cần ôn lại</h2>
          {battle.missed.map((s) => (
            <button
              key={s.word.id}
              type="button"
              onClick={() => speakEnglish(s.accepted[0])}
              className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-white"
            >
              <Volume2 className="h-5 w-5 shrink-0 text-pink-600" aria-label="Nghe" />
              <span className="min-w-0">
                <b>{s.accepted[0]}</b>
                <span className="block text-sm">{s.vi}</span>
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
      {/* Not focused: a last press of Enter must not skip this screen. */}
      {won && playNext ? (
        <>
          <MainButton onClick={playNext}>Màn tiếp theo</MainButton>
          <button type="button" onClick={playAgain} className="mt-3 w-full rounded-2xl bg-emerald-50 px-4 py-3 font-bold text-emerald-800">
            Chơi lại
          </button>
        </>
      ) : (
        <MainButton onClick={playAgain}>Chơi lại</MainButton>
      )}
    </>
  );
}
