#!/usr/bin/env node
// Content step of the site build: regenerates each authored lesson's README, diagram sources, and
// exercises, then exports lesson data for the React app. `pnpm build` runs this first.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allEntries, dirOf, loadManifest } from './lib/manifest.ts';
import { renderEntry, writeArtifacts } from './lib/render.ts';
import { exportContent } from './export-content.ts';

process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const m = loadManifest();
let n = 0;
for (const e of allEntries(m)) {
  if (!existsSync(join(dirOf(e), 'content.md'))) continue;
  writeArtifacts(renderEntry(e, m), m);
  n++;
}
console.log(`wrote artifacts for ${n} authored lessons`);
exportContent();
