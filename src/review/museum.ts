import gamesheet from "../../GAMESHEET.md?raw";
import design from "../../docs/GAMEDOC.md?raw";
import systems from "../../docs/SYSTEMS.md?raw";
import sheetFile from "../../GAMESHEET.md?url";
import designFile from "../../docs/GAMEDOC.md?url";
import scriptsFile from "../../docs/SCRIPTS.md?url";
import artPlanFile from "../../docs/MISSION-ART.md?url";
import characterPipeline from "../../docs/CHARACTER-PIPELINE.md?url";
import campaignArtNotes from "../../docs/concept-art/good-business/README.md?url";
import labArtNotes from "../../docs/concept-art/gym-labs/README.md?url";
import systemsFile from "../../docs/SYSTEMS.md?url";
import { artwork, artworkForMission, castArt, streetArt } from "./modern-art";

const tabs = [
  ["gamesheet", "Gamesheet"],
  ["plot", "Plot"],
  ["cast", "Characters"],
  ["art", "Concept art"],
  ["systems", "Systems"],
  ["copa", "Copa Beach Lab"],
] as const;

const characterModels = [
  { surname: "Nascimento", id: "lia", role: "Mechanic and car thief" },
  { surname: "Rocha", id: "bia", role: "Radio host" },
  { surname: "Vale", id: "davi", role: "Kingpin and donor" },
  { surname: "Salles", id: "renata", role: "Investigator" },
];

function table(source: string, heading?: string): string[][] {
  const lines = source.split("\n");
  const start = heading ? lines.indexOf(heading) : -1;
  if (heading && start === -1) return [];
  const tableStart = lines.findIndex((line, index) => index > start && line.startsWith("|"));
  if (tableStart < 0) return [];
  const end = lines.findIndex((line, index) => index > tableStart && !line.startsWith("|"));
  return lines.slice(tableStart + 2, end < 0 ? undefined : end).map((line) =>
    line.slice(1, -1).split("|").map((cell) => cell.trim()));
}

function escapeHtml(value: string): string {
  const replacements: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, (match) => replacements[match]);
}

function rich(value: string): string {
  return escapeHtml(value).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

function plain(value: string): string {
  return value.replaceAll("**", "");
}

function sourceLink(url: string, label: string): string {
  return url ? `<a class="outline-button" href="${url}" target="_blank" rel="noreferrer">${label}</a>` : "";
}

const sheet = table(gamesheet);
const people = table(design, "## People");
const jobs = table(design, "### Campaign");
const endings = table(design, "### Ending outcomes");

function gamesheetPanel(): string {
  return `
    <div class="exhibit-header">
      <div><h2>Gamesheet</h2><p>The campaign at a glance.</p></div>
      ${sourceLink(sheetFile, "Open source gamesheet")}
    </div>
    <dl class="sheet-grid">
      ${sheet.map(([key, description]) => `<div class="sheet-entry"><dt>${escapeHtml(key)}</dt><dd>${rich(description)}</dd></div>`).join("")}
    </dl>
  `;
}

function plotPanel(): string {
  return `
    <div class="exhibit-header">
      <div><h2>One night across Rio</h2><p>Seven jobs, two major decisions and three endings. Contains story spoilers.</p></div>
      <div class="exhibit-links">${sourceLink(designFile, "Full plot")}${sourceLink(scriptsFile, "Scene scripts")}${sourceLink(artPlanFile, "Mission art plan")}</div>
    </div>
    <section class="plot-section" aria-label="Campaign missions">
      <div class="mission-list">
        ${jobs.map(([title], index) => {
          const [code, label, time] = plain(title).split(" · ");
          return `<button type="button" data-mission="${index}" aria-pressed="${index === 0}"><span>${escapeHtml(code)}</span><strong>${escapeHtml(label)}</strong><small>${escapeHtml(time)}</small></button>`;
        }).join("")}
      </div>
      <article class="mission-panel" aria-live="polite"></article>
    </section>
    <section class="endings" aria-labelledby="ending-title">
      <h3 id="ending-title">The final choice</h3>
      <div class="ending-grid">
        ${endings.map(([name, objective, outcome]) => `
          <details class="ending">
            <summary>${escapeHtml(plain(name))}</summary>
            <p>${rich(objective)}</p>
            <p class="end-result">${rich(outcome)}</p>
          </details>
        `).join("")}
      </div>
    </section>
  `;
}

function castPanel(): string {
  return `
    <div class="exhibit-header">
      <div><h2>Character sheets</h2><p>What each person wants and what changes by dawn.</p></div>
      <div class="exhibit-links">${sourceLink(designFile, "Full character sheets")}${sourceLink(characterPipeline, "Character pipeline")}</div>
    </div>
    ${castArt.map((work) => `<figure class="cast-lineup"><img src="${work.url}" alt="${work.alt}" loading="lazy"></figure>`).join("")}
    <div class="cast-grid">
      ${people.map(([name, profile, arc]) => {
        const model = characterModels.find(({ surname }) => name.includes(surname));
        return `
          <article class="cast-card">
            ${model ? `<p class="cast-role">${model.role}</p>` : ""}
            <h3>${escapeHtml(plain(name))}</h3>
            <p>${rich(profile)}</p>
            <p class="cast-arc">${rich(arc)}</p>
            ${model ? `<a class="outline-button" href="#zoo/${model.id}">Inspect review model</a>` : ""}
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function artPanel(): string {
  return `
    <div class="exhibit-header"><div><h2>Artwork</h2><p>Visual targets for the missions, cast and playable labs.</p></div><div class="exhibit-links">${sourceLink(artPlanFile, "Mission art plan")}${sourceLink(campaignArtNotes, "Campaign art credits")}${sourceLink(labArtNotes, "Lab art credits")}</div></div>
    <div class="art-grid">
      ${artwork.map((work, index) => `
        <button type="button" class="art-card" data-art="${index}">
          <img src="${work.url}" alt="" loading="lazy">
          <span class="art-label"><strong>${work.title}</strong><small>${work.detail}</small></span>
        </button>
      `).join("")}
    </div>
    <dialog class="art-viewer" aria-labelledby="art-title">
      <form method="dialog"><button type="submit" class="outline-button">Close image</button></form>
      <img alt="">
      <h3 id="art-title"></h3>
      <a class="text-link" data-art-gym hidden>Open development lab</a>
    </dialog>
  `;
}

function systemsPanel(): string {
  const controls = table(systems, "## Player and interface");
  const damage = table(systems, "## Driving and damage");
  return `
    <div class="exhibit-header">
      <div><h2>Systems exhibit</h2><p>Compare the intended behavior with the playable tests.</p></div>
      <div class="exhibit-links"><a class="solid-button" href="#gym">Enter the gym</a>${sourceLink(systemsFile, "Full systems spec")}</div>
    </div>
    <div class="system-grid">
      <article><h3>Camera and combat</h3><p>${rich(controls[0]?.[1] ?? "Review the controls in the gym")}.</p><a class="text-link" href="#gym/controls">Try the lookout encounter</a></article>
      <article><h3>Vehicle damage</h3><dl>${damage.map(([name, , consequence]) => `<div><dt>${escapeHtml(name)}</dt><dd>${rich(consequence)}</dd></div>`).join("")}</dl><a class="text-link" href="#zoo/hatchback">Inspect the hatchback</a></article>
      <article><h3>Car Engine voices</h3><p>Every vehicle's engine is synthesised live in the page from its firing pattern — ten voices from the deep muscle V8 and diesel rumble to the high-revving exotic and hyper. Pick a voice, sweep the revs and tweak the tone on the bench.</p><a class="text-link" href="#zoo/hatchback">Open the engine bench</a></article>
      <article><h3>Response and search</h3><p>Review the transition from pursuit into a timed search. Five stars set the highest pressure. Breaking contact gives the player room to recover.</p><a class="text-link" href="#gym/controls">Run a search drill</a></article>
      <article><h3>Animation</h3><p>Compare locomotion, crouch and interaction clips on a real skinned rig. Slow the playback and expose the bones to inspect transitions.</p><a class="text-link" href="#gym/animation">Open the animation gym</a></article>
      <article><h3>Explosion effects</h3><p>Replay a game grenade, car wreck or helicopter impact. Inspect each effect in slow motion.</p><a class="text-link" href="#gym/effects">Open the explosions lab</a></article>
      <article><h3>Marina</h3><p>Pass the buoys, slow beside the yacht and switch to the party deck camera.</p><a class="text-link" href="#gym/marina">Pilot the speedboat</a></article>
    </div>
  `;
}

function copaPanel(): string {
  const play = import.meta.env.DEV ? "../" : "../play/";
  const base = play + "?museum=copa&amp;renderer=webgl2&amp;water=simple";
  return `
    <div class="exhibit-header">
      <div><h2>Copa Beach Lab</h2><p>Compare WebGL 2 frame times on Copacabana’s beachfront.</p></div>
      <div class="exhibit-links"><a class="solid-button" href="${base}&amp;lap=atlantica">Run the Atlântica benchmark</a>
      <a class="outline-button" href="${base}">Explore Copa Beach</a></div>
    </div>
    <div class="system-grid">
      <article><h3>Woodland comparison</h3><p>Run the same lap with the same graphics settings. Compare p95 frame time, draw calls and triangles.</p>
        <p><a class="text-link" href="${base}&amp;lap=atlantica&amp;woodland=canopy">Crowns only</a></p>
        <p><a class="text-link" href="${base}&amp;lap=atlantica&amp;woodland=off">Regional woodland off</a></p>
        <p><a class="text-link" href="${base}&amp;lap=atlantica&amp;district-forest=off">Hillside district forest off</a></p>
      </article>
      <article><h3>Rendering comparison</h3><p>Each run changes one setting from the Atlântica baseline.</p>
        <p><a class="text-link" href="${base}&amp;lap=atlantica&amp;msaa=off">Antialiasing off</a></p>
        <p><a class="text-link" href="${base}&amp;lap=atlantica&amp;skyline=off">Distant building silhouettes off</a></p>
        <p><a class="text-link" href="${base}&amp;lap=atlantica&amp;msaa=off&amp;skyline=off">Antialiasing and distant buildings off</a></p>
      </article>
      <article><h3>Frame timing</h3><p>The chart uses the shooter gym’s measurements and displays a rolling 10-second view. Download JSON to keep the samples for comparison.</p></article>
      <article><h3>Tree impostors</h3><p>A distant tree card can use one rectangle or narrow bands that follow the tree’s silhouette. Compare the woodland modes first to measure what trees cost on the test machine.</p></article>
    </div>`;
}

const panels = { gamesheet: gamesheetPanel, plot: plotPanel, cast: castPanel, art: artPanel, systems: systemsPanel, copa: copaPanel };

export function mountMuseum(container: HTMLElement, section: string, fromMuseum: boolean): void {
  const [requested, artworkId] = section.split("/");
  const panelKey = tabs.find(([key]) => key === requested)?.[0] ?? "gamesheet";
  const panelLabel = tabs.find(([key]) => key === panelKey)![1];

  container.innerHTML = `
    <div class="museum">
      <section class="museum-hero" aria-labelledby="museum-title">
        <div class="hero-text">
          <p class="hero-location"><span aria-hidden="true"></span> Copacabana, Rio de Janeiro</p>
          <h1 id="museum-title">Good <br>Business<span>.</span></h1>
          <p class="hero-description">A Copa mechanic steals a kingpin’s drug money. By morning the candidate he bankrolls wants her at the head table.</p>
          <div class="hero-links"><a class="solid-button" href="#gym/cash-only">Run Cash Only drill</a><a class="outline-button" href="#map">Explore the map</a></div>
        </div>
        <figure class="hero-picture">
          <img src="${streetArt.url}" alt="${streetArt.alt}" fetchpriority="high">
          <figcaption><span>${streetArt.title}</span><small>Visual target</small></figcaption>
        </figure>
      </section>
      <div class="museum-exhibits" id="museum-exhibits">
        <nav class="exhibit-nav" aria-label="Museum exhibits">
          ${tabs.map(([key, title]) => `<a href="#museum/${key}" ${key === panelKey ? 'aria-current="true"' : ""}>${title}</a>`).join("")}
        </nav>
        <section class="exhibit" data-review-context="${panelLabel}">
          ${panels[panelKey]()}
        </section>
      </div>
    </div>
  `;

  if (section) {
    container.querySelector<HTMLElement>(".museum-exhibits")!.scrollIntoView({ block: "start" });
    if (fromMuseum) {
      container.querySelector<HTMLAnchorElement>(".exhibit-nav [aria-current]")?.focus({ preventScroll: true });
    }
  }

  if (panelKey === "plot") {
    const buttons = [...container.querySelectorAll<HTMLButtonElement>("[data-mission]")];
    const panel = container.querySelector<HTMLElement>(".mission-panel")!;
    const exhibit = container.querySelector<HTMLElement>("[data-review-context]")!;
    const select = (index: number) => {
      const [title, beats, fail] = jobs[index];
      for (const [buttonIndex, button] of buttons.entries()) button.setAttribute("aria-pressed", String(buttonIndex === index));
      const [code] = plain(title).split(" · ");
      const board = artworkForMission(code);
      panel.innerHTML = `<h3>${escapeHtml(plain(title))}</h3><p>${rich(beats)}</p><div class="mission-retry"><h4>Failure and recovery</h4><p>${rich(fail)}</p></div>${board ? `<a class="mission-art-link" href="#museum/art/${board.id}"><img src="${board.url}" alt=""><span>Open ${escapeHtml(board.title)} concept board</span></a>` : ""}`;
      exhibit.dataset.reviewContext = `Plot / ${plain(title)}`;
    };
    buttons.forEach((button, index) => button.addEventListener("click", () => select(index)));
    if (jobs.length) select(0);
  }

  if (panelKey === "art") {
    const viewer = container.querySelector<HTMLDialogElement>(".art-viewer")!;
    const img = viewer.querySelector<HTMLImageElement>("img")!;
    const title = viewer.querySelector<HTMLElement>("#art-title")!;
    const gym = viewer.querySelector<HTMLAnchorElement>("[data-art-gym]")!;
    const show = (work: (typeof artwork)[number]) => {
      img.src = work.url;
      img.alt = work.alt;
      title.textContent = work.title;
      gym.hidden = !work.gym;
      if (work.gym) gym.href = `#gym/${work.gym}`;
      else gym.removeAttribute("href");
      viewer.showModal();
    };
    for (const button of container.querySelectorAll<HTMLButtonElement>("[data-art]")) {
      button.addEventListener("click", () => show(artwork[Number(button.dataset.art)]));
    }
    const requestedArt = artwork.find(({ id }) => id === artworkId);
    if (requestedArt) show(requestedArt);
  }
}
