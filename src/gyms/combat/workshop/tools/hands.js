// Hands: grab-and-throw plus a squeeze that pops organs (port concept of
// ../wumpus-torture-simulator/src/tools/hands.js, MIT © 2026 winchxyz).
// The grab itself lives in game.onDown → ragdoll.grab.
export const HANDS = {
  id: 'hands', name: 'Hands', icon: '✋',
  update(dt, game) {
    if (game._drag?.seg && !game._drag.organ && !game._drag.lip) game.gore.squeeze(game._drag.p, dt * 2.2);
  },
};
