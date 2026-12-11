// Features switched off by default. Each can be turned on from the address bar for review, e.g. /?clubs.
const query = typeof location === "undefined" ? new URLSearchParams() : new URLSearchParams(location.search);

export const flags = {
  /** The two nightclubs, Pluma Dourada and Clube Órion (dancers, tips). Off for the OpenGame entry, whose rules ask
   * for no sexual content. Off, neither building has a door, sign or room: each is an ordinary city block. */
  clubs: query.has("clubs"),
};
