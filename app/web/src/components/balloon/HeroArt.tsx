/** The Hero, what it can wear, and its guns. All of it is decoration. */

import type { Animal } from "@/lib/balloon/engine";
import { HEROES, type Gun, type Hat, type Outfit } from "@/lib/shop";
import { Chicken, Duck, Pig, Star } from "./art";

/** Each Hero stands in a box this big; its head top and eyes are where hats and glasses go. */
const BOX = { width: 92, height: 84 };
const HEROES_ART: Record<Animal, { Art: (props: { hit?: boolean }) => React.ReactNode; left: number; top: number; head: string; eyes: string }> = {
  pig: { Art: Pig, left: 0, top: 0, head: "64, 11", eyes: "66, 24" },
  duck: { Art: Duck, left: 0, top: 0, head: "58, 10", eyes: "66, 23" },
  chicken: { Art: Chicken, left: 3, top: 14, head: "67, 25", eyes: "71, 35" },
};

/** Drawn around (0, 0), the middle of its brim. */
const HATS: Record<Hat, React.ReactNode> = {
  party: (
    <g>
      <path d="M-12 2L2-30 14 2z" fill="#8b5cf6" />
      <path d="M-8-7l19-4M-3-18l10-3" stroke="#fde047" strokeWidth="4" />
      <circle cx="2" cy="-31" r="5" fill="#ec4899" />
    </g>
  ),
  conical: (
    <g>
      <path d="M-30 4Q0-10 30 4L1-22z" fill="#fde68a" stroke="#d97706" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M-20-2Q0-11 20-2M-11-10Q0-15 12-10" fill="none" stroke="#d97706" strokeWidth="1.2" />
    </g>
  ),
  crown: (
    <g>
      <path d="M-17 3l-3-20 11 9 9-15 9 15 11-9-3 20z" fill="#facc15" stroke="#d97706" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="0" cy="-3" r="3" fill="#ef4444" />
      <circle cx="-10" cy="-2" r="2" fill="#38bdf8" />
      <circle cx="10" cy="-2" r="2" fill="#38bdf8" />
    </g>
  ),
};

const Sunglasses = () => (
  <g>
    <path d="M-19-5h38" stroke="#0f172a" strokeWidth="3" />
    <path d="M-18-5h15c0 14-15 14-15 0zM3-5h15c0 14-15 14-15 0z" fill="#0f172a" />
    <path d="M-14-2l5 0M7-2l5 0" stroke="#fff" strokeWidth="2" opacity=".7" />
  </g>
);

export function HeroArt({ outfit: { hero, hat, sunglasses } }: { outfit: Outfit }) {
  const { Art, left, top, head, eyes } = HEROES_ART[hero];
  return (
    <div className="relative" style={BOX}>
      <div className="absolute" style={{ left, top }}>
        <Art />
      </div>
      <svg className="absolute inset-0 overflow-visible" {...BOX} aria-hidden>
        {sunglasses && (
          <g transform={`translate(${eyes})`}>
            <Sunglasses />
          </g>
        )}
        {hat && <g transform={`translate(${head}) rotate(8)`}>{HATS[hat]}</g>}
      </svg>
    </div>
  );
}

/** A hat or the sunglasses alone, for the Shop. */
export const Accessory = ({ id }: { id: Hat | "sunglasses" }) => (
  <svg width="70" height="46" viewBox="-35 -36 70 46" aria-hidden>
    {id === "sunglasses" ? (
      <g transform="translate(0, -10)">
        <Sunglasses />
      </g>
    ) : (
      HATS[id]
    )}
  </svg>
);

/** `beam`: the colours of the line a shot leaves behind. */
export const GUNS: Record<Gun, { body: string; shine: string; tip: string; beam: string[] }> = {
  bubble: { body: "#ec4899", shine: "#f9a8d4", tip: "#8b5cf6", beam: ["#fbcfe8"] },
  star: { body: "#2563eb", shine: "#93c5fd", tip: "#facc15", beam: ["#fde047"] },
  carrot: { body: "#f97316", shine: "#fdba74", tip: "#22c55e", beam: ["#fdba74"] },
  rainbow: { body: "#ffffff", shine: "#f0abfc", tip: "#06b6d4", beam: ["#fb7185", "#fde047", "#4ade80", "#60a5fa"] },
};

/** Turns around (15, 50), the middle of its round handle. */
export const GunArt = ({ gun }: { gun: Gun }) => (
  <svg width="30" height="64" viewBox="0 0 30 64" aria-hidden>
    <rect x="8" y="10" width="14" height="38" rx="6" fill={GUNS[gun].body} />
    <rect x="10.5" y="12" width="4" height="32" rx="2" fill={GUNS[gun].shine} />
    <rect x="5" y="4" width="20" height="10" rx="5" fill={GUNS[gun].tip} />
    <circle cx="15" cy="50" r="12" fill={GUNS[gun].tip} />
    <circle cx="15" cy="50" r="6" fill="#ffffffaa" />
  </svg>
);

/** What a gun shoots. */
export function Ammo({ gun, size = 30 }: { gun: Gun; size?: number }) {
  if (gun === "star") return <Star size={size} />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {gun === "carrot" ? (
        <>
          <path d="M9 7h6q2 0 1.5 2L13 21q-1 2-2 0L7.5 9Q7 7 9 7z" fill="#f97316" />
          <path d="M12 7L8 1M12 7V0M12 7l4-6" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M9 11h3M12 15h2" stroke="#c2410c" strokeWidth="1.3" />
        </>
      ) : (
        <>
          <circle cx="12" cy="12" r="10" fill={gun === "rainbow" ? "#a78bfa" : "#fbcfe8"} stroke="#fff" strokeWidth="2.5" />
          <circle cx="8.5" cy="8" r="2.6" fill="#fff" />
        </>
      )}
    </svg>
  );
}

export const GiftBox = () => (
  <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden>
    <rect x="6" y="20" width="36" height="24" rx="4" fill="#ec4899" />
    <rect x="3" y="13" width="42" height="11" rx="4" fill="#f472b6" />
    <path d="M20 13h8v31h-8z" fill="#fde047" />
    <path d="M24 13C14 14 10 3 17 3c5 0 7 10 7 10s2-10 7-10c7 0 3 11-7 10z" fill="none" stroke="#fde047" strokeWidth="4" />
  </svg>
);

export function HeroPicker({ outfit, choose }: { outfit: Outfit; choose: (hero: Animal) => void }) {
  return (
    <div role="group" aria-label="Nhân vật" className="mb-3 flex gap-2">
      {HEROES.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          aria-pressed={outfit.hero === id}
          onClick={() => choose(id)}
          className={`flex flex-1 flex-col items-center rounded-2xl border-4 pt-1 text-sm font-bold ${
            outfit.hero === id ? "border-pink-500 bg-pink-50" : "border-transparent bg-indigo-50"
          }`}
        >
          <span style={{ zoom: 0.6 }}>
            <HeroArt outfit={{ hero: id, hat: null, sunglasses: false, gun: "bubble" }} />
          </span>
          {name}
        </button>
      ))}
    </div>
  );
}
