/** What the learner is aiming at. Pure functions. */

import type { Sky, Shootable } from "@/lib/balloon/engine";

export type Point = { x: number; y: number };

/** Where the gun turns: from the left edge, and below the sky. */
export const GUN_X = 89;
const GUN_BELOW = 42;
const GUN_LENGTH = 46;
/** How far off a target a thumb may be and still aim at it. */
const FORGIVENESS = 12;

/** The gun's angle when aimed at a point, and where its mouth is then. */
export function aimAt(to: Point, sky: Sky): { angle: number; mouth: Point } {
  const y = sky.height + GUN_BELOW;
  const angle = Math.atan2(to.x - GUN_X, y - to.y);
  return { angle, mouth: { x: GUN_X + Math.sin(angle) * GUN_LENGTH, y: y - Math.cos(angle) * GUN_LENGTH } };
}

/** The ID of the target under a point, or just beside it. */
export function under(targets: Shootable[], at: Point): number | null {
  const edge = (t: Shootable) => Math.hypot(t.x - at.x, t.y - at.y) - t.size / 2;
  const best = closest(targets, edge);
  return best && edge(best) < FORGIVENESS ? best.id : null;
}

function closest(targets: Shootable[], distance: (t: Shootable) => number): Shootable | undefined {
  return targets.reduce<Shootable | undefined>((best, t) => (!best || distance(t) < distance(best) ? t : best), undefined);
}
export const nearest = (targets: Shootable[], at: Point) => closest(targets, (t) => Math.hypot(t.x - at.x, t.y - at.y));

/** The next target in the direction of an arrow key, straight ahead before off to the side. */
export function towards(targets: Shootable[], current: number | null, from: Point, way: Point) {
  const ahead = (t: Shootable) => (t.x - from.x) * way.x + (t.y - from.y) * way.y;
  const aside = (t: Shootable) => Math.abs((t.x - from.x) * way.y) + Math.abs((t.y - from.y) * way.x);
  return closest(
    targets.filter((t) => t.id !== current && ahead(t) > 10),
    (t) => ahead(t) + aside(t) * 2
  );
}
