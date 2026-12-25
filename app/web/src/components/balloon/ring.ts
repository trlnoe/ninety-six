/** CSS variables that send piece `i` out to its place in a ring. */
export const ring = (i: number, of: number, radius: number) => {
  const angle = (i / of) * Math.PI * 2;
  return { "--dx": `${Math.cos(angle) * radius}px`, "--dy": `${Math.sin(angle) * radius}px`, "--r": `${(i * 47) % 80}deg` };
};
