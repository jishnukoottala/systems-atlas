import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { Catalog, CatalogEntry } from '../content/types';
import { Link } from '../lib/router';
import { exportJson, importJson, resetAll, statusOf, useStore, type Status } from '../lib/progress';

const LEVELS = ['Foundational', 'Intermediate', 'Advanced', 'Principal'];
const LEVEL_DOT: Record<string, string> = { Foundational: 'var(--l1)', Intermediate: 'var(--l2)', Advanced: 'var(--slow)', Principal: 'var(--l3)' };

export function CatalogPage({ catalog }: { catalog: Catalog }) {
  const store = useStore();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q);
  const [domain, setDomain] = useState('');
  const [level, setLevel] = useState('');
  const [onlyWritten, setOnlyWritten] = useState(false);
  const [status, setStatusFilter] = useState('');
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target as HTMLElement).closest('input,textarea,select')) { e.preventDefault(); search.current?.focus(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  const all = [...catalog.topics, ...catalog.systems];
  const st = (id: string): Status => (mounted ? statusOf(store, id) : 'not-started');
  const terms = dq.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = useMemo(() => all.filter((t) =>
    (!domain || t.domain === domain) && (!level || t.level === level) && (!onlyWritten || t.written)
    && (!status || st(t.id) === status)
    && terms.every((w) => `${t.title} ${t.keywords} ${t.id}`.toLowerCase().includes(w)),
  ), [dq, domain, level, onlyWritten, status, store, mounted]); // eslint-disable-line react-hooks/exhaustive-deps

  const written = catalog.topics.filter((t) => t.written);
  const done = all.filter((t) => st(t.id) === 'complete');
  const remainingMin = all.filter((t) => st(t.id) !== 'complete').reduce((s, t) => s + t.studyMinutes, 0);
  const last = mounted && store.lastVisited ? all.find((t) => t.id === store.lastVisited && t.written) : undefined;
  const groups = [...Object.entries(catalog.domains), ['S', 'Systems dissected'] as [string, string]];
  const filtering = Boolean(dq || domain || level || onlyWritten || status);

  return (
    <main id="main" className="mx-auto max-w-[90rem] px-4 sm:px-6">
      <section className="grid gap-8 pb-8 pt-10 sm:pt-16 lg:grid-cols-[1.4fr_1fr] lg:items-end">
        <div>
          <p className="font-mono text-sm text-ink-2">For senior engineers growing into principal and architect roles</p>
          <h1 className="mt-3 font-mono text-4xl font-bold leading-[1.05] tracking-tight text-ink sm:text-6xl">Learn how systems behave, then how to decide.</h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-ink-2">
            Every lesson starts in plain words, names the terms before it uses them, then climbs three layers: intuition, mechanism, and principal judgment. Live models show the system moving.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {last
              ? <Link to={last.route} className="chunky inline-flex min-h-12 items-center rounded-xl bg-ink px-5 font-mono text-sm font-bold text-paper">Continue: {last.title} →</Link>
              : written[0] && <Link to={written.find((t) => t.id === 'O091')?.route ?? written[0].route} className="chunky inline-flex min-h-12 items-center rounded-xl bg-ink px-5 font-mono text-sm font-bold text-paper">Start with Throughput →</Link>}
            <a href="#browse" className="chunky inline-flex min-h-12 items-center rounded-xl bg-card px-5 font-mono text-sm font-bold text-ink">Browse all {catalog.topics.length} topics</a>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3">
          <Stat label="Topics written" value={`${written.length}`} sub={`of ${catalog.topics.length}`} />
          <Stat label="System dissections" value={`${catalog.systems.filter((s) => s.written).length}`} sub={`of ${catalog.systems.length}`} />
          <Stat label="You completed" value={mounted ? `${done.length}` : '0'} sub={`of ${all.length}`} />
          <Stat label="Study time left" value={`${Math.round(remainingMin / 60)}`} sub="hours, estimated" />
        </dl>
      </section>

      <section id="browse" className="scroll-mt-20">
        <form role="search" onSubmit={(e) => e.preventDefault()} className="sticky top-14 z-20 -mx-4 border-b border-line bg-paper/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6">
          <div className="flex flex-col gap-2 lg:flex-row">
            <label className="relative flex-1">
              <span className="sr-only">Search titles and keywords</span>
              <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden><path d="M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-4.3-4.3" /></svg>
              <input ref={search} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search 358 topics and systems  ( / )" className="min-h-11 w-full rounded-xl border-[1.5px] border-line-strong bg-card pl-9 pr-3 text-base text-ink placeholder:text-muted" />
            </label>
            <div className="no-scrollbar flex gap-2 overflow-x-auto">
              <Select label="Domain" value={domain} onChange={setDomain} options={groups.map(([k, v]) => [k, k === 'S' ? v : `${k}. ${v}`])} />
              <Select label="Level" value={level} onChange={setLevel} options={LEVELS.map((l) => [l, l])} />
              <Select label="Your progress" value={status} onChange={setStatusFilter} options={[['not-started', 'Not started'], ['in-progress', 'In progress'], ['complete', 'Complete']]} />
              <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-line bg-card px-3 text-sm text-ink">
                <input type="checkbox" checked={onlyWritten} onChange={(e) => setOnlyWritten(e.target.checked)} className="accent-[var(--accent)]" /> Written only
              </label>
            </div>
          </div>
          <p className="mt-2 font-mono text-xs text-muted" role="status" aria-live="polite">{filtered.length} of {all.length} shown</p>
        </form>

        <div className="mt-6 space-y-3">
          {groups.map(([code, name], gi) => {
            const items = filtered.filter((t) => t.domain === code);
            if (!items.length) return null;
            const total = all.filter((t) => t.domain === code);
            const w = total.filter((t) => t.written).length;
            return (
              <details key={code} open={filtering || gi === 0 || w > 0} className="group rounded-2xl border border-line bg-card open:border-line-strong">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl border-[1.5px] border-line-strong bg-paper font-mono text-sm font-bold text-ink">{code}</span>
                  <span className="flex-1 font-semibold text-ink">{name}</span>
                  <span className="hidden font-mono text-xs text-muted sm:inline">{total.length} items · {w} written</span>
                  <svg viewBox="0 0 24 24" className="size-4 text-muted transition group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden><path d="M6 9l6 6 6-6" /></svg>
                </summary>
                <ul className="grid gap-px border-t border-line bg-line sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((t) => <Row key={t.id} t={t} status={st(t.id)} />)}
                </ul>
              </details>
            );
          })}
        </div>

        <ProgressIO ids={all.map((t) => t.id)} />
      </section>
    </main>
  );
}

function Row({ t, status }: { t: CatalogEntry; status: Status }) {
  const inner = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className={`font-medium leading-snug ${t.written ? 'text-ink' : 'text-muted'}`}>{t.title}</span>
        {status !== 'not-started' && <span className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[0.65rem] font-bold uppercase ${status === 'complete' ? 'bg-ok/20 text-ink' : 'bg-slow/20 text-ink'}`}>{status === 'complete' ? 'done' : 'reading'}</span>}
      </span>
      <span className="mt-1 flex items-center gap-2 font-mono text-[0.7rem] text-muted">
        <span className="size-2 rounded-full" style={{ background: LEVEL_DOT[t.level] ?? 'var(--muted)' }} aria-hidden />
        {t.level} · {t.studyMinutes} min · {t.id}{!t.written && ' · upcoming'}
      </span>
    </>
  );
  return (
    <li className="bg-card">
      {t.written
        ? <Link to={t.route} className="block min-h-16 px-4 py-3 transition hover:bg-sunk">{inner}</Link>
        : <div className="block min-h-16 px-4 py-3">{inner}</div>}
    </li>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="chunky rounded-2xl bg-card p-4">
      <dt className="font-mono text-[0.7rem] uppercase tracking-[0.08em] text-muted">{label}</dt>
      <dd className="mt-1 font-mono text-3xl font-bold tabular-nums text-ink">{value}<span className="ml-1.5 text-sm font-medium text-muted">{sub}</span></dd>
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="shrink-0">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="min-h-11 max-w-[14rem] rounded-xl border border-line bg-card px-3 text-sm text-ink">
        <option value="">{label}: all</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function ProgressIO({ ids }: { ids: string[] }) {
  const [msg, setMsg] = useState('');
  const download = () => {
    const url = URL.createObjectURL(new Blob([exportJson()], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'systems-atlas-progress.json' });
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Progress exported.');
  };
  return (
    <div className="mt-8 flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-line p-4 text-sm">
      <span className="mr-2 font-mono text-xs uppercase tracking-wider text-muted">Your progress file</span>
      <button type="button" onClick={download} className="min-h-11 rounded-xl border border-line bg-card px-3 text-ink">Export</button>
      <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-line bg-card px-3 text-ink">
        Import
        <input type="file" accept="application/json" className="sr-only" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try { const r = importJson(await f.text(), ids); setMsg(`Imported ${r.imported} entries, skipped ${r.skipped}.`); } catch (err) { setMsg(`Import failed: ${(err as Error).message}`); }
        }} />
      </label>
      <button type="button" onClick={() => { if (confirm('Reset all progress in this browser?')) { resetAll(); setMsg('Progress reset.'); } }} className="min-h-11 rounded-xl border border-line bg-card px-3 text-ink">Reset</button>
      <span role="status" aria-live="polite" className="text-muted">{msg}</span>
    </div>
  );
}
