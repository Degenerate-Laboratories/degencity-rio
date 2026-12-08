import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { milestones } from "../src/content/milestones.ts";
import { drops as allDrops } from "../src/content/drops.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const destination = process.argv[2];
if (!destination) throw new Error("Pass the public site build directory.");
const output = resolve(destination);
const site = "https://degencity.ai";
const home = "/";
const journal = "/devblog/";
const play = "/play/";
const prototype = "/review/";
const ordered = [...milestones].sort((a, b) =>
  b.date.localeCompare(a.date) || Number(Boolean(a.legacyMilestone)) - Number(Boolean(b.legacyMilestone)),
);
if (!ordered.length) throw new Error("Add at least one milestone to the journal.");
// Drafts and their X threads appear only in the local preview: BLOG_DRAFTS=1.
const preview = process.env.BLOG_DRAFTS === "1";
// A draft with no clip or image yet is left out of the preview with a note, so the rest can still be read.
const drops = allDrops.filter((drop) => preview || drop.status === "published")
  .filter((drop) => drop.status === "published" || drop.video || drop.image || (console.warn(`Preview skips ${drop.id}: no media yet`), false))
  .sort((a, b) => b.date.localeCompare(a.date) || a.order - b.order);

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
for (const drop of drops) {
  if (!/^[a-z\d]+(?:-[a-z\d]+)*$/.test(drop.id) || slugs.has(drop.id)) throw new Error(`Invalid or duplicate post ID: ${drop.id}`);
  slugs.add(drop.id);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(drop.date)) throw new Error(`Invalid post date: ${drop.date}`);
  if (!drop.video === !drop.image) throw new Error(`Give ${drop.id} one clip or one image.`);
  for (const tweet of drop.thread) {
    // Posting through browser automation drops line breaks, which once turned "browser.\n\nOne" into a link.
    if (/\n/.test(tweet.text)) throw new Error(`X posts are single paragraphs: ${drop.id}: ${tweet.text.slice(0, 40)}…`);
    if (/[a-z]\.[a-z]/i.test(tweet.text.replace(/(?:https?:\/\/)?(?:[a-z\d-]+\.)+(?:ai|com|io|org|dev)(?:\/[^\s]*)?/gi, "")))
      throw new Error(`Possible accidental link in ${drop.id}: ${tweet.text.slice(0, 40)}…`);
  }
  for (const file of [drop.video?.file, drop.video?.poster, drop.image?.file, ...drop.thread.map((tweet) => tweet.media)].filter(Boolean)) {
    if (!/^[a-z\d-]+\.(?:jpg|mp4)$/.test(file)) throw new Error(`Invalid post media: ${file}`);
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
const dropPath = (drop) => `${journal}${drop.id}/`;
const dropCover = (drop) => drop.video ? { file: drop.video.poster, alt: drop.video.alt } : drop.image;
const draftBadge = (drop) => drop.status === "draft" ? `<span class="draft-badge">Draft · not published</span>` : "";

// X weighs most characters as 1 and others (emoji, many symbols) as 2, and counts any link as 23.
function xLength(text) {
  const light = [[0, 4351], [8192, 8205], [8208, 8223], [8242, 8247]];
  const links = /(?:https?:\/\/)?(?:[a-z\d-]+\.)+[a-z]{2,}(?:\/[^\s]*)?/gi;
  let count = 0;
  for (const char of text.replace(links, "x".repeat(23))) {
    const code = char.codePointAt(0);
    count += light.some(([from, to]) => code >= from && code <= to) ? 1 : 2;
  }
  return count;
}

function dropMedia(drop, eager) {
  if (drop.video) return `<figure class="drop-media">
    <video src="${media(drop.video.file)}" poster="${media(drop.video.poster)}" muted loop playsinline controls ${eager ? "autoplay" : 'preload="none"'} aria-label="${escape(drop.video.alt)}"></video>
    ${drop.video.caption ? `<figcaption>${escape(drop.video.caption)}</figcaption>` : ""}</figure>`;
  return image({ ...drop.image, caption: drop.image.caption ?? "" }, "drop-media", !eager);
}

function threadPreview(drop) {
  return `<section class="x-thread" aria-label="X thread draft">
    <h2>X thread draft <small>${drop.thread.length} post${drop.thread.length > 1 ? "s" : ""} · suggested order ${drop.order}</small></h2>
    ${drop.thread.map((tweet, index) => {
      const length = xLength(tweet.text);
      return `<article class="tweet${length > 280 ? " over" : ""}">
        <header><b>DegenCity Rio</b> <span>${index + 1}/${drop.thread.length}</span>
          <span class="count">${length}/280</span><button type="button" data-copy>Copy</button></header>
        <p>${escape(tweet.text).replace(/(^|\s)(@\w+|#[a-z]\w*)/gim, "$1<em>$2</em>")}</p>
        ${tweet.media ? (tweet.media.endsWith(".mp4")
          ? `<video src="${media(tweet.media)}" muted loop playsinline controls preload="metadata"></video>`
          : `<img src="${media(tweet.media)}" alt="" loading="lazy">`) : ""}
        <textarea hidden>${escape(tweet.text)}</textarea>
      </article>`;
    }).join("")}
    <script>
      for (const button of document.querySelectorAll("[data-copy]")) button.addEventListener("click", async () => {
        await navigator.clipboard.writeText(button.closest(".tweet").querySelector("textarea").value);
        button.textContent = "Copied";
      });
    </script>
  </section>`;
}

function page({ title, description, path, cover, body, active, article = false, bodyClass = "" }) {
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
  <meta name="twitter:card" content="summary_large_image">
  <link rel="canonical" href="${site}${path}">
  <link rel="preload" href="${home}fonts/anton.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${home}journal.css">
  <title>${escape(title)}</title>
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
  <a class="skip" href="#main">Skip to content</a>
  <header class="masthead">
    <nav class="wrap" aria-label="Site navigation">
      <a class="wordmark" href="${home}" aria-label="DegenCity Rio home">DEGENCITY <span>RIO</span></a>
      <div class="nav-links">
        <a href="${play}${path===home?"?start=1":""}"${active === "play" ? ' aria-current="page"' : ""}>Play</a>
        <a href="${journal}"${active === "devblog" ? ' aria-current="page"' : ""}>Devblog</a>
        ${path === home ? `<div class="site-language" role="group" aria-label="Game language">
          <button type="button" lang="en" value="en" aria-pressed="true">English</button>
          <button type="button" lang="pt-BR" value="pt-BR" aria-pressed="false">Português (Brasil)</button>
        </div>` : ""}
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

function localizeLanding(html) {
  const catalogue = JSON.parse(readFileSync(join(root, "src/content/interface-pt-BR.json"), "utf8"));
  const available = Object.fromEntries(Object.entries(catalogue).filter(([source]) => html.includes(escape(source))));
  const translations = JSON.stringify(available).replaceAll("<", "\\u003c");
  const script = `<script>
    (() => {
      const translations = ${translations};
      const controls = [...document.querySelectorAll(".site-language button")];
      const text = [], attrs = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement?.closest("script, .site-language button")) continue;
        const source = node.data.trim();
        if (Object.hasOwn(translations, source)) text.push([node, node.data, source]);
      }
      for (const el of document.querySelectorAll("[aria-label], [alt], meta[name=description]")) {
        for (const attr of ["aria-label", "alt", "content"]) {
          const source = el.getAttribute(attr);
          if (source && Object.hasOwn(translations, source)) attrs.push([el, attr, source]);
        }
      }
      const storageKey = "rio-locale";
      function use(language, persist = false) {
        const pt = language === "pt-BR";
        document.documentElement.lang = language;
        for (const [node, original, source] of text) {
          node.data = pt ? original.replace(source, () => translations[source]) : original;
        }
        for (const [el, attr, source] of attrs) el.setAttribute(attr, pt ? translations[source] : source);
        for (const button of controls) button.setAttribute("aria-pressed", String(button.value === language));
        if (persist) try { localStorage.setItem(storageKey, language); } catch {}
      }
      let saved;
      try { saved = localStorage.getItem(storageKey) ?? localStorage.getItem("rio-subtitle-locale"); } catch {}
      const languages = navigator.languages ?? [navigator.language];
      const preferred = languages.map(language => language.toLowerCase().split("-")[0])
        .find(language => language === "pt" || language === "en");
      use(saved === "pt-BR" || saved === "en" ? saved : preferred === "pt" ? "pt-BR" : "en");
      for (const button of controls) button.addEventListener("click", () => use(button.value, true));
    })();
  </script>`;
  return html.replace("</body>", script + "</body>");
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

// The landing page: a cover of panels (the cast's poster halves and real gameplay captures) around a title plate.
const panels = [
  { cast: "lia", name: "Lia Nascimento", role: "Car thief", alt: "Lia Nascimento, mechanic and car thief, leaning on a green car", x: 16 },
  { still: "chaos-tank.jpg", alt: "A tank across Avenida Atlântica at five stars" },
  { cast: "nando", name: "Nando Lima", role: "Hands out the work", alt: "Nando Lima, nightclub shift lead, with a clipboard", x: 30 },
  { cast: "ferraz", name: "Captain Ferraz", role: "Off-duty, on the take", alt: "Captain Ferraz in sunglasses outside a diner", x: 24 },
  { still: "night-atlantica.jpg", alt: "The red race car at night on the Copacabana promenade" },
  { still: "fists-guard.jpg", alt: "Fists up on the promenade against a man in a dark shirt" },
  { cast: "beatriz", name: "Beatriz Rocha", role: "Radio presenter", alt: "Beatriz Rocha, radio presenter, at the mic", x: 20 },
];
for (const panel of panels) if (panel.still) files.add(panel.still);
const latest = [...drops.map((drop) => ({ ...drop, href: dropPath(drop), cover: dropCover(drop) })),
  ...ordered.filter((post) => !post.legacyMilestone).map((post) => ({ ...post, href: fullPost(post) }))].slice(0, 3);

writePage("index.html", localizeLanding(page({
  title: "DegenCity Rio",
  description: "An original browser crime game set in Rio. Steal cars, run jobs for the street and lose the police, from Lapa to Copacabana.",
  path: home,
  cover: overview,
  bodyClass: "home",
  body: `
    <section class="cover" aria-labelledby="launch-title">
      ${panels.map((panel, index) => `<figure class="panel p${index + 1}${panel.cast ? " cast" : ""}">
        <img src="${panel.cast ? `${play}loading/${panel.cast}.webp` : media(panel.still)}" alt="${escape(panel.alt)}"${panel.x !== undefined ? ` style="object-position:${panel.x}% 0"` : ""}${index < 3 ? ' fetchpriority="high"' : ' loading="lazy"'}>
        ${panel.name ? `<figcaption><b>${escape(panel.name)}</b><small>${escape(panel.role)}</small></figcaption>` : ""}
      </figure>`).join("")}
      <div class="plate">
        <p class="tag">A browser crime game</p>
        <h1 id="launch-title">DegenCity <span>Rio</span></h1>
        <p class="pitch">Steal a car. Run a job. Lose the cops. Lapa to Copacabana, straight in your browser.</p>
        <div class="plate-actions">
          <a class="play" href="${play}?start=1">Play now</a>
          <a class="more" href="${journal}">Devblog</a>
        </div>
        <p class="rating">Mature · violence, crime, drugs, strong language</p>
      </div>
    </section>
    <section class="street" aria-labelledby="launch-news-title">
      <h2 id="launch-news-title">Word on the street</h2>
      <ul>${latest.map((post) => `
        <li><a href="${post.href}">
          ${post.cover ? `<img src="${media(post.cover.file)}" alt="" loading="lazy">` : ""}
          <span>${escape(post.topic)}</span><b lang="en">${escape(post.title)}</b></a></li>`).join("")}</ul>
    </section>`,
})));

writePage("devblog/index.html", page({
  title: "Devblog · DegenCity Rio",
  description: "Playable drops, clips and technical notes from building DegenCity Rio in the browser with three.js WebGPU, Rapier and OpenStreetMap.",
  path: journal,
  cover: drops[0] ? dropCover(drops[0]) : ordered[0].cover,
  active: "devblog",
  body: `
    <section class="journal-intro">
      <div><p class="eyebrow">OpenGame Game Jam #1 · #opengamejam</p><h1>Devblog</h1>
        <p>Small playable drops, short clips and what broke along the way. Built in the browser with three.js WebGPU, Rapier and OpenStreetMap, with Claude Code in the loop.</p></div>
      <a class="button" href="${prototype}#gym">Play the gyms <span aria-hidden="true">↗</span></a>
    </section>
    <section><h2>December 2 · Campaign map and ridge review</h2>
      <p>Campaign leads now open fast travel stops. In Chrome we traveled to Aurélio’s SUV from the map and replayed a previously entered cheat from Settings after a reload. A flyover exposed rows of identical houses on an artificial ramp. Morro da Babilônia now uses the existing street network and municipal building footprints, with measured heights where available.</p>
      <p>The old terrain put the foot of the hill 24 metres too high at one point in Leme. We rebuilt the slope from Rio’s 2019 LiDAR and checked it at 27 points from Urca to Leme. The average elevation error fell from 9.5 to 1.5 metres. The Urca side now shows the pale rock faces visible between strips of forest in the city’s aerial imagery.</p>
    </section>
    ${drops.length ? `<section class="drops" aria-labelledby="drops-heading">
      <h2 id="drops-heading">Latest drops</h2>
      ${drops.map((drop) => `
        <article class="drop-card">
          <a class="drop-thumb" href="${dropPath(drop)}"><img src="${media(dropCover(drop).file)}" alt="${escape(dropCover(drop).alt)}" loading="lazy">${drop.video ? '<span class="clip-mark" aria-hidden="true">▶ Clip</span>' : ""}</a>
          <div class="drop-copy">
            <div class="entry-date"><span>${escape(drop.topic)}</span>${stamp(drop)}${draftBadge(drop)}</div>
            <h3><a href="${dropPath(drop)}">${escape(drop.title)}</a></h3>
            <p>${escape(drop.hook)}</p>
            <div class="drop-actions">${drop.play ? `<a class="button primary" href="${drop.play.href}">${escape(drop.play.label)}</a>` : ""}<a class="entry-link" href="${dropPath(drop)}">How it works <span aria-hidden="true">→</span></a></div>
          </div>
        </article>`).join("")}
    </section>` : ""}
    <section class="archive" id="milestones" aria-labelledby="milestones-heading">
      <h2 id="milestones-heading">${drops.length ? "Earlier notes" : "Posts"}</h2>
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

for (const drop of drops) {
  writePage(`devblog/${drop.id}/index.html`, page({
    title: `${drop.title} · DegenCity Rio`,
    description: drop.hook,
    path: dropPath(drop),
    cover: dropCover(drop),
    active: "devblog",
    article: true,
    body: `
      <article class="post drop">
        <header class="post-heading">
          <a class="back" href="${journal}">← Devblog</a>
          <div class="post-date"><span>${escape(drop.topic)}</span>${stamp(drop)}${draftBadge(drop)}</div>
          <h1>${escape(drop.title)}</h1>
          <p>${escape(drop.hook)}</p>
          ${drop.play ? `<a class="button primary" href="${drop.play.href}">${escape(drop.play.label)} <span aria-hidden="true">▶</span></a>` : ""}
        </header>
        ${dropMedia(drop, true)}
        <div class="post-body">
          <ul class="stack" aria-label="Built with">${drop.stack.map((item) => `<li>${escape(item)}</li>`).join("")}</ul>
          <section><h2>How it works</h2><ul class="notes">${drop.how.map((line) => `<li>${escape(line)}</li>`).join("")}</ul></section>
          ${drop.broke.length ? `<section><h2>What broke</h2><ul class="notes">${drop.broke.map((line) => `<li>${escape(line)}</li>`).join("")}</ul></section>` : ""}
          <section class="play-links"><h2>Links</h2>
            <ul>${drop.links.map(({ label, href }) => `<li><a href="${escape(href)}">${escape(label)} <span aria-hidden="true">↗</span></a></li>`).join("")}</ul>
          </section>
        </div>
        ${preview ? threadPreview(drop) : ""}
      </article>`,
  }));
}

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
// Anton (SIL OFL 1.1), subset to Latin; its licence ships beside it.
mkdirSync(join(output, "fonts"), { recursive: true });
for (const file of ["anton.woff2", "anton-OFL.txt"]) copyFileSync(join(root, "blog", "fonts", file), join(output, "fonts", file));
for (const file of files) {
  copyFileSync(join(root, "blog", "media", file), join(output, "media", file));
}
console.log(`Built ${drops.length} drop(s)${preview ? " including drafts" : ""} and ${ordered.length} earlier note(s).`);
