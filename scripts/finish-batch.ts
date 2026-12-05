#!/usr/bin/env node
// Validates authored entries and marks them complete only if everything passes.
// Usage: finish-batch.ts ID [ID...]
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkEntry, validateManifest } from './validate-manifest.ts';
import { checkExternal, validateLinks } from './validate-links.ts';
import { runExamples } from './validate-examples.ts';
import { allEntries, dirOf, loadManifest, loadState, saveJson } from './lib/manifest.ts';

process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const ids = process.argv.slice(2);
const build = () => spawnSync('pnpm', ['run', 'build'], { stdio: 'inherit' }).status === 0;
if (!build()) { console.error('ERROR site build failed'); process.exit(1); }
const m = loadManifest();
const state = loadState();
const today = new Date().toISOString().slice(0, 10);
const doneBefore = allEntries(m).filter((x) => x.status === 'complete').length;
const batch = Math.floor(doneBefore / state.batchSize) + 1;
let okAll = true;

for (const id of ids) {
  const e = allEntries(m).find((x) => x.id === id);
  if (!e) { console.error(`ERROR unknown ID: ${id}`); okAll = false; continue; }
  const errors = checkEntry(e, m);
  const content = readFileSync(join(dirOf(e), 'content.md'), 'utf8');
  const sources = [...content.matchAll(/\]\((https?:[^)\s]+)\)/g)].map((x) => x[1]);
  if (e.domain !== 'S' && sources.length < 3) errors.push(`${id}: needs at least 3 primary-source links, has ${sources.length}`);
  const blocked: string[] = [];
  errors.push(...(await checkExternal(new Set(sources), blocked)).map((x) => `${id}: source ${x}`));
  for (const url of blocked) {
    const claim = `${id}: ${url} refused the automated link check; confirm it manually`;
    if (!state.claimsRequiringVerification.includes(claim)) state.claimsRequiringVerification.push(claim);
  }
  const examples = runExamples(e);
  for (const [lang, out] of Object.entries(examples)) if (out.startsWith('failed')) errors.push(`${id}: ${lang} ${out}`);
  state.items[id] = { status: errors.length ? 'generating' : 'complete', batch, examples, sourcesChecked: today, title: e.title };
  if (errors.length) { okAll = false; errors.forEach((x) => console.error(`ERROR ${x}`)); }
  else { e.status = 'complete'; console.log(`complete: ${id} ${e.title}`, examples); }
}
saveJson('curriculum-manifest.json', m);
// Rebuild so newly completed entries get pages, then check the whole site.
if (!build()) { console.error('ERROR site build failed'); okAll = false; }
const links = validateLinks();
const manifest = validateManifest();
[...links.errors, ...manifest.errors].forEach((x) => { console.error(`ERROR ${x}`); okAll = false; });
const doneNow = allEntries(m).filter((x) => x.status === 'complete').length;
state.batchesCompleted = Math.floor(doneNow / state.batchSize);
const pending = allEntries(m).filter((x) => x.status !== 'complete');
state.phase = pending.some((x) => x.domain !== 'S') ? 2 : pending.length ? 3 : 4;
state.nextItems = pending.slice(0, state.batchSize).map((x) => x.id);
state.updatedAt = new Date().toISOString();
saveJson('generation-state.json', state);
console.log(manifest.counts, `next: ${state.nextItems.join(', ')}`);
console.log(okAll ? 'batch passed' : 'batch FAILED');
process.exit(okAll ? 0 : 1);
