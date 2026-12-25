/** One-off effects over the sky: shots, pops and praise. */

import type { Bubble } from "@/lib/balloon/engine";
import type { Point } from "./aiming";
import { Star } from "./art";

export type Effect = { id: number; at: Point } & (
  | { kind: "shot"; to: Point }
  | { kind: "pop"; bubble: Bubble; right: boolean }
  | { kind: "text"; text: string; bad?: boolean }
  | { kind: "praise"; text: string }
  | { kind: "hurt" }
);
export type NewEffect = Effect extends infer E ? (E extends Effect ? Omit<E, "id"> : never) : never;

/** Each bubble keeps its own colour. */
export const hue = (b: Bubble) => (b.id * 137) % 360;
const ring = (i: number, of: number, radius: number) => {
  const angle = (i / of) * Math.PI * 2;
  return { "--dx": `${Math.cos(angle) * radius}px`, "--dy": `${Math.sin(angle) * radius}px`, "--r": `${(i * 47) % 80}deg` };
};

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
          className={`bln-float text-2xl font-bold ${e.bad ? "text-rose-600" : "text-white"}`}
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
