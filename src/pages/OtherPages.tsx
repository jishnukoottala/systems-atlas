import type { Catalog, CatalogEntry } from '../content/types';
import { Link } from '../lib/router';

export function SystemsPage({ catalog }: { catalog: Catalog }) {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="font-mono text-4xl font-bold tracking-tight text-ink">System dissections</h1>
      <p className="mt-3 text-lg leading-relaxed text-ink-2">Interview-style designs for {catalog.systems.length} classes of system. Company names describe an educational class of system. Each page separates publicly documented facts, reasonable inference, and hypothetical design, and none claims to reproduce a private architecture.</p>
      <p className="mt-2 text-sm text-muted">Cross-cutting patterns cover {catalog.patterns.items.join(', ').toLowerCase()}.</p>
      <ul className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
        {catalog.systems.map((s) => (
          <li key={s.id} className="bg-card px-4 py-3">
            {s.written ? <Link to={s.route} className="font-medium text-ink underline">{s.title}</Link> : <span className="text-muted">{s.title}</span>}
            <span className="ml-2 font-mono text-xs text-muted">{s.id}{!s.written && ' · upcoming'}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}

export function NotFound({ message }: { message?: string }) {
  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-24 sm:px-6">
      <h1 className="font-mono text-3xl font-bold text-ink">Page not found</h1>
      <p className="mt-3 text-ink-2">{message ?? 'This page does not exist, or it is still upcoming.'}</p>
      <p className="mt-6"><Link to="/" className="font-mono font-semibold text-accent underline">Return to the curriculum</Link></p>
    </main>
  );
}

/** Every required item and where it lives, as on the original site. */
export function TraceabilityPage({ catalog }: { catalog: Catalog }) {
  const originals = catalog.topics.filter((t) => t.o).sort((a, b) => a.o! - b.o!);
  const additional = catalog.topics.filter((t) => t.a).sort((a, b) => a.a! - b.a!);
  const page = (t: CatalogEntry) => (t.written ? <Link to={t.route} className="text-accent underline">{t.slug}</Link> : <code className="text-muted">{t.route}</code>);
  const status = (t: CatalogEntry) => (t.written ? 'Written and validated' : 'Upcoming');
  const th = 'sticky top-0 bg-sunk px-3 py-2 text-left font-mono text-[0.7rem] uppercase tracking-wider text-ink';
  const td = 'border-t border-line px-3 py-2 align-top';
  const Table = ({ rows, num }: { rows: CatalogEntry[]; num: (t: CatalogEntry) => number | undefined }) => (
    <div className="mt-4 max-h-[70vh] overflow-auto rounded-2xl border border-line bg-card">
      <table className="w-full text-sm text-ink-2">
        <thead><tr><th scope="col" className={th}>No.</th><th scope="col" className={th}>Title</th><th scope="col" className={th}>ID</th><th scope="col" className={th}>Domain</th><th scope="col" className={th}>Page</th><th scope="col" className={th}>Coverage</th></tr></thead>
        <tbody>{rows.map((t) => <tr key={t.id}><td className={td}>{num(t)}</td><td className={td}>{t.title}</td><td className={`${td} font-mono`}>{t.id}</td><td className={td}>{t.domain}</td><td className={td}>{page(t)}</td><td className={td}>{status(t)}</td></tr>)}</tbody>
      </table>
    </div>
  );
  return (
    <main id="main" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="font-mono text-4xl font-bold tracking-tight text-ink">Traceability</h1>
      <p className="mt-3 max-w-3xl text-lg leading-relaxed text-ink-2">Every required item and where it lives. Each original topic has its own canonical page, because none of the 111 originals is an exact duplicate of an additional topic. Closely related topics are cross-linked instead of merged.</p>
      <h2 id="original" className="mt-10 font-mono text-2xl font-bold text-ink">Original topics ({originals.length})</h2>
      <Table rows={originals} num={(t) => t.o} />
      <h2 id="additional" className="mt-10 font-mono text-2xl font-bold text-ink">Additional topics ({additional.length})</h2>
      <Table rows={additional} num={(t) => t.a} />
      <h2 id="systems" className="mt-10 font-mono text-2xl font-bold text-ink">System dissections ({catalog.systems.length})</h2>
      <Table rows={catalog.systems} num={(t) => Number(t.id.slice(1))} />
    </main>
  );
}
