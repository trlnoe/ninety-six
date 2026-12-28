/** The Sentence Battle's Monsters. Our own cartoon drawings: nothing hurts more than a squint. */

/** How a Monster looks: `hit` when attacked, `eating` when it has reached the Hero. */
interface MonsterProps {
  hit?: boolean;
  eating?: boolean;
  className?: string;
}

/** The worm of Stages 1–5. */
export const Worm = ({ hit = false, eating = false, className = "h-full" }: MonsterProps) => (
  <svg viewBox="0 0 200 100" className={className} aria-hidden>
    {[
      [48, 74],
      [68, 66],
      [89, 72],
      [110, 64],
    ].map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r="16" fill="#a3e635" stroke="#4d7c0f" strokeWidth="2.5" />
    ))}
    <path d="M128 26l-6-14M146 25l7-13" stroke="#4d7c0f" strokeWidth="3" strokeLinecap="round" />
    <circle cx="122" cy="11" r="4" fill="#f472b6" />
    <circle cx="154" cy="11" r="4" fill="#f472b6" />
    <circle cx="137" cy="48" r="25" fill="#bef264" stroke="#4d7c0f" strokeWidth="2.5" />
    {hit ? (
      <path
        d="M123 40l10 5-10 5M151 40l-10 5 10 5"
        fill="none"
        stroke="#1e293b"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ) : (
      <>
        <circle cx="129" cy="43" r="7" fill="#fff" />
        <circle cx="147" cy="43" r="7" fill="#fff" />
        <circle cx="131" cy="44" r="3" fill="#1e293b" />
        <circle cx="149" cy="44" r="3" fill="#1e293b" />
      </>
    )}
    {eating ? (
      <g>
        <ellipse cx="139" cy="61" rx="13" ry="11" fill="#7f1d1d" stroke="#1e293b" strokeWidth="2.5" />
        <path d="M130 54l3 5 3-5 3 5 3-5 3 5 3-5" fill="#fff" stroke="#fff" strokeWidth="1" strokeLinejoin="round" />
        <ellipse cx="140" cy="66" rx="6" ry="3.5" fill="#f472b6" />
      </g>
    ) : hit ? (
      <ellipse cx="138" cy="61" rx="6" ry="5" fill="#1e293b" />
    ) : (
      <path d="M127 58q11 9 22 0" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
    )}
  </svg>
);

/** The zombie of Stages 6–10: a sleepy green fellow in a torn shirt, arms out. */
export const Zombie = ({ hit = false, eating = false, className = "h-full" }: MonsterProps) => (
  <svg viewBox="0 0 200 100" className={className} aria-hidden>
    {/* Legs and shoes */}
    <path d="M114 80v14M132 80v14" stroke="#475569" strokeWidth="9" strokeLinecap="round" />
    <ellipse cx="117" cy="96" rx="9" ry="4" fill="#78350f" />
    <ellipse cx="135" cy="96" rx="9" ry="4" fill="#78350f" />
    {/* Arms reaching forward, behind the shirt */}
    <path d="M128 54h46M120 62h50" stroke="#86b38a" strokeWidth="9" strokeLinecap="round" />
    <circle cx="177" cy="54" r="6" fill="#86b38a" stroke="#3f6212" strokeWidth="2" />
    <circle cx="173" cy="62" r="6" fill="#86b38a" stroke="#3f6212" strokeWidth="2" />
    {/* Torn shirt */}
    <path d="M106 50h40l2 32-6-4-5 5-6-5-6 5-6-5-6 4-7-4z" fill="#8b5cf6" stroke="#5b21b6" strokeWidth="2" strokeLinejoin="round" />
    <path d="M118 60l6 6M134 70l5-5" stroke="#5b21b6" strokeWidth="2" strokeLinecap="round" />
    {/* Head, with messy hair and a stitch */}
    <circle cx="126" cy="30" r="21" fill="#a3c9a8" stroke="#3f6212" strokeWidth="2.5" />
    <path d="M108 20q4-14 18-12q6-6 13 2q8 1 7 10" fill="#334155" />
    <path d="M110 34h6M112 31v6M114 31v6" stroke="#3f6212" strokeWidth="1.6" strokeLinecap="round" />
    {hit ? (
      <path d="M121 24l8 5-8 5M146 24l-8 5 8 5" fill="none" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    ) : (
      <>
        <circle cx="128" cy="28" r="6.5" fill="#fff" />
        <circle cx="142" cy="29" r="4.5" fill="#fff" />
        <circle cx="130" cy="29" r="2.6" fill="#1e293b" />
        <circle cx="143" cy="30" r="2" fill="#1e293b" />
        <path d="M122 21q6-3 11 0" stroke="#3f6212" strokeWidth="2" fill="none" strokeLinecap="round" />
      </>
    )}
    {eating ? (
      <g>
        <ellipse cx="137" cy="42" rx="9" ry="7.5" fill="#7f1d1d" stroke="#1e293b" strokeWidth="2" />
        <path d="M130 37l2.5 4 2.5-4 2.5 4 2.5-4 2.5 4" fill="#fff" stroke="#fff" strokeWidth="1" strokeLinejoin="round" />
      </g>
    ) : hit ? (
      <ellipse cx="136" cy="42" rx="5" ry="4" fill="#1e293b" />
    ) : (
      <path d="M129 41q7 4 14-1" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
    )}
  </svg>
);
