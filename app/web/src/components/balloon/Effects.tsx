/** One-off effects over the sky: shots, pops and praise. */

import type { Critter, Sky, Target } from "@/lib/balloon/engine";
import type { Point } from "./aiming";
import { Coin, Diamond, Heart, Star } from "./art";
import { CritterHit } from "./CritterHit";
import { ring } from "./ring";

/** Something won, shown as a number and its picture. */
interface Gain {
  count: number;
  of: "coin" | "diamond" | "heart";
}
const PICTURE = { coin: Coin, diamond: Diamond, heart: Heart };

export type Effect = { id: number; at: Point } & (
  | { kind: "shot"; to: Point }
  | { kind: "pop"; bubble: Target; right: boolean }
  | { kind: "text"; text?: string; gain?: Gain; bad?: boolean }
  | { kind: "praise"; text: string }
  | { kind: "hurt" }
  | { kind: "critter"; critter: Critter; sky: Sky; calm: boolean }
  | { kind: "say"; text: string }
  /** Coins of this value flying into the purse. */
  | { kind: "coins"; value: number; to: Point }
);
export type NewEffect = Effect extends infer E ? (E extends Effect ? Omit<E, "id"> : never) : never;

/** Each bubble keeps its own colour. */
export const hue = (b: Target) => (b.id * 137) % 360;

export function EffectView({ effect: e }: { effect: Effect }) {
  const at = { left: e.at.x, top: e.at.y };
  switch (e.kind) {
    case "hurt":
      return <div className="bln-hurt" />;
    case "shot":
      return (
        <>
          <div className="bln-flash" style={at} />
          <div className="bln-ammo" style={{ ...at, "--dx": `${e.to.x - e.at.x}px`, "--dy": `${e.to.y - e.at.y}px` } as React.CSSProperties} />
        </>
      );
    case "text":
      return (
        <div
          className={`bln-float flex items-center gap-1 text-2xl font-bold ${e.bad ? "text-rose-600" : "text-white"}`}
          // Kept clear of the edges, where half of it would be cut off.
          style={{ left: `clamp(120px, ${e.at.x}px, 100% - 120px)`, top: e.at.y, textShadow: e.bad ? "0 0 6px #fff, 0 0 6px #fff" : "0 2px 6px #312e81" }}
        >
          {e.text}
          {e.gain && <GainView {...e.gain} />}
        </div>
      );
    case "say":
      return (
        <div className="bln-say" style={{ left: `clamp(80px, ${e.at.x}px, 100% - 80px)`, top: Math.max(118, e.at.y) }}>
          {e.text}
        </div>
      );
    case "coins":
      return Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          className="bln-coin"
          style={
            {
              ...at,
              animationDelay: `${i * 0.06}s`,
              "--sx": `${Math.cos(i * 1.05) * 46}px`,
              "--sy": `${Math.sin(i * 1.05) * 46}px`,
              "--dx": `${e.to.x - e.at.x}px`,
              "--dy": `${e.to.y - e.at.y}px`,
            } as React.CSSProperties
          }
        >
          <Coin size={26} value={e.value} />
        </div>
      ));
    case "critter":
      return <CritterHit critter={e.critter} sky={e.sky} calm={e.calm} />;
    case "praise":
      return (
        <div className="absolute" style={at}>
          {Array.from({ length: 22 }, (_, i) => (
            <div key={i} className="bln-fling" style={{ ...ring(i, 22, 55 + ((i * 37) % 80)), width: 11, height: 17, borderRadius: 3, background: `hsl(${i * 47} 90% 65%)` } as React.CSSProperties} />
          ))}
          <div className="bln-float text-4xl font-bold text-amber-200" style={{ textShadow: "0 3px 0 #db2777, 0 0 14px #312e81" }}>
            {e.text}
          </div>
        </div>
      );
    case "pop":
      return (
        <div className="absolute" style={at}>
          <div className="bln-ring" style={{ width: e.bubble.size, height: e.bubble.size, borderColor: e.right ? "#fff" : "#fb7185" }} />
          {e.right &&
            [0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="bln-fling" style={ring(i, 6, 80) as React.CSSProperties}>
                <Star size={20} fill={i % 2 ? "#f9a8d4" : "#fde047"} />
              </div>
            ))}
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="bln-drop" style={{ ...ring(i, 10, 62), background: e.right ? `hsl(${hue(e.bubble) + i * 24} 90% 80%)` : "#fb7185" } as React.CSSProperties} />
          ))}
        </div>
      );
  }
}

function GainView({ count, of }: Gain) {
  const Picture = PICTURE[of];
  return (
    <span className="ml-1 flex items-center gap-1">
      +{count}
      <Picture size={24} />
    </span>
  );
}
