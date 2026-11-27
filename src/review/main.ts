import "./shell.css";
import { mountMuseum } from "./museum";

const app = document.querySelector<HTMLDivElement>("#app")!;
const publicReview = import.meta.env.MODE === "public";

app.innerHTML = `
  <a class="skip-link" href="#review-content">Skip to content</a>
  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="#museum" aria-label="DegenCity Rio museum">
        <i class="brand-mark" aria-hidden="true"></i><span>DEGENCITY <strong>RIO</strong></span>
      </a>
      <nav class="main-nav" aria-label="Review areas">
        <a href="#museum" data-place="museum">Museum</a>
        <a href="#map" data-place="map">Map</a>
        <a href="#zoo" data-place="zoo">Zoo</a>
        <a href="#gym" data-place="gym">Gym</a>
        ${publicReview ? '<a href="/devblog/">Devblog</a>' : ""}
      </nav>
      <button class="notes-open" type="button">Review notes</button>
    </div>
  </header>
  <main id="review-content" class="review-content" tabindex="-1"></main>
  <footer class="site-footer">
    <div><strong>DegenCity Rio</strong><span>${publicReview ? "Development review" : "Local preproduction review"}</span></div>
    <a href="https://rystorm.com/blog/gyms-zoos-museums-your-documentation-should-be-in-game" target="_blank" rel="noreferrer">Museum, zoo and gym reference</a>
  </footer>
  <dialog class="notes-dialog" aria-labelledby="notes-title">
    <form method="dialog">
      <div class="notes-heading">
        <h2 id="notes-title">Review notes</h2>
        <button type="submit" class="outline-button">Close</button>
      </div>
    </form>
    <label for="review-notes">Notes for this exhibit <span id="notes-context"></span></label>
    <textarea id="review-notes" rows="7" maxlength="4000" placeholder="What should change?"></textarea>
    <div class="notes-actions">
      <button class="solid-button" id="copy-note" type="button">Copy feedback</button>
      <span id="notes-status" role="status"></span>
    </div>
  </dialog>
`;

type Place = "museum" | "map" | "zoo" | "gym";

const gymRooms = [
  { id: "controls", name: "Systems", load: async () => (await import("./gym")).mountGym },
  { id: "effects", name: "Explosions", load: async () => (await import("./effects-gym")).mountEffectsGym },
  { id: "marina", name: "Marina", load: async () => (await import("./marina-gym")).mountMarinaGym },
  { id: "cash-only", name: "Cash Only", load: async () => (await import("./cash-gym")).mountCashGym },
  { id: "animation", name: "Animation", load: async () => (await import("./animation-gym")).mountAnimationGym },
  { id: "crowd-spike", name: "Crowd spike", load: async () => (await import("./crowd-spike")).mountCrowdSpike },
] as const;

const main = app.querySelector<HTMLElement>("main")!;
const dialog = app.querySelector<HTMLDialogElement>(".notes-dialog")!;
const notes = app.querySelector<HTMLTextAreaElement>("textarea")!;
const status = app.querySelector<HTMLElement>("#notes-status")!;

let cleanup: (() => void) | undefined;
let renderVersion = 0;
let currentPlace: Place | undefined;
let notesKey = "";
let notesLabel = "";
const notesInMemory = new Map<string, string>();

app.querySelector<HTMLAnchorElement>(".skip-link")!.addEventListener("click", (event) => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
});

app.querySelector<HTMLButtonElement>(".notes-open")!.addEventListener("click", () => {
  const [place, part] = route();
  const exhibit = main.querySelector<HTMLElement>("[data-review-context]")?.dataset.reviewContext;
  const context = exhibit || part;
  const name = place[0].toUpperCase() + place.slice(1);
  notesKey = `degencity-rio:review:${place}/${context}`;
  notesLabel = context && context !== name ? `${name} / ${context}` : name;
  app.querySelector<HTMLElement>("#notes-context")!.textContent = notesLabel;
  let saved = notesInMemory.get(notesKey) ?? "";
  try {
    saved = localStorage.getItem(notesKey) ?? saved;
  } catch {
    // This exhibit still works with storage disabled.
  }
  notes.value = saved;
  status.textContent = "";
  dialog.showModal();
  notes.focus();
});

notes.addEventListener("input", () => {
  notesInMemory.set(notesKey, notes.value);
  try {
    localStorage.setItem(notesKey, notes.value);
    status.textContent = "Saved in this browser";
  } catch {
    status.textContent = "Kept for this visit";
  }
});

app.querySelector<HTMLButtonElement>("#copy-note")!.addEventListener("click", async () => {
  const body = notes.value.trim();
  if (!body) {
    status.textContent = "Write a note before copying.";
    notes.focus();
    return;
  }
  try {
    await navigator.clipboard.writeText(`DegenCity Rio — ${notesLabel}\n\n${body}`);
    status.textContent = "Copied";
  } catch {
    notes.focus();
    notes.select();
    status.textContent = "Use your browser’s Copy command.";
  }
});

function route(): [Place, string] {
  const [name, ...parts] = location.hash.slice(1).split("/");
  const section = parts.join("/");
  if (name === "map" || name === "zoo" || name === "gym") return [name, section];
  return ["museum", section];
}

async function renderRoute(): Promise<void> {
  const [place, section] = route();
  const version = ++renderVersion;
  const changedPlace = currentPlace !== place;
  currentPlace = place;
  cleanup?.();
  cleanup = undefined;
  main.dataset.place = place;
  for (const link of app.querySelectorAll<HTMLAnchorElement>("[data-place]")) {
    if (link.dataset.place === place) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  document.title = `DegenCity Rio · ${place[0].toUpperCase()}${place.slice(1)}`;

  if (changedPlace) window.scrollTo(0, 0);
  if (place === "museum") {
    mountMuseum(main, section, !changedPlace);
    return;
  }

  const lab = gymRooms.find(({ id }) => id === section) ?? gymRooms[0];
  const label = { map: "Map", zoo: "Zoo", gym: "Gym" }[place];
  const gymNav = () => `<nav class="gym-room-nav" aria-label="Gym rooms">${gymRooms.map(({ id, name }) =>
    `<a href="#gym/${id}" ${id === lab.id ? 'aria-current="page"' : ""}>${name}</a>`).join("")}<a href="../gyms/combat/">Combat / Movement ↗</a><a href="../gyms/driving/">Driving / Racing ↗</a></nav>`;
  const zooNav = () => `<nav class="gym-room-nav" aria-label="Zoo rooms"><a href="#zoo" ${section ? "" : 'aria-current="page"'}>Cast</a><a href="#zoo/models" ${section && section !== "all" ? 'aria-current="page"' : ""}>Models</a><a href="#zoo/all" ${section === "all" ? 'aria-current="page"' : ""}>Everything</a></nav>`;
  main.innerHTML = `${place === "gym" ? gymNav() : place === "zoo" ? zooNav() : ""}<div data-view-body><div class="scene-message" role="status">Opening the ${label}…</div></div>`;
  const viewBody = main.querySelector<HTMLElement>("[data-view-body]")!;
  try {
    const mount = {
      map: async () => (await import("./rio-map")).mountRioMap,
      // `#zoo` is the cast. `#zoo/<model id>` keeps opening the 3D viewer.
      zoo: async () => section === "all" ? (await import("./all-zoo")).mountAllZoo : section ? (await import("./zoo")).mountZoo : (await import("./cast-zoo")).mountCastZoo,
      gym: lab.load,
    };
    const mountView = await mount[place]();
    if (version !== renderVersion) return;
    viewBody.replaceChildren();
    cleanup = mountView(viewBody);
  } catch (error) {
    if (version !== renderVersion) return;
    console.error(error);
    viewBody.innerHTML = `<section class="scene-message"><h1>${label} unavailable</h1><p>Reload this page to retry.</p><button type="button" class="solid-button">Retry</button></section>`;
    viewBody.querySelector("button")!.addEventListener("click", () => void renderRoute(), { once: true });
  }
}

window.addEventListener("hashchange", () => void renderRoute());
void renderRoute();
