#!/usr/bin/env node
// Renders every publishable edition in content/ to static pages. Pure
// templating: no secrets, no network calls.
//
//   dist/index.html                    the newest edition
//   dist/editions/<date>/index.html    each edition, at a permanent address
//   dist/archive/index.html            the list of all editions
//
// An edition that fails the checks in lib.mjs is skipped, so one bad file
// can't take the site down.

import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { loadEditions } from './lib.mjs';

// --- design tokens, copied from the original Stack Wire template ---------
const TEMPLATE_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,500&family=Public+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap');
  :root {
    --paper: #eef1f4; --paper-raised: #ffffff; --ink: #1b2230; --ink-soft: #4c5566; --ink-faint: #7c8494;
    --rule: #cdd4dd; --accent: #a85a1c; --accent-ink: #7a4210; --accent-soft: #a85a1c1c; --teal: #2c6e6b;
    --yesterday-bg: #e6e2d8; --yesterday-ink: #5c5647; --yesterday-rule: #d3ccb9;
    --shadow: 0 1px 2px rgba(27,34,48,0.06), 0 8px 24px rgba(27,34,48,0.05); --focus: #2c6e6b;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --paper: #10131a; --paper-raised: #171b24; --ink: #e8eaef; --ink-soft: #a8afbd; --ink-faint: #6b7386;
      --rule: #2a3040; --accent: #e0973f; --accent-ink: #f2b874; --accent-soft: #e0973f26; --teal: #6bbab6;
      --yesterday-bg: #1c1f27; --yesterday-ink: #9b9584; --yesterday-rule: #33362f;
      --shadow: 0 1px 2px rgba(0,0,0,0.3), 0 8px 24px rgba(0,0,0,0.35); --focus: #6bbab6;
    }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--paper); color: var(--ink); font-family: 'Public Sans', ui-sans-serif, system-ui, sans-serif; padding: 32px 20px 64px; line-height: 1.55; }
  a { color: var(--teal); }
  .wrap { max-width: 980px; margin: 0 auto; }
  .masthead { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; border-bottom: 3px solid var(--ink); padding-bottom: 14px; margin-bottom: 6px; }
  .masthead-title { font-family: 'Newsreader', Georgia, serif; font-weight: 600; font-size: clamp(2.1rem, 5vw, 3.1rem); margin: 0; display: flex; align-items: center; gap: 12px; }
  .masthead-title a { color: inherit; text-decoration: none; }
  .masthead-title .dot { color: var(--accent); }
  .masthead-logo { width: 0.72em; height: 0.72em; flex-shrink: 0; }
  .masthead-meta { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--ink-soft); text-align: right; line-height: 1.7; }
  .masthead-tagline { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--ink-faint); text-transform: uppercase; letter-spacing: 0.1em; padding: 10px 0 22px; border-bottom: 1px solid var(--rule); margin-bottom: 22px; }
  .edition-nav { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px 20px; font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; margin-bottom: 28px; }
  .edition-nav a { padding: 6px 0; }
  .edition-list { list-style: none; margin: 0; padding: 0; }
  .edition-list li { padding: 18px 0; border-bottom: 1px solid var(--rule); }
  .edition-list a { font-family: 'Newsreader', serif; font-weight: 600; font-size: 1.32rem; line-height: 1.28; color: var(--ink); }
  .edition-list .date { display: block; font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--ink-soft); margin-bottom: 4px; }
  a:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  .edition { display: grid; grid-template-columns: 200px 1fr; gap: 40px; align-items: start; }
  .index { position: sticky; top: 20px; display: flex; flex-direction: column; gap: 2px; }
  .index-label { font-family: 'JetBrains Mono', monospace; font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.1em; color: var(--ink-faint); margin-bottom: 8px; }
  .index a { font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; color: var(--ink-soft); text-decoration: none; padding: 6px 0; border-bottom: 1px solid var(--rule); }
  .index .count { color: var(--ink-faint); margin-left: 6px; }
  @media (max-width: 720px) { .edition { grid-template-columns: 1fr; gap: 24px; } .index { position: static; } .masthead-meta { text-align: left; } .category-head { flex-wrap: wrap; } }
  section.category { padding-block: 26px; border-bottom: 1px solid var(--rule); }
  section.category:first-child { padding-top: 0; }
  .category-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 16px; }
  .category-head .kicker { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent-ink); background: var(--accent-soft); padding: 3px 8px; border-radius: 3px; }
  .category-head h2 { font-family: 'Newsreader', serif; font-weight: 500; font-style: italic; font-size: 1rem; color: var(--ink-faint); margin: 0; }
  .story { padding-block: 14px; }
  .story + .story { border-top: 1px dashed var(--rule); }
  .story h3 { font-family: 'Newsreader', serif; font-weight: 600; font-size: 1.32rem; line-height: 1.28; margin: 0 0 8px; }
  .story p { margin: 0 0 8px; color: var(--ink-soft); max-width: 66ch; }
  .story .src { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--ink-faint); }
  .story .src a { color: var(--ink-faint); }
  .callback { display: inline-flex; gap: 6px; align-items: baseline; font-size: 0.85rem; color: var(--teal); background: color-mix(in srgb, var(--teal) 10%, transparent); border-left: 2px solid var(--teal); padding: 6px 10px; margin: 4px 0 10px; border-radius: 0 3px 3px 0; }
  .callback .tag { font-family: 'JetBrains Mono', monospace; font-size: 0.66rem; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.85; }
  .archive { margin-top: 40px; background: var(--yesterday-bg); border: 1px solid var(--yesterday-rule); border-radius: 6px; padding: 22px 24px; }
  .archive-head { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--yesterday-rule); }
  .archive-head h2 { font-family: 'Newsreader', serif; font-style: italic; font-weight: 500; font-size: 1.15rem; color: var(--yesterday-ink); margin: 0; }
  .archive-head .date { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--yesterday-ink); opacity: 0.8; }
  .archive ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; }
  .archive li { color: var(--yesterday-ink); font-size: 0.92rem; padding-left: 16px; position: relative; }
  .archive li::before { content: "—"; position: absolute; left: 0; opacity: 0.6; }
  .archive li b { color: var(--ink); font-weight: 600; }
  footer { max-width: 980px; margin: 40px auto 0; font-family: 'JetBrains Mono', monospace; font-size: 0.68rem; color: var(--ink-faint); text-align: center; }
`;

// Logo mark: three stacked bars ("Stack") with the middle one running out
// into a wire that ends in a node ("Wire"). The favicon is a fixed-color
// copy since a data-URI <link rel="icon"> renders in its own document
// context and can't see this page's CSS variables.
const LOGO_SVG = `<svg class="masthead-logo" viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="4" y="7" width="18" height="4" rx="2" fill="var(--ink)"/>
      <rect x="4" y="18" width="24" height="4" rx="2" fill="var(--ink)"/>
      <rect x="4" y="29" width="14" height="4" rx="2" fill="var(--ink)"/>
      <path d="M28 20 H35" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="37" cy="20" r="3" fill="var(--accent)"/>
    </svg>`;
const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
  <rect width="40" height="40" rx="8" fill="#1b2230"/>
  <rect x="6" y="9" width="16" height="4" rx="2" fill="#eef1f4"/>
  <rect x="6" y="18" width="21" height="4" rx="2" fill="#eef1f4"/>
  <rect x="6" y="27" width="12" height="4" rx="2" fill="#eef1f4"/>
  <path d="M27 20 H33" stroke="#e0973f" stroke-width="2.5" stroke-linecap="round"/>
  <circle cx="35" cy="20" r="3" fill="#e0973f"/>
</svg>`;
const FAVICON_HREF = `data:image/svg+xml,${encodeURIComponent(FAVICON_SVG)}`;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function renderStory(story) {
  const callback = story.callback
    ? `<div class="callback"><span class="tag">Thread</span> ${esc(story.callback)}</div>`
    : '';
  const body = story.body.map((p) => `<p>${esc(p)}</p>`).join('\n          ');
  const sources = story.sources
    .map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`)
    .join(', ');
  return `
        <div class="story">
          <h3>${esc(story.headline)}</h3>
          ${callback}
          ${body}
          <p class="src">Source: ${sources}</p>
        </div>`;
}

function renderCategory(cat) {
  const stories = cat.stories.map(renderStory).join('\n');
  return `
      <section class="category" id="${esc(cat.id)}">
        <div class="category-head"><span class="kicker">${esc(cat.kicker)}</span><h2>${esc(cat.subhead)}</h2></div>
${stories}
      </section>`;
}

function renderIndex(categories) {
  return categories
    .map((c) => `<a href="#${esc(c.id)}">${esc(c.kicker)} <span class="count">${c.stories.length}</span></a>`)
    .join('\n      ');
}

function renderArchive(archive) {
  const items = archive.items
    .map((i) => `<li><b>${esc(i.category)}:</b> ${esc(i.text)}</li>`)
    .join('\n      ');
  return `
  <div class="archive">
    <div class="archive-head">
      <h2>Previous edition</h2>
      <span class="date">${esc(archive.date)}</span>
    </div>
    <ul>
      ${items}
    </ul>
  </div>`;
}

// `root` is the relative path back to the top of the site. The site is served
// from a subfolder on GitHub Pages, so links can't start with "/".
function renderPage({ root, title, meta, tagline, main }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<link rel="icon" type="image/svg+xml" href="${FAVICON_HREF}">
<style>
${TEMPLATE_CSS}
</style>
</head>
<body>
<div class="wrap">
  <div class="masthead">
    <h1 class="masthead-title">${LOGO_SVG}<a href="${root}">Stack Wire<span class="dot">.</span></a></h1>
    <div class="masthead-meta">${meta}</div>
  </div>
  <div class="masthead-tagline">${esc(tagline)}</div>
${main}
  <footer>STACK WIRE — AUTOMATED DAILY BRIEFING</footer>
</div>
</body>
</html>
`;
}

function renderEdition(index, root) {
  const { data } = editions[index];
  const link = (edition, label) => (edition
    ? `<a href="${root}editions/${edition.slug}/">${label}</a>` : '');
  const nav = editions.length > 1 ? `
  <nav class="edition-nav" aria-label="Editions">
    ${link(editions[index - 1], '&larr; Older edition')}
    <a href="${root}archive/">All editions</a>
    ${link(editions[index + 1], 'Newer edition &rarr;')}
  </nav>` : '';
  return renderPage({
    root,
    title: `Stack Wire — ${data.date}`,
    meta: `VOL. ${esc(data.vol)} &middot; NO. ${esc(data.no)}<br>${esc(data.date)}`,
    tagline: data.tagline,
    main: `${nav}
  <div class="edition">
    <nav class="index" aria-label="Sections">
      <div class="index-label">In this edition</div>
      ${renderIndex(data.categories)}
    </nav>
    <div class="stories">
${data.categories.map(renderCategory).join('\n')}
    </div>
  </div>
${data.archive.items.length ? renderArchive(data.archive) : ''}`,
  });
}

function renderEditionList(root) {
  const items = [...editions].reverse().map(({ slug, data }) => `
    <li><span class="date">${esc(data.date)}</span><a href="${root}editions/${slug}/">${esc(data.categories[0].stories[0].headline)}</a></li>`);
  return renderPage({
    root,
    title: 'Stack Wire — All editions',
    meta: `${editions.length} EDITION${editions.length === 1 ? '' : 'S'}`,
    tagline: 'All editions',
    main: `<ul class="edition-list">${items.join('')}\n  </ul>`,
  });
}

const all = loadEditions();
const editions = all.filter((e) => !e.problems.length);
for (const { slug, problems } of all.filter((e) => e.problems.length)) {
  console.warn(`Skipping ${slug}: ${problems.join('; ')}`);
}
if (!editions.length) throw new Error('No publishable editions in content/.');

const write = (dir, html) => {
  mkdirSync(`dist/${dir}`, { recursive: true });
  writeFileSync(`dist/${dir}index.html`, html);
};

rmSync('dist', { recursive: true, force: true });
write('', renderEdition(editions.length - 1, './'));
write('archive/', renderEditionList('../'));
editions.forEach((e, i) => write(`editions/${e.slug}/`, renderEdition(i, '../../')));

console.log(`Built ${editions.length} edition(s); newest is ${editions.at(-1).slug}.`);
