import { cast, castPipeline, type CastMember } from "../content/cast";
import "./cast-zoo.css";

// The review server has no public directory, so the cast sheets are bundled from where the game serves them.
const sheets = import.meta.glob<string>("../../public/loading/*.webp", { eager: true, query: "?url", import: "default" });
const sheet = (art?: string) => art && sheets[`../../public/loading/${art}.webp`];

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function card(person: CastMember): string {
  const url = sheet(person.art);
  const facts = [["Home", person.home], ["Seat", person.seat], ["Voice", person.voice]].filter(([, value]) => value);
  return `
    <article class="cast-zoo-card" id="cast-${person.id}">
      ${url
        ? `<a class="cast-zoo-art" href="${url}" target="_blank" rel="noreferrer"><img src="${url}" alt="${escapeHtml(person.name)} character sheet" loading="lazy" width="1280" height="853"></a>`
        : `<div class="cast-zoo-art cast-zoo-missing">No sheet yet</div>`}
      <div class="cast-zoo-body">
        <p class="cast-zoo-role">${escapeHtml(person.role)}</p>
        <h3>${escapeHtml(person.name)}${person.age ? ` <span>${escapeHtml(person.age)}</span>` : ""}</h3>
        <p>${escapeHtml(person.story)}</p>
        <p class="cast-zoo-look">${escapeHtml(person.look)}</p>
        ${facts.length ? `<dl>${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value!)}</dd></div>`).join("")}</dl>` : ""}
        ${person.proposed ? `<p class="cast-zoo-proposed">Proposed · ${escapeHtml(person.proposed)}</p>` : ""}
        <ol class="cast-zoo-pipeline" aria-label="Production: ${person.done} of ${castPipeline.length} steps done">
          ${castPipeline.map((step, index) => `<li${index < person.done ? ' data-done=""' : ""}>${step}</li>`).join("")}
        </ol>
      </div>
    </article>`;
}

export function mountCastZoo(container: HTMLElement): () => void {
  const groups = ["Playable", "Cast", "Needs a sheet"] as const;
  container.innerHTML = `
    <section class="cast-zoo" data-review-context="Cast">
      <div class="exhibit-header">
        <div><h2>Cast</h2><p>${cast.length} people. ${cast.filter((person) => person.art).length} have sheets. Each card tracks sheet, T-pose, mesh, rig, face, voice, dialogue and staging.</p></div>
      </div>
      ${groups.map((group) => `
        <h2 class="cast-zoo-group">${group}</h2>
        <div class="cast-zoo-grid" data-group="${group}">${cast.filter((person) => person.group === group).map(card).join("")}</div>`).join("")}
    </section>`;
  return () => container.replaceChildren();
}
