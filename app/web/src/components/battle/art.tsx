/** The Sentence Battle's Monsters. Our own cartoon drawings: nothing hurts more than a squint. */

/** The worm of Stages 1–5. `hit`: it has just been attacked. */
export const Worm = ({ hit = false, className = "h-full" }: { hit?: boolean; className?: string }) => (
  <svg viewBox="0 0 200 100" className={className} aria-hidden>
    {[[48, 74], [68, 66], [89, 72], [110, 64]].map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r="16" fill="#a3e635" stroke="#4d7c0f" strokeWidth="2.5" />
    ))}
    <path d="M128 26l-6-14M146 25l7-13" stroke="#4d7c0f" strokeWidth="3" strokeLinecap="round" />
    <circle cx="122" cy="11" r="4" fill="#f472b6" />
    <circle cx="154" cy="11" r="4" fill="#f472b6" />
    <circle cx="137" cy="48" r="25" fill="#bef264" stroke="#4d7c0f" strokeWidth="2.5" />
    {hit ? (
      <path d="M123 40l10 5-10 5M151 40l-10 5 10 5" fill="none" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    ) : (
      <>
        <circle cx="129" cy="43" r="7" fill="#fff" />
        <circle cx="147" cy="43" r="7" fill="#fff" />
        <circle cx="131" cy="44" r="3" fill="#1e293b" />
        <circle cx="149" cy="44" r="3" fill="#1e293b" />
      </>
    )}
    {hit ? (
      <ellipse cx="138" cy="61" rx="6" ry="5" fill="#1e293b" />
    ) : (
      <path d="M127 58q11 9 22 0" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
    )}
  </svg>
);
