/** How far the clock of this device is from that of the town, when it is really wrong; otherwise 0. */
let off = 0;
/** A device a few seconds off is right enough: a header says whole seconds, and it has travelled. */
const RIGHT_MS = 5000, SAME_MS = 3000;

/** The hour of the town, heard in an answer. */
export function hearClock(town: number, here = Date.now()): void {
  const far = town - here;
  if (Number.isNaN(far) || Math.abs(far - off) <= SAME_MS) return;
  off = Math.abs(far) <= RIGHT_MS ? 0 : far;
}
/**
 * The hour to compare with the hours that the server gives (when the fish bite again, when a duel ends). With Date.now() a device one
 * hour behind waited one hour more in front of a closed button.
 */
export const townNow = (): number => Date.now() + off;
