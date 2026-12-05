#!/usr/bin/env node
// Checks the built site in dist/: internal links and anchors, page structure, duplicate IDs, and
// placeholder text. Run `pnpm build` first.
// Usage: validate-links.ts [--external]   --external also fetches every link in authored content.md.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLACEHOLDER_RE } from './lib/contract.ts';
import { allEntries, dirOf, loadManifest } from './lib/manifest.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.html')) out.push(p);
  }
  return out;
}

const TAG = /<(a|link|script|img)\b[^>]*?\b(href|src)="([^"]*)"/g;
const idsOf = (html: string) => new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
/** Resolves a site URL to a file in dist/, the way GitHub Pages does. */
function fileFor(url: string, from: string) {
  const path = url.startsWith('/') ? join(dist, url) : join(dirname(from), url);
  if (existsSync(path) && statSync(path).isDirectory()) return join(path, 'index.html');
  return path;
}

export function validateLinks() {
  const errors: string[] = [];
  if (!existsSync(dist)) return { errors: ['dist/ does not exist: run pnpm build first'], files: 0 };
  const files = walk(dist);
  const cache = new Map<string, string>();
  const load = (f: string) => { if (!cache.has(f)) cache.set(f, readFileSync(f, 'utf8')); return cache.get(f)!; };
  for (const file of files) {
    const rel = file.slice(dist.length + 1);
    const html = load(file);
    // Only the rendered body counts; embedded page data repeats it.
    const body = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
    const text = body.replace(/<[^>]+>/g, ' ');
    const hit = text.match(PLACEHOLDER_RE);
    if (hit) errors.push(`${rel}: placeholder text "${hit[0]}"`);
    if (!/^<!doctype html>/i.test(html)) errors.push(`${rel}: missing doctype`);
    if (!/<html lang="/.test(html)) errors.push(`${rel}: missing lang`);
    if (!/<title>[^<]+<\/title>/.test(html)) errors.push(`${rel}: missing title`);
    if (!/<meta name="viewport"/.test(html)) errors.push(`${rel}: missing viewport`);
    if ((body.match(/<h1[\s>]/g) || []).length !== 1) errors.push(`${rel}: must have exactly one h1`);
    if (!/<main\b/.test(body)) errors.push(`${rel}: missing main landmark`);
    if (!body.includes('href="#main"')) errors.push(`${rel}: missing skip link`);
    const seen = new Set<string>();
    for (const m of body.matchAll(/\bid="([^"]+)"/g)) { if (seen.has(m[1])) errors.push(`${rel}: duplicate id "${m[1]}"`); seen.add(m[1]); }
    for (const m of body.matchAll(TAG)) {
      const url = m[3].replace(/&amp;/g, '&');
      if (/^(https?:|mailto:|data:)/.test(url)) continue;
      const [path, anchor] = url.split('#');
      const target = path ? fileFor(path, file) : file;
      if (!existsSync(target)) { errors.push(`${rel}: broken link ${url}`); continue; }
      if (anchor && target.endsWith('.html') && !idsOf(load(target)).has(anchor)) errors.push(`${rel}: missing anchor ${url}`);
    }
  }
  return { errors, files: files.length };
}

// Sites that refuse automated clients (401, 403, 429) are neither confirmed nor broken, so they
// go to `blocked` for manual verification rather than failing validation.
export async function checkExternal(urls: Iterable<string>, blocked: string[] = []) {
  const errors: string[] = [];
  for (const url of urls) {
    try {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Mozilla/5.0 curriculum-link-check' } });
      if ([401, 403, 429].includes(res.status)) blocked.push(url);
      else if (res.status >= 400) errors.push(`${url}: HTTP ${res.status}`);
    } catch (err) {
      const e = err as Error & { cause?: { code?: string } };
      errors.push(`${url}: ${e.cause?.code ?? e.message}`);
    }
  }
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.chdir(root);
  const { errors, files } = validateLinks();
  if (process.argv.includes('--external')) {
    const urls = new Set<string>();
    for (const e of allEntries(loadManifest()).filter((x) => x.status === 'complete')) {
      for (const m of readFileSync(join(dirOf(e), 'content.md'), 'utf8').matchAll(/\]\((https?:[^)\s]+)\)/g)) urls.add(m[1]);
    }
    const blocked: string[] = [];
    errors.push(...await checkExternal(urls, blocked));
    blocked.forEach((u) => console.warn(`BLOCKED ${u}: refused the automated check; confirm it manually`));
  }
  errors.forEach((e) => console.error(`ERROR ${e}`));
  console.log(errors.length ? `link validation FAILED: ${errors.length} errors in ${files} pages` : `link validation passed for ${files} pages`);
  process.exit(errors.length ? 1 : 0);
}
