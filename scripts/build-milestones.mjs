import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { milestones } from "../src/content/milestones.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const destination = process.argv[2];
if (!destination) throw new Error("Pass the build directory that will serve /rio/.");
const output = resolve(destination);
const site = "https://degencity.ai";
const home = "/rio/";
const journal = "/rio/devblog/";
const play = "/rio/play/";
const prototype = "/rio/review/";
const ordered = [...milestones].sort((a, b) =>
  b.date.localeCompare(a.date) || Number(Boolean(a.legacyMilestone)) - Number(Boolean(b.legacyMilestone)),
);
if (!ordered.length) throw new Error("Add at least one milestone to the journal.");

const slugs = new Set();
const files = new Set();
for (const post of ordered) {
  if (!/^[a-z\d]+(?:-[a-z\d]+)*$/.test(post.id) || slugs.has(post.id)) {
    throw new Error(`Invalid or duplicate milestone ID: ${post.id}`);
  }
  slugs.add(post.id);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(post.date) || !Number.isFinite(Date.parse(post.date))) {
    throw new Error(`Invalid milestone date: ${post.date}`);
  }
  for (const { file } of [post.cover, ...post.captures]) {
    if (!/^[a-z\d-]+\.jpg$/.test(file)) throw new Error(`Invalid milestone image: ${file}`);
    files.add(file);
  }
}

const date = new Intl.DateTimeFormat("en", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});
const escape = (value) => value.replace(/[&<>"']/g, (symbol) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[symbol]);
const postDirectory = (post) => post.legacyMilestone ? "milestones" : "devblog";
const fullPost = (post) => `${home}${postDirectory(post)}/${post.id}/`;
const media = (file) => `${home}media/${file}`;
const stamp = (post) => `<time datetime="${post.date}">${date.format(new Date(post.date))}</time>`;

function page({ title, description, path, cover, body, active, article = false }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#111b19">
  <meta name="description" content="${escape(description)}">
  <meta property="og:type" content="${article ? "article" : "website"}">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(description)}">
  <meta property="og:url" content="${site}${path}">
  <meta property="og:image" content="${site}${media(cover.file)}">
  <meta property="og:image:alt" content="${escape(cover.alt)}">
  <link rel="canonical" href="${site}${path}">
  <link rel="stylesheet" href="${home}journal.css">
  <title>${escape(title)}</title>
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="masthead">
    <nav class="wrap" aria-label="Site navigation">
      <a class="wordmark" href="${home}" aria-label="DegenCity Rio home">DEGENCITY <span>RIO</span></a>
      <div class="nav-links">
        <a href="${play}"${active === "play" ? ' aria-current="page"' : ""}>Play</a>
        <a href="${journal}"${active === "devblog" ? ' aria-current="page"' : ""}>Devblog</a>
      </div>
    </nav>
  </header>
  <main id="main" class="wrap">${body}</main>
  <footer class="wrap footer">
    <a href="https://opengame.io/jam">OpenGame Game Jam #1</a>
    <a href="${journal}">Development blog</a>
  </footer>
</body>
</html>
`;
}

function image({ file, alt, caption }, className, lazy = false) {
  return `<figure class="${className}">
    <img src="${media(file)}" alt="${escape(alt)}" ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'}>
    <figcaption>${escape(caption)}</figcaption>
  </figure>`;
}

function writePage(file, markup) {
  const target = join(output, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, markup);
}

const overview = {
  file: "rio-overview.jpg",
  alt: "Map of Rio de Janeiro with Copacabana, Corcovado and the waterfront toward Santos Dumont",
};
files.add(overview.file);

writePage("index.html", page({
  title: "DegenCity Rio · Good Business",
  description: "An original browser crime game set in Copacabana. Follow the development of DegenCity Rio for OpenGame Game Jam #1.",
  path: home,
  cover: overview,
  body: `
    <section class="launch" aria-labelledby="launch-title">
      <div class="launch-copy">
        <p class="eyebrow">OpenGame Game Jam #1</p>
        <h1 id="launch-title">DegenCity Rio<span>.</span></h1>
        <p class="subtitle">Good Business</p>
        <p>A Copacabana mechanic takes a kingpin’s cash. By dawn, the people who came after her want her at the head table.</p>
        <div class="launch-actions">
          <a class="button primary" href="${play}">Play <span class="button-status">Coming soon</span></a>
          <a class="button" href="${journal}">Devblog <span aria-hidden="true">↗</span></a>
        </div>
      </div>
      <figure class="map-preview">
        <img src="${media(overview.file)}" alt="${escape(overview.alt)}" width="1800" height="1440" fetchpriority="high">
        <figcaption>Rio planning overview <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></figcaption>
      </figure>
    </section>
    <section class="launch-news" aria-labelledby="launch-news-title">
      <h2 id="launch-news-title">From the Devblog</h2>
      <ul>${ordered.filter((post) => !post.legacyMilestone).slice(0, 3).map((post) => `
        <li><span>${escape(post.topic)}</span><a href="${fullPost(post)}">${escape(post.title)}</a></li>`).join("")}</ul>
    </section>`,
}));

writePage("play/index.html", page({
  title: "Play · DegenCity Rio",
  description: "DegenCity Rio: Good Business is in development. Follow the Devblog for release milestones.",
  path: play,
  cover: overview,
  active: "play",
  body: `
    <section class="release" aria-labelledby="release-title">
      <div>
        <p class="eyebrow">DegenCity Rio · Good Business</p>
        <h1 id="release-title">Coming soon<span>.</span></h1>
        <p>A browser action game set over one night in Copacabana. The connected campaign is in development.</p>
        <a class="button" href="${journal}">Follow the Devblog <span aria-hidden="true">↗</span></a>
      </div>
      <img src="${media(overview.file)}" alt="" width="1800" height="1440" fetchpriority="high">
    </section>`,
}));

writePage("devblog/index.html", page({
  title: "Devblog · DegenCity Rio",
  description: "Technical notes on the game documents, repeatable gyms, design museum and asset zoo behind DegenCity Rio.",
  path: journal,
  cover: ordered[0].cover,
  active: "devblog",
  body: `
    <section class="journal-intro">
      <div><p class="eyebrow">OpenGame Game Jam #1</p><h1>Devblog</h1>
        <p>Technical notes on how we design, test and build DegenCity Rio.</p></div>
      <a class="button" href="${prototype}">Open development review <span aria-hidden="true">↗</span></a>
    </section>
    <section class="archive" id="milestones" aria-labelledby="milestones-heading">
      <h2 id="milestones-heading">Posts</h2>
      ${ordered.map((post) => `
        <article class="entry">
          <div class="entry-date"><span>${escape(post.topic)}</span>${stamp(post)}</div>
          <div>
            <h3><a href="${fullPost(post)}">${escape(post.title)}</a></h3>
            <p>${escape(post.excerpt)}</p>
          </div>
          <a class="entry-link" href="${fullPost(post)}" aria-label="Read ${escape(post.title)}">Read post <span aria-hidden="true">→</span></a>
        </article>`).join("")}
    </section>`,
}));

for (const post of ordered) {
  writePage(`${postDirectory(post)}/${post.id}/index.html`, page({
    title: `${post.title} · DegenCity Rio`,
    description: post.excerpt,
    path: fullPost(post),
    cover: post.cover,
    active: "devblog",
    article: true,
    body: `
      <article class="post">
        <header class="post-heading">
          <a class="back" href="${journal}">← Devblog</a>
          <div class="post-date"><span>${escape(post.topic)}</span>${stamp(post)}</div>
          <h1>${escape(post.title)}</h1>
          <p>${escape(post.excerpt)}</p>
        </header>
        ${image(post.cover, "post-cover")}
        <div class="post-body">
          ${post.sections.map(({ heading, paragraphs }) => `
            <section><h2>${escape(heading)}</h2>
              ${paragraphs.map((paragraph) => `<p>${escape(paragraph)}</p>`).join("")}
            </section>`).join("")}
          <section class="play-links">
            <h2>Development references</h2>
            <ul>${post.links.map(({ label, href }) => `<li><a href="${escape(href)}">${escape(label)} <span aria-hidden="true">↗</span></a></li>`).join("")}</ul>
          </section>
        </div>
        ${post.captures.length ? `<section class="captures" aria-label="Development images">
          ${post.captures.map((capture) => image(capture, "capture", true)).join("")}
        </section>` : ""}
      </article>`,
  }));
}

mkdirSync(join(output, "media"), { recursive: true });
copyFileSync(join(root, "blog", "site.css"), join(output, "journal.css"));
for (const file of files) {
  copyFileSync(join(root, "blog", "media", file), join(output, "media", file));
}
console.log(`Built ${ordered.length} hackathon milestone page(s).`);
