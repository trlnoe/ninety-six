/** Which calendar day it is for learners: Vietnam time (GMT+7), whatever the device's time zone. */

const GMT7_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** YYYY-MM-DD in GMT+7. Vietnam has no daylight saving time. */
export function dayOf(time: Date): string {
  return new Date(time.getTime() + GMT7_MS).toISOString().slice(0, 10);
}

export const today = () => dayOf(new Date());
export const yesterday = () => dayOf(new Date(Date.now() - DAY_MS));
