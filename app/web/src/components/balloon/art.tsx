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

/** The default Hero. */
export const Pig = () => (
  <svg width="92" height="84" viewBox="0 0 92 84" aria-hidden>
    <path d="M9 48c-8 0-8-10-2-10 5 0 4 8-1 7" fill="none" stroke="#f472b6" strokeWidth="3.5" strokeLinecap="round" />
    <rect x="20" y="64" width="11" height="16" rx="5" fill="#f472b6" />
    <rect x="50" y="64" width="11" height="16" rx="5" fill="#f472b6" />
    <ellipse cx="38" cy="50" rx="30" ry="23" fill="#f9a8d4" />
    <path d="M10 56c8 16 46 18 56 0-4 14-14 19-28 19S14 69 10 56z" fill="#f472b6" opacity=".6" />
    <path d="M44 16c-4-10 6-14 13-6zM70 9c8-7 16 0 10 9z" fill="#ec4899" />
    <circle cx="63" cy="30" r="22" fill="#fbcfe8" />
    <ellipse cx="74" cy="35" rx="11" ry="9" fill="#f472b6" />
    <ellipse cx="70.5" cy="35" rx="2" ry="3.2" fill="#9d174d" />
    <ellipse cx="78" cy="35" rx="2" ry="3.2" fill="#9d174d" />
    <circle cx="57" cy="25" r="4.2" fill="#1e293b" />
    <circle cx="58.5" cy="23.5" r="1.5" fill="#fff" />
    <circle cx="75" cy="22" r="4.2" fill="#1e293b" />
    <circle cx="76.5" cy="20.5" r="1.5" fill="#fff" />
    <circle cx="52" cy="36" r="4" fill="#fb7185" opacity=".55" />
    <path d="M62 46c3 3 8 3 11 0" fill="none" stroke="#9d174d" strokeWidth="2" strokeLinecap="round" />
  </svg>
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
