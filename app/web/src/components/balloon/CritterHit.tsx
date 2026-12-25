/** What a Critter does once it is shot: silly, and never hurt. */

import { useEffect, useRef, useState } from "react";
import { type Animal, type Critter, CRITTER_SIZE, type Sky, critterSpeed } from "@/lib/balloon/engine";
import type { Point } from "./aiming";
import { Chick, Chicken, Duck, Egg, Heart, Pig } from "./art";
import { ring } from "./ring";

interface Look {
  Art: (props: { hit?: boolean }) => React.ReactNode;
  says: string[];
  /** How far below its centre it says so: clear of what it does next. */
  sayBelow: number;
}

export const CRITTERS: Record<Animal, Look> = {
  pig: { Art: (props) => <Pig wings {...props} />, sayBelow: 118, says: ["Ụt ịt?!", "Chóng mặt quá!", "Ủa alo?!", "Xì hơi rồiii!"] },
  duck: { Art: Duck, sayBelow: -43, says: ["Yêu quá đi!", "Quạc quạc, moa!", "Thương ghê!"] },
  chicken: { Art: Chicken, sayBelow: -43, says: ["Cục ta cục tác!", "Ơ, đẻ trứng!"] },
};

/** From a Critter's centre to the edge of its drawing. */
const HALF = CRITTER_SIZE / 2 + 4;
/** As in balloon.css: the egg drops, hatches and fades. */
const EGG_SECONDS = 2.6;
/** After a hit, the duck and the chicken stroll on a little slower. */
const STROLL = 0.65;
const FPS = 30;
const SWELL_SECONDS = 0.7;
const WHIZZ_SECONDS = 1.9;
const PUFF_EVERY = 0.11;

interface Frame extends Point {
  zoom: number;
  turn: number;
}

/** The pig swells like a balloon, whizzes round in loops as the air escapes, then shoots off the top. */
function pigFlight({ x, y, way }: Critter, sky: Sky): Frame[] {
  const frames: Frame[] = [];
  const dt = 1 / FPS;
  for (let t = 0; t < SWELL_SECONDS; t += dt) {
    frames.push({ x, y, zoom: 1 + t * 1.1 + Math.sin(t * 45) * 0.05, turn: Math.sin(t * 30) * 0.12 });
  }
  const top = Math.min(100, sky.height * 0.3);
  for (let t = 0; y > -CRITTER_SIZE; t += dt) {
    const angle = t * 8.5 * way;
    x = Math.max(50, Math.min(sky.width - 50, x + Math.cos(angle) * 480 * dt));
    y = t < WHIZZ_SECONDS ? Math.max(top, Math.min(sky.height * 0.6, y + Math.sin(angle) * 420 * dt)) : y - 750 * dt;
    frames.push({ x, y, zoom: Math.max(0.55, 1.77 - t * 0.7), turn: t * 15 });
  }
  return frames;
}

/** How long the learner can watch it, in milliseconds. */
export function hitLasts(critter: Critter, sky: Sky): number {
  if (critter.animal === "pig") return (pigFlight(critter, sky).length / FPS) * 1000;
  return Math.max(EGG_SECONDS, walk(critter, sky).seconds) * 1000;
}

/** Off the screen, with room for three ducklings behind. */
function walk({ x, way }: Pick<Critter, "x" | "way">, sky: Sky) {
  const distance = (way === 1 ? sky.width - x : x) + 170;
  return { distance, seconds: distance / (critterSpeed(sky) * STROLL) };
}

export function CritterHit({ critter, sky, calm }: { critter: Critter; sky: Sky; calm: boolean }) {
  const { animal, way, x, y } = critter;
  const mover = useRef<HTMLDivElement>(null);
  const [flight] = useState(() => (animal === "pig" && !calm ? pigFlight(critter, sky) : []));

  useEffect(() => {
    if (calm) return;
    const at = (p: Point) => `translate3d(${p.x - HALF}px, ${p.y - HALF}px, 0)`;
    if (animal === "pig") {
      mover.current!.animate(
        flight.map((f) => ({ transform: `${at(f)} rotate(${f.turn}rad) scale(${f.zoom})` })),
        { duration: (flight.length / FPS) * 1000, fill: "forwards" }
      );
    } else {
      const { distance, seconds } = walk({ x, way }, sky);
      mover.current!.animate([{ transform: at({ x, y }) }, { transform: at({ x: x + way * distance, y }) }], {
        duration: seconds * 1000,
        fill: "forwards",
      });
    }
  }, [animal, way, x, y, sky, calm, flight]);

  const { Art } = CRITTERS[animal];
  return (
    <>
      {animal === "duck" && (
        <div className="absolute" style={{ left: x, top: y }}>
          {Array.from({ length: 22 }, (_, i) => (
            <div key={i} className="bln-fling" style={ring(i, 22, 55 + ((i * 37) % 80)) as React.CSSProperties}>
              <Heart size={14 + ((i * 13) % 9) * 2} />
            </div>
          ))}
        </div>
      )}
      {flight.map((f, i) => {
        const seconds = i / FPS - SWELL_SECONDS;
        // One puff of air each time this many seconds have gone by.
        const puffs = seconds > 0 && Math.floor(seconds / PUFF_EVERY) !== Math.floor((seconds - 1 / FPS) / PUFF_EVERY);
        return puffs && <div key={i} className="bln-puff" style={{ left: f.x, top: f.y, animationDelay: `${i / FPS}s` }} />;
      })}
      <div
        ref={mover}
        className={`absolute left-0 top-0 ${calm ? "bln-fade" : ""}`}
        style={{ width: HALF * 2, height: HALF * 2, transform: `translate3d(${x - HALF}px, ${y - HALF}px, 0)` }}
      >
        <div style={{ transform: `scaleX(${way})` }}>
          {animal === "duck" &&
            [0, 1, 2].map((i) => (
              <div key={i} className="bln-baby" style={{ left: -40 - i * 36, animationDelay: `-${i * 0.13}s` }}>
                <Duck />
              </div>
            ))}
          <div className={animal === "pig" ? "" : "bln-hop"}>
            <Art hit />
          </div>
        </div>
      </div>
      {animal === "chicken" && (
        <div className="bln-egg" style={{ left: x, top: y + 14 }}>
          <div className="bln-shell">
            <Egg />
          </div>
          <div className="bln-chick">
            <Chick />
          </div>
        </div>
      )}
    </>
  );
}
