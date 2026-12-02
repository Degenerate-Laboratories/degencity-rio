/** Resolves when the first frame is up. Loads the first frame does not need (the sharp sky, the traffic lanes, the
 * story car) wait for it, so they do not share the connection with the loads it does need. */
let done!: () => void;
export const booted = new Promise<void>(resolve => { done = resolve; });
export const bootDone = () => done();
