// MOBIL lane changes (Kesting, Treiber and Helbing 2007): a car moves over when what it gains, less the losses it
// causes the cars behind it weighted by its politeness, beats a threshold, and the car it pulls in front of never has
// to brake harder than bsafe.

/** Politeness: how much the cars behind count against its own gain. */
export const POLITENESS = .3;
/** Gain in m/s² a change must beat. */
export const THRESHOLD = .2;
/** Hardest braking, m/s², a change may ask of the new follower or of the car itself. */
export const BSAFE = 3;
/** Pull, m/s², toward the lane its next movement leaves from, or away from one a standing obstacle blocks: all of it
 * 30 m before the line or the obstacle, and nothing 200 m out. */
export const MANDATORY = 3;
const NEAR = 30;
/** Metres out at which the pull starts. */
export const FAR = 200;

/** The pull toward the lane a car needs, `toLine` metres short of the end of its lane (or of a standing obstacle in it). */
export const pull = (toLine: number) => MANDATORY * Math.min(1, Math.max(0, (FAR - toLine) / (FAR - NEAR)));

/** MOBIL's incentive: own gain plus politeness times the gains of the new and the old follower. */
export const incentive = (own: number, follower: number, old: number) => own + POLITENESS * (follower + old);
