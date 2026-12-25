/** Which bubble the learner is aiming at. Pure functions. */

import type { Bubble, Sky } from "@/lib/balloon/engine";

export type Point = { x: number; y: number };

/** Where the gun turns: from the left edge, and below the sky. */
export const GUN_X = 89;
const GUN_BELOW = 42;
const GUN_LENGTH = 46;
/** How far off a bubble a thumb may be and still aim at it. */
const FORGIVENESS = 12;

/** The gun's angle when aimed at a point, and where its mouth is then. */
export function aimAt(to: Point, sky: Sky): { angle: number; mouth: Point } {
  const y = sky.height + GUN_BELOW;
  const angle = Math.atan2(to.x - GUN_X, y - to.y);
  return { angle, mouth: { x: GUN_X + Math.sin(angle) * GUN_LENGTH, y: y - Math.cos(angle) * GUN_LENGTH } };
}

/** The ID of the bubble under a point, or just beside it. */
export function under(bubbles: Bubble[], at: Point): number | null {
  const edge = (b: Bubble) => Math.hypot(b.x - at.x, b.y - at.y) - b.size / 2;
  const best = closest(bubbles, edge);
  return best && edge(best) < FORGIVENESS ? best.id : null;
}

function closest(bubbles: Bubble[], distance: (b: Bubble) => number): Bubble | undefined {
  return bubbles.reduce<Bubble | undefined>((best, b) => (!best || distance(b) < distance(best) ? b : best), undefined);
}
export const nearest = (bubbles: Bubble[], at: Point) => closest(bubbles, (b) => Math.hypot(b.x - at.x, b.y - at.y));

/** The next bubble in the direction of an arrow key, straight ahead before off to the side. */
export function towards(bubbles: Bubble[], current: number | null, from: Point, way: Point) {
  const ahead = (b: Bubble) => (b.x - from.x) * way.x + (b.y - from.y) * way.y;
  const aside = (b: Bubble) => Math.abs((b.x - from.x) * way.y) + Math.abs((b.y - from.y) * way.x);
  return closest(
    bubbles.filter((b) => b.id !== current && ahead(b) > 10),
    (b) => ahead(b) + aside(b) * 2
  );
}
