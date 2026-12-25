/** Hand-drawn SVG art for the Balloon Game. All of it is decoration. */

export const Heart = ({ size = 22, off = false }: { size?: number; off?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <path
      d="M12 21C5 15.5 2 12 2 8a5.2 5.2 0 0 1 10-2 5.2 5.2 0 0 1 10 2c0 4-3 7.5-10 13z"
      fill={off ? "#ffffff55" : "#ff4d6d"}
      stroke="#fff"
      strokeWidth="1.5"
    />
    {!off && <ellipse cx="7.5" cy="7.5" rx="2" ry="1.4" fill="#fff" opacity=".7" transform="rotate(-35 7.5 7.5)" />}
  </svg>
);

export const Star = ({ size = 22, fill = "#fde047" }: { size?: number; fill?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <path
      d="M12 1.5l3.2 6.8 7.3.9-5.4 5 1.5 7.3-6.6-3.7-6.6 3.7 1.5-7.3-5.4-5 7.3-.9z"
      fill={fill}
      stroke="#fff"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export const Diamond = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M6 3h12l4 6-10 13L2 9z" fill="#38bdf8" />
    <path d="M6 3h12l-3 6H9z" fill="#bae6fd" />
    <path d="M9 9h6l-3 13z" fill="#7dd3fc" />
    <path d="M2 9h7l3 13z" fill="#0ea5e9" />
    <path d="M6 3h12l4 6-10 13L2 9z" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinejoin="round" /></svg>
);

/** Bronze for 5, silver for 10, gold for 20: rim and face. */
const METAL: Record<number, [string, string]> = { 5: ["#b45309", "#f0a868"], 10: ["#64748b", "#e2e8f0"], 20: ["#f59e0b", "#fcd34d"] };

export const Coin = ({ size = 22, value = 20 }: { size?: number; value?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="10.5" fill={METAL[value][0]} />
    <circle cx="12" cy="11.3" r="9.5" fill={METAL[value][1]} />
    <circle cx="12" cy="11.3" r="6.8" fill="none" stroke={METAL[value][0]} strokeWidth="1.5" />
    <path d="M12 7.300l1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.5-2.5 1.5.6-2.800L8 10.200l2.8-.3z" fill={METAL[value][0]} /></svg>
);

/** Closed, happy eyes. */
const Smile = ({ x, y }: { x: number; y: number }) => <path d={`M${x - 5} ${y + 2}q5-8 10 0`} fill="none" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />;

const Dizzy = ({ x, y }: { x: number; y: number }) => <><circle cx={x} cy={y} r="7.5" fill="#fff" stroke="#1e293b" strokeWidth="1.5" />
    <path d={`M${x} ${y}c2-2 4 1 2 3s-6 1-6-3 5-7 9-4`} fill="none" stroke="#1e293b" strokeWidth="1.8" strokeLinecap="round" /></>;

/** The default Hero. With wings, a Critter. `hit` is how it looks once shot: silly, never hurt. */
export const Pig = ({ wings = false, hit }: { wings?: boolean; hit?: boolean }) => (
  <svg width="92" height="84" viewBox="0 0 92 84" aria-hidden>
    <path d="M9 48c-8 0-8-10-2-10 5 0 4 8-1 7" fill="none" stroke="#f472b6" strokeWidth="3.5" strokeLinecap="round" />
    <rect x="20" y="64" width="11" height="16" rx="5" fill="#f472b6" />
    <rect x="50" y="64" width="11" height="16" rx="5" fill="#f472b6" />
    <ellipse cx="38" cy="50" rx="30" ry="23" fill="#f9a8d4" />
    <path d="M10 56c8 16 46 18 56 0-4 14-14 19-28 19S14 69 10 56z" fill="#f472b6" opacity=".6" />
    <path d="M44 16c-4-10 6-14 13-6z" fill="#ec4899" />
    <path d="M70 9c8-7 16 0 10 9z" fill="#ec4899" />
    <circle cx="63" cy="30" r="22" fill="#fbcfe8" />
    <ellipse cx="74" cy="35" rx="11" ry="9" fill="#f472b6" />
    <ellipse cx="70.5" cy="35" rx="2" ry="3.2" fill="#9d174d" />
    <ellipse cx="78" cy="35" rx="2" ry="3.2" fill="#9d174d" />
    {hit ? <><Dizzy x={56} y={24} />
    <Dizzy x={74} y={21} /></> : <><circle cx="57" cy="25" r="4.2" fill="#1e293b" />
    <circle cx="58.5" cy="23.5" r="1.5" fill="#fff" />
    <circle cx="75" cy="22" r="4.2" fill="#1e293b" />
    <circle cx="76.5" cy="20.5" r="1.5" fill="#fff" /></>}
    <circle cx="52" cy="36" r="4" fill="#fb7185" opacity=".55" />{hit ? <><ellipse cx="68" cy="48" rx="5" ry="4.5" fill="#9d174d" />
    <path d="M66 49h7v5a3.5 3.5 0 0 1-7 0z" fill="#fb7185" /></> : <path d="M62 46c3 3 8 3 11 0" fill="none" stroke="#9d174d" strokeWidth="2" strokeLinecap="round" />}
    {wings && <g className="bln-wing"><path d="M24 44C14 24 26 14 40 20c10 5 10 18 4 26-6 5-16 5-20-2z" fill="#fff" stroke="#e2e8f0" strokeWidth="1.5" /></g>}
  </svg>
);

export const Duck = ({ hit }: { hit?: boolean }) => (
  <svg width="92" height="84" viewBox="0 0 92 84" aria-hidden>
    <path d="M6 48c-6-8 2-14 8-8 8 6 10 4 16 4h34c14 0 18 12 12 22-6 12-20 16-34 16C22 82 10 68 6 48z" fill="#facc15" />
    <path d="M14 62c10 16 46 18 60 2-6 13-18 18-32 18-14 0-24-8-28-20z" fill="#eab308" />
    <circle cx="60" cy="28" r="21" fill="#fde047" />
    <path d="M56 8c0-6 6-8 8-3 4-3 8 1 4 5z" fill="#facc15" />
    <path d="M76 26c8-3 16 0 15 5s-10 6-16 3z" fill="#fb923c" />{hit ? <Smile x={66} y={23} /> : <><circle cx="67" cy="23" r="4.8" fill="#1e293b" />
    <circle cx="68.8" cy="21.2" r="1.7" fill="#fff" /></>}
    <circle cx="60" cy="34" r="4" fill="#fb7185" opacity=".5" />
    <path d="M24 54c6-8 24-8 28 2-4 12-24 12-28-2z" fill="#fde047" stroke="#eab308" strokeWidth="2" />
  </svg>
);

export const Chicken = ({ hit }: { hit?: boolean }) => (
  <svg width="86" height="70" viewBox="0 0 86 70" aria-hidden>
    <path d="M12 34C2 28 2 16 6 12c4 6 9 5 14 12z" fill="#fb923c" />
    <path d="M9 38C0 36 0 27 2 23c5 4 10 3 15 8z" fill="#f97316" />
    <ellipse cx="38" cy="40" rx="27" ry="20" fill="#fff" />
    <path d="M14 46c8 12 40 14 50-2-6 22-42 24-50 2z" fill="#e2e8f0" />
    <path d="M50 36C52 18 56 10 65 10s14 8 12 18-10 18-20 18z" fill="#fff" />
    <path d="M58 11c-2-6 3-9 5-5 1-6 7-6 7-1 4-3 8 1 4 7z" fill="#ef4444" />
    <path d="M77 22l9 4-9 4z" fill="#f59e0b" />
    <path d="M74 31c5 0 5 9 1 9s-4-6-1-9z" fill="#ef4444" />
    {hit ? <Smile x={68} y={21} /> : <><circle cx="69" cy="21" r="4.5" fill="#1e293b" />
    <circle cx="70.5" cy="19.5" r="1.5" fill="#fff" /></>}<circle cx="63" cy="28" r={hit ? 4.5 : 3} fill="#fb7185" opacity=".7" />
    <path d="M32 59v8m-4 0h8M46 59v8m-4 0h8" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
    <g className="bln-wing"><path d="M24 36c4-14 22-14 28 0-6 14-22 14-28 0z" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="1.5" /></g>
  </svg>
);

export const Egg = () => (
  <svg width="34" height="42" viewBox="0 0 34 42" aria-hidden><path d="M17 2c9 0 14 14 14 23S25 40 17 40 3 34 3 25 8 2 17 2z" fill="#fff7ed" stroke="#fed7aa" strokeWidth="2" />
    <circle cx="12" cy="18" r="2.5" fill="#fdba74" />
    <circle cx="21" cy="27" r="2" fill="#fdba74" /></svg>
);

/** Still sitting in its shell. */
export const Chick = () => (
  <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden><path d="M8 34l4-5 5 5 6-5 6 5 6-5 5 5c0 8-8 12-16 12S8 42 8 34z" fill="#fff7ed" stroke="#fed7aa" strokeWidth="1.5" />
    <circle cx="24" cy="21" r="14" fill="#fde047" />
    <path d="M22 8q2-7 5-1" stroke="#facc15" strokeWidth="3" fill="none" strokeLinecap="round" />
    <circle cx="18.5" cy="19" r="2.5" fill="#1e293b" />
    <circle cx="29.5" cy="19" r="2.5" fill="#1e293b" />
    <path d="M21 23h6l-3 4z" fill="#fb923c" />
    <circle cx="14" cy="24" r="2.5" fill="#fb7185" opacity=".6" />
    <circle cx="34" cy="24" r="2.5" fill="#fb7185" opacity=".6" /></svg>
);

/** Turns around (15, 50), the middle of its round handle. */
export const Gun = () => (
  <svg width="30" height="64" viewBox="0 0 30 64" aria-hidden>
    <rect x="8" y="10" width="14" height="38" rx="6" fill="#ec4899" />
    <rect x="10.5" y="12" width="4" height="32" rx="2" fill="#f9a8d4" />
    <rect x="5" y="4" width="20" height="10" rx="5" fill="#8b5cf6" />
    <circle cx="15" cy="50" r="12" fill="#8b5cf6" />
    <circle cx="15" cy="50" r="6" fill="#ffffffaa" />
  </svg>
);
