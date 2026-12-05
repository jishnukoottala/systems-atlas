#!/usr/bin/env node
// Writes static HTML for every route so the site reads without JavaScript and works on GitHub
// Pages. Each page embeds its own data for hydration. Runs after both Vite builds.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dist = join(root, 'dist');
const SITE = 'https://sd.kootskreate.com';
const { render, catalog } = await import(pathToFileURL(join(root, 'dist-ssr/entry-server.js')).href);
const template = readFileSync(join(dist, 'index.html'), 'utf8');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

function write(path: string, { title, description, topic = null, indexable = true }: { title: string; description: string; topic?: unknown; indexable?: boolean }) {
  const html = render({ path, topic });
  const meta = [
    `<meta name="description" content="${esc(description)}" />`,
    indexable ? `<link rel="canonical" href="${SITE}${path}" />` : '<meta name="robots" content="noindex" />',
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:type" content="${topic ? 'article' : 'website'}" />`,
    `<meta property="og:url" content="${SITE}${path}" />`,
  ].join('\n    ');
  const out = template
    .replace(/<title>.*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, meta)
    .replace('<!--app-->', html)
    .replace('<!--data-->', `<script type="application/json" id="__atlas">${json({ path, topic })}</script>`);
  const file = join(dist, path, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, out);
}

write('/', { title: 'Systems Atlas', description: 'Master system design from first principles to production.' });
write('/systems-dissect/', { title: 'System dissections | Systems Atlas', description: 'Interview-style system dissections.' });
write('/traceability/', { title: 'Traceability | Systems Atlas', description: 'Coverage of every required topic and system.' });
const routes = ['/', '/systems-dissect/', '/traceability/'];
let n = 0;
for (const t of catalog.topics.filter((x: { written: boolean }) => x.written)) {
  const topic = JSON.parse(readFileSync(join(root, 'public/data/topics', `${t.slug}.json`), 'utf8'));
  write(`/topics/${t.slug}/`, { title: `${topic.title} | Systems Atlas`, description: topic.summary, topic });
  routes.push(`/topics/${t.slug}/`);
  // Example sources, exercises, and diagram sources that lessons link to relatively.
  for (const sub of ['examples', 'exercises', 'diagrams', 'README.md']) {
    const from = join(root, 'topics', t.slug, sub);
    if (existsSync(from)) cpSync(from, join(dist, 'topics', t.slug, sub), { recursive: true, filter: (p) => !/node_modules|\.venv|__pycache__|\.pytest_cache/.test(p) });
  }
  n++;
}
write('/404/', { title: 'Page not found | Systems Atlas', description: 'Page not found.', indexable: false });
cpSync(join(dist, '404/index.html'), join(dist, '404.html'));
rmSync(join(dist, '404'), { recursive: true });
writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes.map((r) => `  <url><loc>${SITE}${r}</loc></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
for (const f of ['CNAME', '.nojekyll']) if (existsSync(join(root, f))) cpSync(join(root, f), join(dist, f));
rmSync(join(root, 'dist-ssr'), { recursive: true, force: true });
console.log(`pre-rendered ${n} topics, catalog, systems, traceability, and 404 into dist/`);
