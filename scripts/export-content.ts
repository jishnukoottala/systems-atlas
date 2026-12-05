#!/usr/bin/env node
// Exports authored content for the React app. content.md stays the source of truth: prose is
// rendered by the shared Markdown renderer, and interactive blocks (quiz, interview questions,
// failure modes, challenges, diagrams, visuals, terms) become structured data for components.
//
// Writes:
//   src/generated/catalog.json        Slim manifest for the catalog, search, and navigation
//   public/data/topics/<slug>.json    One file per written topic
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc, inline, newContext, renderBlocks, slugId, type Ctx } from './lib/markdown.ts';
import { LAYERS, layerOf } from './lib/layers.ts';
import { allEntries, dirOf, loadManifest, routeOf, stableOf, type Entry } from './lib/manifest.ts';
import { parseDiagram } from '../src/diagrams/parse.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LANG_SOURCES: Record<string, [string, string]> = {
  typescript: ['TypeScript', 'src/index.ts'],
  python: ['Python', 'app/main.py'],
  go: ['Go', 'main.go'],
  rust: ['Rust', 'src/main.rs'],
};
const STRUCTURED = new Set(['q', 'quiz', 'failure', 'challenge', 'hook', 'terms', 'viz']);

type Block = Record<string, unknown> & { t: string };
interface ExportCtx extends Ctx { visuals: string[] }

function makeXref(byId: Map<string, Entry>) {
  return (short: string) => {
    const t = byId.get(stableOf(short));
    if (!t) return esc(short);
    return t.status === 'complete'
      ? `<a href="${routeOf(t)}" data-xref="${t.id}">${esc(t.title)}</a>`
      : `<span class="xref-upcoming">${esc(t.title)} <span class="muted">(upcoming)</span></span>`;
  };
}

// Splits a section into blocks. Plain Markdown is grouped and rendered to HTML; headings and
// structured containers become their own blocks so React can render and navigate them.
function toBlocks(src: string, ctx: ExportCtx, section: string, vizNames: string[], where: string): Block[] {
  const lines = src.split('\n');
  const blocks: Block[] = [];
  let chunk: string[] = [];
  const flush = () => {
    const text = chunk.join('\n').trim();
    chunk = [];
    if (text) blocks.push({ t: 'html', html: renderBlocks(text, ctx) });
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    let mm: RegExpMatchArray | null;
    if ((mm = line.match(/^(#{2,4}) (.+)$/))) {
      flush();
      const level = mm[1].length;
      const id = level === 2 ? slugId(mm[2]) : `${section}--${slugId(mm[2])}`;
      if (level > 2) ctx.headings.push({ level, text: mm[2], id });
      blocks.push({ t: 'heading', level, id, html: inline(mm[2], ctx), text: mm[2] });
      i++;
    } else if (line.startsWith('```')) {
      const info = line.slice(3).trim();
      if (info.startsWith('mermaid')) {
        flush();
        const body: string[] = [];
        i++;
        while (i < lines.length && !lines[i].startsWith('```')) body.push(lines[i++]);
        i++;
        const [name, title, desc] = info.slice(7).split('|').map((x) => x.trim());
        const source = body.join('\n');
        ctx.diagrams.push({ name, title, desc, source });
        let graph = null;
        try { graph = parseDiagram(source); } catch (err) {
          // Unsupported syntax falls back to Mermaid in the browser; say so at build time.
          console.warn(`  ${where}: diagram "${name}" uses Mermaid fallback: ${(err as Error).message}`);
        }
        blocks.push({ t: 'diagram', name, title, desc, source, graph });
      } else {
        chunk.push(line);
        i++;
        while (i < lines.length && !lines[i].startsWith('```')) chunk.push(lines[i++]);
        if (i < lines.length) chunk.push(lines[i++]);
      }
    } else if ((mm = line.match(/^:::(\w+)\s*(.*)$/)) && STRUCTURED.has(mm[1])) {
      flush();
      const body: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') body.push(lines[i++]);
      i++;
      blocks.push(container(mm[1], mm[2].trim(), body.join('\n'), ctx, vizNames));
    } else if (/^:::\w+/.test(line)) {
      // details and note stay prose; keep the whole container together for renderBlocks.
      chunk.push(line);
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') chunk.push(lines[i++]);
      if (i < lines.length) chunk.push(lines[i++]);
    } else {
      chunk.push(line);
      i++;
    }
  }
  flush();
  return blocks;
}

function container(kind: string, args: string, body: string, ctx: ExportCtx, vizNames: string[]): Block {
  const html = (s: string) => renderBlocks(s, ctx);
  if (kind === 'hook') return { t: 'hook', html: html(body) };
  if (kind === 'terms') {
    const items = body.split('\n').filter((l) => l.trim()).map((l) => {
      const [term, meaning, picture = ''] = l.split('|').map((x) => x.trim());
      return { term, meaning: inline(meaning, ctx), picture: picture ? inline(picture, ctx) : '' };
    });
    return { t: 'terms', items };
  }
  if (kind === 'viz') {
    const [name, title, desc] = args.split('|').map((x) => x.trim());
    if (!vizNames.includes(name)) throw new Error(`:::viz ${name} is not registered in src/viz/names.json`);
    const params: Record<string, string> = {};
    const steps: { label: string; set: Record<string, string>; caption: string }[] = [];
    for (const l of body.split('\n')) {
      const at = l.indexOf(':');
      if (at <= 0) continue;
      const key = l.slice(0, at).trim();
      const value = l.slice(at + 1).trim();
      if (key === 'step') {
        // step: Label | key=value, key=value | Caption in Markdown
        const [label, sets = '', caption = ''] = value.split('|').map((x) => x.trim());
        const set = Object.fromEntries(sets.split(',').filter((x) => x.includes('=')).map((x) => x.split('=').map((y) => y.trim())));
        steps.push({ label, set, caption: inline(caption, ctx) });
      } else params[key] = value;
    }
    ctx.visuals.push(name);
    return { t: 'viz', name, title, desc, params, steps };
  }
  if (kind === 'q') {
    const [level, question] = args.split('|').map((x) => x.trim());
    ctx.questions.push({ level, question, body });
    return { t: 'q', level: level.toLowerCase(), question: inline(question, ctx), html: html(body) };
  }
  if (kind === 'failure') {
    ctx.failures.push({ name: args, body });
    const fields = body.split('\n').filter(Boolean).map((l) => {
      const at = l.indexOf(':');
      return { label: l.slice(0, at), html: inline(l.slice(at + 1).trim(), ctx) };
    });
    return { t: 'failure', id: `failure-${slugId(args)}`, name: inline(args, ctx), text: args, fields };
  }
  if (kind === 'challenge') {
    const [type, title] = args.split('|').map((x) => x.trim());
    const parts = body.split(/^>>> /m);
    const named: Record<string, string> = {};
    for (const p of parts.slice(1)) {
      const nl = p.indexOf('\n');
      named[p.slice(0, nl).trim().toLowerCase()] = html(p.slice(nl + 1).trim());
    }
    ctx.challenges.push({ type, title, prompt: parts[0] });
    return { t: 'challenge', kind: type.toLowerCase(), title: inline(title, ctx), prompt: html(parts[0].trim()), hint: named.hint ?? '', solution: named.solution ?? '', mistakes: named['common mistakes'] ?? '' };
  }
  if (kind === 'quiz') {
    const lines = body.split('\n').filter(Boolean);
    const options = lines.filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
    const explain = lines.filter((l) => !l.startsWith('- ')).join(' ');
    const correct = options.findIndex((o) => o.startsWith('*'));
    ctx.quiz.push({ question: args, options, correct, explain });
    return { t: 'quiz', question: inline(args, ctx), options: options.map((o) => inline(o.replace(/^\*/, ''), ctx)), correct, explain: inline(explain, ctx) };
  }
  throw new Error(`Unknown container :::${kind}`);
}

// The definition's first sentence, shortened at a colon when that still leaves a full thought.
function subtitleOf(definition: string) {
  const first = definition.split(/(?<=\.)\s/)[0];
  const colon = first.indexOf(':');
  return colon >= 40 ? `${first.slice(0, colon)}.` : first;
}

function exportTopic(t: Entry, byId: Map<string, Entry>, vizNames: string[]) {
  const dir = join(root, dirOf(t));
  const raw = readFileSync(join(dir, 'content.md'), 'utf8');
  const lines = raw.split('\n');
  const lastReviewed = (lines[0].match(/^lastReviewed: (.+)$/) || [])[1] ?? '';
  const ctx: ExportCtx = { ...newContext(makeXref(byId)), visuals: [] };
  const parts = lines.slice(1).join('\n').split(/^(?=## )/m).filter((p) => p.trim());
  const sections = parts.map((p) => {
    const title = p.slice(3, p.indexOf('\n')).trim();
    const id = slugId(title);
    const blocks = toBlocks(p, ctx, id, vizNames, t.id);
    if (title === 'Implementation') {
      const items = t.requiredLanguages.map((lang) => {
        const [label, file] = LANG_SOURCES[lang];
        const path = join(dir, 'examples', lang, file);
        return existsSync(path) ? { lang, label, file: `examples/${lang}/${file}`, readme: `examples/${lang}/README.md`, code: readFileSync(path, 'utf8') } : null;
      }).filter(Boolean);
      if (items.length) blocks.push({ t: 'heading', level: 3, id: `${id}--example-source`, html: 'Example source', text: 'Example source' }, { t: 'examples', items });
    }
    if (title === 'Industry standards and trends') {
      blocks.push({ t: 'html', html: `<p class="muted">Links in this section were checked on ${esc(lastReviewed)} (access date). Items labelled as emerging or inferred are not settled facts and should be re-checked before you rely on them.</p>` });
    }
    return { id, title, layer: layerOf(title), blocks };
  });
  const definition = (raw.match(/### Definition\n+([^\n]+)/) || [])[1] ?? t.title;
  const plain = (s: string) => s.replace(/\[\[([oa]\d+)\]\]/g, (_, id: string) => byId.get(stableOf(id))?.title ?? id).replace(/[`*]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  const ref = (id: string) => { const x = byId.get(id)!; return { id, title: x.title, route: routeOf(x), written: x.status === 'complete' }; };
  return {
    id: t.id, slug: t.slug, route: routeOf(t), title: t.title, domain: t.domain, domainName: t.domainName,
    level: t.level, studyMinutes: t.studyMinutes, lastReviewed,
    summary: plain(definition).slice(0, 200),
    subtitle: subtitleOf(plain(definition)),
    prerequisites: t.prerequisites.map(ref), related: t.relatedTopics.map(ref),
    counts: { questions: ctx.questions.length, quiz: ctx.quiz.length, failures: ctx.failures.length, diagrams: ctx.diagrams.length, visuals: ctx.visuals.length },
    sections,
  };
}

export function exportContent() {
  const cwd = process.cwd();
  process.chdir(root);
  const m = loadManifest();
  const byId = new Map(allEntries(m).map((t) => [t.id, t]));
  const vizNames: string[] = JSON.parse(readFileSync(join(root, 'src/viz/names.json'), 'utf8'));
  const outData = join(root, 'public/data/topics');
  const outGen = join(root, 'src/generated');
  mkdirSync(outData, { recursive: true });
  mkdirSync(outGen, { recursive: true });

  const missingStart: string[] = [];
  let n = 0;
  for (const t of m.topics.filter((x) => x.status === 'complete')) {
    const data = exportTopic(t, byId, vizNames);
    writeFileSync(join(outData, `${t.slug}.json`), JSON.stringify(data));
    if (data.sections[0]?.title !== 'Start here') missingStart.push(t.id);
    n++;
  }

  // Keywords are only the words a title does not already contain, to keep the bundle small.
  const slim = (t: Entry) => {
    const inTitle = new Set(t.title.toLowerCase().split(/[^a-z0-9]+/));
    return {
      id: t.id, title: t.title, slug: t.slug, route: routeOf(t), domain: t.domain, level: t.level,
      studyMinutes: t.studyMinutes, written: t.status === 'complete',
      keywords: [...new Set(t.keywords)].filter((k) => !inTitle.has(k)).join(' '),
      ...(t.originalTopicNumber ? { o: t.originalTopicNumber } : {}),
      ...(t.additionalTopicNumber ? { a: t.additionalTopicNumber } : {}),
    };
  };
  writeFileSync(join(outGen, 'catalog.json'), JSON.stringify({
    title: m.title, tagline: m.tagline, storageNamespace: m.storageNamespace, domains: m.domains, layers: LAYERS,
    topics: m.topics.map(slim), systems: m.systems.map(slim), patterns: { status: m.patterns.status, items: m.patterns.items },
  }));
  console.log(`exported ${n} topics and a catalog of ${m.topics.length + m.systems.length} entries`);
  if (missingStart.length) console.log(`  without "Start here" yet: ${missingStart.join(', ')}`);
  process.chdir(cwd);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) exportContent();
