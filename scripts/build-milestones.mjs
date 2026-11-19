import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { milestones } from "../src/content/milestones.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const destination = process.argv[2];
if (!destination) throw new Error("Pass the build directory that will serve /rio/.");
const output = resolve(destination);
const site = "https://degencity.ai";
const journal = "/rio/";
const prototype = "/rio/review/";
const ordered = [...milestones].sort((a, b) => b.date.localeCompare(a.date));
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
const fullPost = (post) => `${journal}milestones/${post.id}/`;
const media = (file) => `${journal}media/${file}`;
const stamp = (post) => `<time datetime="${post.date}">${date.format(new Date(post.date))}</time>`;

function page({ title, description, path, cover, body, article = false }) {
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
  <link rel="stylesheet" href="${journal}journal.css">
  <title>${escape(title)}</title>
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="masthead">
    <nav class="wrap" aria-label="Site navigation">
      <a class="wordmark" href="${journal}" aria-label="DegenCity Rio hackathon journal">DEGENCITY <span>RIO</span></a>
      <div class="nav-links">
        <a href="${journal}#milestones">Milestones</a>
        <a class="button small" href="${prototype}">Play the prototype</a>
      </div>
    </nav>
  </header>
  <main id="main" class="wrap">${body}</main>
  <footer class="wrap footer">
    <a href="https://opengame.io/jam">OpenGame Game Jam #1</a>
    <a href="${prototype}#museum/art">Concept gallery</a>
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

const latest = ordered[0];
writePage("index.html", page({
  title: "DegenCity Rio · Hackathon journal",
  description: "Follow DegenCity Rio, a browser action game set in Copacabana, and play the latest OpenGame hackathon prototype.",
  path: journal,
  cover: latest.cover,
  body: `
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">OpenGame Game Jam #1</p>
        <h1>Building<br>DegenCity Rio<span>.</span></h1>
        <p>A Copacabana mechanic takes a kingpin’s cash. By dawn, the people who came after her want her at the head table.</p>
        <a class="button primary" href="${prototype}">Play the prototype <span aria-hidden="true">↗</span></a>
      </div>
      ${image(latest.cover, "hero-image")}
    </section>
    <section class="archive" id="milestones" aria-labelledby="milestones-heading">
      <h2 id="milestones-heading">Milestones</h2>
      ${ordered.map((post) => `
        <article class="entry">
          ${stamp(post)}
          <div>
            <h3><a href="${fullPost(post)}">${escape(post.title)}</a></h3>
            <p>${escape(post.excerpt)}</p>
          </div>
          <a class="entry-link" href="${fullPost(post)}" aria-label="Read ${escape(post.title)}">Read milestone <span aria-hidden="true">→</span></a>
        </article>`).join("")}
    </section>`,
}));

for (const post of ordered) {
  writePage(`milestones/${post.id}/index.html`, page({
    title: `${post.title} · DegenCity Rio`,
    description: post.excerpt,
    path: fullPost(post),
    cover: post.cover,
    article: true,
    body: `
      <article class="post">
        <header class="post-heading">
          <a class="back" href="${journal}#milestones">← All milestones</a>
          ${stamp(post)}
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
            <h2>Play the labs</h2>
            <ul>${post.links.map(({ label, href }) => `<li><a href="${escape(href)}">${escape(label)} <span aria-hidden="true">↗</span></a></li>`).join("")}</ul>
          </section>
        </div>
        <section class="captures" aria-label="Screenshots from the playable build">
          ${post.captures.map((capture) => image(capture, "capture", true)).join("")}
        </section>
      </article>`,
  }));
}

mkdirSync(join(output, "media"), { recursive: true });
copyFileSync(join(root, "blog", "site.css"), join(output, "journal.css"));
for (const file of files) {
  copyFileSync(join(root, "blog", "media", file), join(output, "media", file));
}
console.log(`Built ${ordered.length} hackathon milestone page(s).`);
