import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CONTENT_DIR = fileURLToPath(new URL('../content/', import.meta.url));

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const isWebUrl = (v) => {
  try { return ['http:', 'https:'].includes(new URL(v).protocol); } catch { return false; }
};

// "2026-09-18" -> "FRIDAY, SEPTEMBER 18, 2026", or null for an impossible date.
export function longDate(slug) {
  const d = new Date(`${slug}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== slug) return null;
  return d.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  }).toUpperCase();
}

// Everything the page needs in order to render. Returns a list of problems;
// an empty list means the edition is publishable. See EDITION.md.
export function findProblems(data, slug) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['the file is not a JSON object'];
  const problems = [];
  const need = (ok, message) => { if (!ok) problems.push(message); };

  const expected = longDate(slug);
  need(expected, `"${slug}" is not a real YYYY-MM-DD date`);
  if (expected) need(data.date === expected, `date is "${data.date}", expected "${expected}"`);
  need(isText(data.vol), 'vol is missing');
  need(Number.isInteger(data.no), 'no is not a whole number');
  need(isText(data.tagline), 'tagline is missing');

  if (!Array.isArray(data.categories) || !data.categories.length) {
    problems.push('categories is missing or empty');
  } else {
    const ids = new Set();
    data.categories.forEach((cat, c) => {
      const at = `categories[${c}]`;
      need(/^[a-z0-9-]+$/.test(cat?.id ?? ''), `${at}.id is not a url-safe id`);
      need(!ids.has(cat?.id), `${at}.id "${cat?.id}" is used twice`);
      ids.add(cat?.id);
      need(isText(cat?.kicker), `${at}.kicker is missing`);
      need(isText(cat?.subhead), `${at}.subhead is missing`);
      if (!Array.isArray(cat?.stories) || !cat.stories.length) {
        problems.push(`${at} has no stories`);
        return;
      }
      cat.stories.forEach((story, s) => {
        const here = `${at}.stories[${s}]`;
        need(isText(story?.headline), `${here}.headline is missing`);
        need(story?.callback == null || isText(story.callback), `${here}.callback must be text or null`);
        need(Array.isArray(story?.body) && story.body.length && story.body.every(isText),
          `${here}.body must be a list of paragraphs`);
        need(Array.isArray(story?.sources) && story.sources.length
          && story.sources.every((x) => isText(x?.name) && isWebUrl(x?.url)),
          `${here}.sources needs at least one name with a web link`);
      });
    });
  }

  need(isText(data.archive?.date), 'archive.date is missing');
  need(Array.isArray(data.archive?.items)
    && data.archive.items.every((i) => isText(i?.category) && isText(i?.text)),
    'archive.items must be a list of { category, text }');
  return problems;
}

// All editions, oldest first: { slug, data, problems }.
export function loadEditions(dir = CONTENT_DIR) {
  return readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((file) => {
    const slug = file.replace(/\.json$/, '');
    try {
      const data = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      return { slug, data, problems: findProblems(data, slug) };
    } catch (err) {
      return { slug, data: null, problems: [`not valid JSON: ${err.message}`] };
    }
  });
}
