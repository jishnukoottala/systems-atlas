// Parses authored content.md files for the content contract, and writes the repository
// artifacts that sit beside each lesson: README.md, diagrams/*.mmd, and exercises/*.md.
// Pages themselves are rendered by the React app (src/) from scripts/export-content.ts.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { esc, newContext, renderBlocks, type Ctx } from './markdown.ts';
import { allEntries, dirOf, routeOf, stableOf, type Entry, type Manifest } from './manifest.ts';

export { loadManifest, loadState, saveJson } from './manifest.ts';

export const SITE_URL = 'https://sd.kootskreate.com';
const LANG_LABEL: Record<string, string> = { typescript: 'TypeScript', python: 'Python', go: 'Go', rust: 'Rust' };

export interface Rendered { entry: Entry; ctx: Ctx; raw: string; lastReviewed: string; dir: string }

/** Renders every section once so the contract can inspect headings, diagrams, and blocks. */
export function renderEntry(entry: Entry, manifest: Manifest): Rendered {
  const byId = new Map(allEntries(manifest).map((t) => [t.id, t]));
  const dir = dirOf(entry);
  const ctx = newContext((short) => {
    const t = byId.get(stableOf(short));
    return t ? esc(t.title) : esc(short);
  });
  const raw = readFileSync(join(dir, 'content.md'), 'utf8');
  const lines = raw.split('\n');
  const lastReviewed = (lines[0].match(/^lastReviewed: (.+)$/) || [])[1] ?? '';
  for (const part of lines.slice(1).join('\n').split(/^(?=## )/m).filter((p) => p.trim())) renderBlocks(part, ctx);
  return { entry, ctx, raw, lastReviewed, dir };
}

/** Writes README.md, diagram sources, and exercise files for one authored entry. */
export function writeArtifacts(r: Rendered, manifest: Manifest) {
  const { entry, dir, ctx } = r;
  const definition = (r.raw.match(/### Definition\n+([^\n]+)/) || [])[1] ?? entry.title;
  const titleOf = (short: string) => manifest.topics.find((x) => x.id === stableOf(short))?.title ?? short;
  const plain = (s: string) => s.replace(/\[\[([oa]\d+)\]\]/g, (_, id: string) => titleOf(id));
  const clean = plain(definition).replace(/[`*]/g, '');

  mkdirSync(join(dir, 'diagrams'), { recursive: true });
  for (const d of ctx.diagrams) writeFileSync(join(dir, 'diagrams', `${d.name}.mmd`), `---\ntitle: ${JSON.stringify(d.title)}\n---\n${d.source}\n`);

  const isTopic = entry.domain !== 'S';
  const diagramLines = ctx.diagrams.map((d) => `- [${d.title}](diagrams/${d.name}.mmd)`).join('\n');
  const langs = entry.requiredLanguages.map((l) => `- [${LANG_LABEL[l]} example](examples/${l}/README.md)`).join('\n');
  writeFileSync(join(dir, 'README.md'), `# ${entry.title}\n\n${clean}\n\n- ID: ${entry.id}\n- Domain: ${entry.domainName}\n- Level: ${entry.level}\n- Last reviewed: ${r.lastReviewed}\n\nRead the interactive lesson at [${SITE_URL}${routeOf(entry)}](${SITE_URL}${routeOf(entry)}). It is rendered from [content.md](content.md).\n\n## Diagrams\n\n${diagramLines}\n\n## Examples\n\n${langs}\n${isTopic ? '\n## Exercises\n\n- [Challenges](exercises/challenges.md)\n- [Solutions](exercises/solutions.md)\n' : ''}`);

  if (isTopic && ctx.challenges.length) {
    mkdirSync(join(dir, 'exercises'), { recursive: true });
    const head = (type: string) => `${type[0].toUpperCase()}${type.slice(1)}`;
    writeFileSync(join(dir, 'exercises', 'challenges.md'), plain(`# Challenges: ${entry.title}\n\n${ctx.challenges.map((c) => `## ${head(c.type)}: ${c.title}\n\n${c.prompt}\n\n**Hint.** ${c.hint}\n`).join('\n')}`));
    writeFileSync(join(dir, 'exercises', 'solutions.md'), plain(`# Solutions: ${entry.title}\n\n${ctx.challenges.map((c) => `## ${head(c.type)}: ${c.title}\n\n${c.solution}\n\n**Common mistakes.** ${c['common mistakes']}\n`).join('\n')}`));
  }
}
