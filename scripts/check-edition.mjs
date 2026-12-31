#!/usr/bin/env node
// Checks an edition before it is published. Exits 1 and lists every problem
// if it isn't fit to publish.
//
//   npm run check                  the newest edition
//   npm run check -- 2026-09-18    one edition; also fails if it doesn't exist

import { loadEditions } from './lib.mjs';

const editions = loadEditions();
const slug = process.argv[2] || editions.at(-1)?.slug;
const index = editions.findIndex((e) => e.slug === slug);

if (index === -1) {
  console.error(`There is no edition for ${slug ?? 'any date'}.`);
  process.exit(1);
}

const { data, problems } = editions[index];
const previous = editions.slice(0, index).findLast((e) => Number.isInteger(e.data?.no));
if (previous && Number.isInteger(data?.no) && data.no <= previous.data.no) {
  problems.push(`no is ${data.no}, but ${previous.slug} was already ${previous.data.no}`);
}

if (problems.length) {
  console.error(`${slug} is not ready to publish:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(`${slug} is ready to publish.`);
