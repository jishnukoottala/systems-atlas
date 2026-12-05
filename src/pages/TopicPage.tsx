import { useEffect, useMemo, useRef, useState } from 'react';
import type { Catalog, LayerId, Section, Topic } from '../content/types';
import { BlockView } from '../components/blocks/Blocks';
import { Link } from '../lib/router';
import { setStatus, statusOf, useStore, visit, type Status } from '../lib/progress';

const LAYER_COLOR: Record<LayerId, string> = { intuition: 'var(--l1)', mechanism: 'var(--l2)', judgment: 'var(--l3)' };

export function TopicPage({ topic, catalog }: { topic: Topic; catalog: Catalog }) {
  const active = useScrollSpy(topic.sections.map((s) => s.id));
  useEffect(() => { visit(topic.id); }, [topic.id]);

  const inDomain = catalog.topics.filter((t) => t.domain === topic.domain);
  const pos = inDomain.findIndex((t) => t.id === topic.id) + 1;
  const written = catalog.topics.filter((t) => t.written);
  const wi = written.findIndex((t) => t.id === topic.id);
  const prev = written[wi - 1];
  const next = written[wi + 1];

  return (
    <>
      <LessonHeader topic={topic} pos={pos} total={inDomain.length} />
      <LessonNav topic={topic} catalog={catalog} active={active} />
      <div className="mx-auto grid max-w-[90rem] gap-10 px-4 sm:px-6 xl:grid-cols-[15rem_minmax(0,46rem)_1fr]">
        <Rail topic={topic} catalog={catalog} active={active} />
        <main id="main" className="min-w-0 pb-10">
          {topic.sections.map((s, i) => (
            <SectionView key={s.id} s={s} index={i} first={i === 0 || topic.sections[i - 1].layer !== s.layer} catalog={catalog} />
          ))}
          <ProgressFooter id={topic.id} />
          <nav aria-label="Previous and next" className="mt-8 grid gap-3 sm:grid-cols-2">
            {prev ? <Link to={prev.route} className="chunky rounded-2xl bg-card p-4"><span className="font-mono text-xs text-muted">← Previous</span><span className="mt-1 block font-semibold text-ink">{prev.title}</span></Link> : <span />}
            {next && <Link to={next.route} className="chunky rounded-2xl bg-card p-4 text-right"><span className="font-mono text-xs text-muted">Next →</span><span className="mt-1 block font-semibold text-ink">{next.title}</span></Link>}
          </nav>
        </main>
      </div>
    </>
  );
}

function LessonHeader({ topic, pos, total }: { topic: Topic; pos: number; total: number }) {
  return (
    <header className="mx-auto max-w-[90rem] px-4 pb-6 pt-8 sm:px-6 sm:pt-12">
      <p className="font-mono text-sm text-ink-2">
        <Link to="/" className="hover:underline">{topic.domain}. {topic.domainName}</Link>
        <span className="mx-2 text-muted">/</span>Topic {pos} of {total}
      </p>
      <div className="mt-3 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <h1 className="font-mono text-[2.1rem] font-bold leading-[1.08] tracking-tight text-ink sm:text-5xl">{topic.title}</h1>
          <p className="mt-3 text-lg leading-relaxed text-ink-2 sm:text-xl">{topic.subtitle}</p>
        </div>
        <ul className="flex flex-wrap gap-2" aria-label="About this lesson">
          <Pill tone="bg-slow/15" icon="M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z">{`${topic.studyMinutes} min`}</Pill>
          <Pill tone="bg-ok/15" icon="M4 20v-3M9 20v-7M14 20v-10M19 20V5">{topic.level}</Pill>
          <Pill tone="bg-queue/15" icon="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01">{`${topic.sections.length} sections`}</Pill>
        </ul>
      </div>
      {(topic.prerequisites.length > 0 || topic.related.length > 0) && (
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {topic.prerequisites.length > 0 && <RefList label="Read first" refs={topic.prerequisites} />}
          {topic.related.length > 0 && <RefList label="Related" refs={topic.related} />}
        </div>
      )}
      <p className="mt-3 font-mono text-xs text-muted">{topic.id} · last reviewed {topic.lastReviewed}</p>
    </header>
  );
}

function Pill({ children, icon, tone }: { children: string; icon: string; tone: string }) {
  return (
    <li className={`chunky inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 font-mono text-sm font-semibold text-ink ${tone}`}>
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden><path d={icon} /></svg>
      {children}
    </li>
  );
}

function RefList({ label, refs }: { label: string; refs: Topic['related'] }) {
  return (
    <p className="flex flex-wrap items-center gap-1.5">
      <span className="font-mono text-xs uppercase tracking-wider text-muted">{label}</span>
      {refs.map((r) => r.written
        ? <Link key={r.id} to={r.route} className="rounded-full border border-line bg-card px-2.5 py-1 text-ink-2 hover:border-line-strong">{r.title}</Link>
        : <span key={r.id} className="rounded-full border border-dashed border-line px-2.5 py-1 text-muted">{r.title} · upcoming</span>)}
    </p>
  );
}

/** Sticky stepper: three layers, how far through each, and the current section. */
function LessonNav({ topic, catalog, active }: { topic: Topic; catalog: Catalog; active: number }) {
  const [open, setOpen] = useState(false);
  const cur = topic.sections[Math.max(0, active)];
  const pct = Math.round(((active + 1) / topic.sections.length) * 100);
  return (
    <div className="sticky top-14 z-30 border-y border-line bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[90rem] items-center gap-3 px-4 py-2 sm:px-6">
        <ol className="flex min-w-0 flex-1 items-center gap-1.5" aria-label="Lesson layers">
          {catalog.layers.map((l, li) => {
            const secs = topic.sections.map((s, i) => ({ s, i })).filter((x) => x.s.layer === l.id);
            if (!secs.length) return null;
            const done = secs.filter((x) => x.i <= active).length;
            const here = cur?.layer === l.id;
            return (
              <li key={l.id} className="min-w-0 flex-1" style={{ flexGrow: secs.length }}>
                <a href={`#${secs[0].s.id}`} className="group block min-h-11 py-1" aria-current={here ? 'step' : undefined}>
                  <span className={`flex items-center gap-1.5 font-mono text-[0.68rem] uppercase tracking-[0.08em] ${here ? 'font-bold text-ink' : 'text-muted'}`}>
                    <span className="grid size-4 shrink-0 place-items-center rounded-full text-[0.6rem] font-bold text-paper" style={{ background: LAYER_COLOR[l.id] }}>{li + 1}</span>
                    <span className="truncate">{l.label}</span>
                  </span>
                  <span className="mt-1.5 flex h-1.5 gap-0.5" aria-hidden>
                    {secs.map((x) => <span key={x.s.id} className="flex-1 rounded-full transition-colors" style={{ background: x.i <= active ? LAYER_COLOR[l.id] : 'var(--line)' }} />)}
                  </span>
                  <span className="sr-only">{done} of {secs.length} sections</span>
                </a>
              </li>
            );
          })}
        </ol>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="section-sheet" aria-label={`Sections: ${pct}% through, now reading ${cur?.title ?? ''}`} className="chunky flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-card px-3 font-mono text-xs font-semibold text-ink xl:hidden">
          <span className="tabular-nums">{pct}%</span>
          <span className="hidden max-w-[10rem] truncate sm:inline">{cur?.title}</span>
          <svg viewBox="0 0 24 24" className={`size-4 transition ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden><path d="M6 9l6 6 6-6" /></svg>
        </button>
      </div>
      {open && (
        <div id="section-sheet" className="max-h-[60dvh] overflow-y-auto border-t border-line bg-paper px-4 pb-4 sm:px-6 xl:hidden">
          <SectionList topic={topic} catalog={catalog} active={active} onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

function SectionList({ topic, catalog, active, onPick }: { topic: Topic; catalog: Catalog; active: number; onPick?: () => void }) {
  return (
    <div className="space-y-4 pt-3">
      {catalog.layers.map((l) => {
        const secs = topic.sections.map((s, i) => ({ s, i })).filter((x) => x.s.layer === l.id);
        if (!secs.length) return null;
        return (
          <div key={l.id}>
            <p className="mb-1 font-mono text-[0.68rem] font-bold uppercase tracking-[0.1em]" style={{ color: LAYER_COLOR[l.id] }}>{l.label}</p>
            <ol className="space-y-0.5">
              {secs.map(({ s, i }) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} onClick={onPick} aria-current={i === active ? 'location' : undefined}
                    className={`flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm transition ${i === active ? 'bg-card font-semibold text-ink shadow-[inset_3px_0_0_var(--ink)]' : i < active ? 'text-ink-2 hover:bg-sunk' : 'text-muted hover:bg-sunk'}`}>
                    <span className="w-5 font-mono text-[0.68rem] text-muted tabular-nums">{String(i + 1).padStart(2, '0')}</span>{s.title}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </div>
  );
}

function Rail({ topic, catalog, active }: { topic: Topic; catalog: Catalog; active: number }) {
  return (
    <aside className="hidden xl:block">
      <nav aria-label="On this page" className="sticky top-32 max-h-[calc(100dvh-9rem)] overflow-y-auto pb-6 pr-2">
        <SectionList topic={topic} catalog={catalog} active={active} />
      </nav>
    </aside>
  );
}

function SectionView({ s, index, first, catalog }: { s: Section; index: number; first: boolean; catalog: Catalog }) {
  const layer = catalog.layers.findIndex((l) => l.id === s.layer);
  const isStart = s.title === 'Start here';
  return (
    <section aria-labelledby={s.id} data-section={s.id} className="pt-6">
      {first && (
        <div className="mb-6 mt-10 flex items-center gap-4 first:mt-2">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl border-[1.5px] border-line-strong font-mono text-xl font-bold text-paper shadow-[0_2px_0_var(--line-strong)]" style={{ background: LAYER_COLOR[s.layer] }}>{layer + 1}</span>
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.12em]" style={{ color: LAYER_COLOR[s.layer] }}>Layer {layer + 1} of 3 · {catalog.layers[layer].label}</p>
            <p className="text-[0.98rem] text-ink-2">{catalog.layers[layer].question}</p>
          </div>
        </div>
      )}
      <h2 id={s.id} className={`scroll-mt-32 font-mono font-bold tracking-tight text-ink ${isStart ? 'text-3xl' : 'text-2xl sm:text-[1.75rem]'}`}>
        <span className="mr-2 text-base font-medium text-muted">{String(index + 1).padStart(2, '0')}</span>{s.title}
      </h2>
      <div className="mt-4 space-y-5">
        {s.blocks.map((b, i) => <BlockView key={i} b={b} />)}
      </div>
    </section>
  );
}

function ProgressFooter({ id }: { id: string }) {
  const store = useStore();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const st: Status = mounted ? statusOf(store, id) : 'not-started';
  const btn = (s: Status, label: string) => (
    <button type="button" onClick={() => setStatus(id, s)} aria-pressed={st === s} className="chunky min-h-11 rounded-xl bg-card px-4 font-mono text-sm font-semibold text-ink aria-pressed:bg-ink aria-pressed:text-paper">{label}</button>
  );
  return (
    <section aria-labelledby="progress" className="mt-14 rounded-3xl border border-line bg-card p-5">
      <h2 id="progress" className="font-mono text-xl font-bold text-ink">Your progress</h2>
      <p className="mt-1 text-sm text-muted" role="status" aria-live="polite">Status: {st.replace('-', ' ')}. Stored only in this browser.</p>
      <div className="mt-3 flex flex-wrap gap-2">{btn('in-progress', 'In progress')}{btn('complete', 'Complete')}{btn('not-started', 'Reset')}</div>
    </section>
  );
}

/** Index of the section whose heading most recently passed the top of the viewport. */
function useScrollSpy(ids: string[]) {
  const [active, setActive] = useState(0);
  const key = ids.join('|');
  const raf = useRef(0);
  useEffect(() => {
    const els = ids.map((id) => document.querySelector(`[data-section="${id}"]`)).filter(Boolean) as HTMLElement[];
    const onScroll = () => {
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(() => {
        const line = 160;
        let idx = 0;
        els.forEach((el, i) => { if (el.getBoundingClientRect().top <= line) idx = i; });
        if (innerHeight + scrollY >= document.body.scrollHeight - 4) idx = els.length - 1;
        setActive(idx);
      });
    };
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => active, [active]);
}
