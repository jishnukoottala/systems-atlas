// Renders the blocks export-content.mjs produces. Prose arrives as HTML from the shared
// Markdown renderer (our own trusted content); interactive blocks are React components.
import { useId, useState } from 'react';
import type { Block } from '../../content/types';
import { registry } from '../../viz/registry';
import { DiagramView } from '../../diagrams/DiagramView';

const html = (h: string) => ({ __html: h });

export function BlockView({ b }: { b: Block }) {
  switch (b.t) {
    case 'html':
      return <div className="prose-atlas" dangerouslySetInnerHTML={html(b.html)} />;
    case 'heading':
      return b.level === 2 ? null : b.level === 3
        ? <h3 id={b.id} className="mt-10 scroll-mt-32 text-xl font-semibold tracking-tight text-ink sm:text-[1.35rem]" dangerouslySetInnerHTML={html(b.html)} />
        : <h4 id={b.id} className="mt-6 scroll-mt-32 text-lg font-semibold text-ink" dangerouslySetInnerHTML={html(b.html)} />;
    case 'hook':
      return (
        <div className="relative mt-4 rounded-3xl border-[1.5px] border-line-strong bg-card p-5 shadow-[0_3px_0_var(--line-strong)] sm:p-7">
          <span aria-hidden className="absolute -top-3 left-5 rounded-full border-[1.5px] border-line-strong bg-ok/30 px-3 py-0.5 font-mono text-[0.7rem] font-bold uppercase tracking-[0.12em] text-ink">In plain words</span>
          <div className="prose-atlas text-[1.15rem] leading-relaxed text-ink" dangerouslySetInnerHTML={html(b.html)} />
        </div>
      );
    case 'terms':
      return <Terms items={b.items} />;
    case 'viz': {
      const V = registry[b.name];
      return V ? <V title={b.title} desc={b.desc} params={b.params} steps={b.steps} /> : null;
    }
    case 'diagram':
      return <DiagramView name={b.name} title={b.title} desc={b.desc} source={b.source} graph={b.graph} />;
    case 'q':
      return <Question level={b.level} question={b.question} body={b.html} />;
    case 'failure':
      return <Failure b={b} />;
    case 'challenge':
      return <Challenge b={b} />;
    case 'quiz':
      return <Quiz b={b} />;
    case 'examples':
      return (
        <div className="space-y-3">
          {b.items.map((e) => (
            <details key={e.lang} className="rounded-2xl border border-line bg-card">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 py-2 font-mono text-sm font-semibold text-ink">{e.label} source <code className="text-xs font-normal text-muted">{e.file}</code></summary>
              <div className="border-t border-line p-3">
                <p className="mb-2 text-sm"><a className="text-accent underline" href={e.readme}>Setup and run instructions</a></p>
                <CodeBlock code={e.code} />
              </div>
            </details>
          ))}
        </div>
      );
  }
}

function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState('');
  return (
    <div className="relative">
      <button type="button" className="absolute right-2 top-2 min-h-9 rounded-lg border border-line bg-card px-2.5 font-mono text-xs text-ink" aria-live="polite"
        onClick={() => navigator.clipboard.writeText(code).then(() => setCopied('Copied'), () => setCopied('Copy failed')).finally(() => setTimeout(() => setCopied(''), 1500))}>
        {copied || 'Copy'}
      </button>
      <pre className="max-h-[32rem] overflow-auto rounded-xl bg-sunk p-4 font-mono text-[0.8rem] leading-relaxed text-ink-2"><code>{code}</code></pre>
    </div>
  );
}

function Terms({ items }: { items: { term: string; meaning: string; picture: string }[] }) {
  return (
    <dl className="mt-4 grid gap-3 sm:grid-cols-2">
      {items.map((t, i) => (
        <div key={t.term} className="group relative rounded-2xl border border-line bg-card p-4 transition hover:border-line-strong">
          <span aria-hidden className="absolute right-3 top-3 font-mono text-[0.7rem] text-muted">{String(i + 1).padStart(2, '0')}</span>
          <dt className="font-mono text-[0.95rem] font-bold text-ink">{t.term}</dt>
          <dd className="mt-1 text-[0.98rem] leading-relaxed text-ink-2" dangerouslySetInnerHTML={html(t.meaning)} />
          {t.picture && (
            <dd className="mt-2 flex gap-2 border-t border-dashed border-line pt-2 text-sm text-muted">
              <span aria-hidden>↳</span><span><span className="sr-only">Picture it: </span><span dangerouslySetInnerHTML={html(t.picture)} /></span>
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

const LEVEL_STYLE: Record<string, string> = {
  foundational: 'bg-l1/15 text-l1', senior: 'bg-l2/15 text-l2', staff: 'bg-slow/15 text-slow', principal: 'bg-l3/15 text-l3',
};

function Question({ level, question, body }: { level: string; question: string; body: string }) {
  return (
    <details className="group rounded-2xl border border-line bg-card open:border-line-strong">
      <summary className="flex min-h-12 cursor-pointer list-none items-start gap-3 px-4 py-3">
        <span className={`mt-0.5 shrink-0 rounded-md px-2 py-0.5 font-mono text-[0.68rem] font-bold uppercase tracking-wider ${LEVEL_STYLE[level] ?? 'bg-sunk text-ink'}`}>{level}</span>
        <span className="flex-1 font-medium leading-snug text-ink" dangerouslySetInnerHTML={html(question)} />
        <span aria-hidden className="mt-0.5 font-mono text-muted transition group-open:rotate-45">+</span>
      </summary>
      <div className="prose-atlas border-t border-line px-4 pb-4 pt-3 text-[0.98rem]" dangerouslySetInnerHTML={html(body)} />
    </details>
  );
}

function Failure({ b }: { b: Extract<Block, { t: 'failure' }> }) {
  const [open, setOpen] = useState(false);
  const first = b.fields.slice(0, 2);
  const rest = b.fields.slice(2);
  return (
    <article id={b.id} className="scroll-mt-32 overflow-hidden rounded-2xl border-[1.5px] border-line-strong bg-card shadow-[0_2px_0_var(--line-strong)]">
      <header className="flex items-center gap-2 border-b border-line bg-bad/10 px-4 py-2.5">
        <svg viewBox="0 0 24 24" className="size-4 text-bad" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden><path d="M12 3l10 18H2zM12 10v5M12 18h.01" /></svg>
        <h3 className="font-semibold text-ink" dangerouslySetInnerHTML={html(b.name)} />
      </header>
      <dl className="grid gap-x-4 gap-y-2 p-4 text-[0.95rem] sm:grid-cols-[8.5rem_1fr]">
        {(open ? b.fields : first).map((f) => (
          <div key={f.label} className="contents">
            <dt className="font-mono text-xs font-bold uppercase tracking-wider text-muted sm:pt-1">{f.label}</dt>
            <dd className="leading-relaxed text-ink-2" dangerouslySetInnerHTML={html(f.html)} />
          </div>
        ))}
      </dl>
      {rest.length > 0 && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="min-h-11 w-full border-t border-line px-4 text-left font-mono text-xs font-semibold text-accent">
          {open ? 'Show less' : `Show ${rest.map((f) => f.label.toLowerCase()).join(', ')}`}
        </button>
      )}
    </article>
  );
}

function Challenge({ b }: { b: Extract<Block, { t: 'challenge' }> }) {
  const parts: [string, string][] = [['Hint', b.hint], ['Solution', b.solution], ['Common mistakes', b.mistakes]];
  return (
    <article className="rounded-2xl border border-line bg-card p-4 sm:p-5">
      <h3 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-ink">
        <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-[0.68rem] font-bold uppercase tracking-wider text-accent">{b.kind}</span>
        <span dangerouslySetInnerHTML={html(b.title)} />
      </h3>
      <div className="prose-atlas mt-2" dangerouslySetInnerHTML={html(b.prompt)} />
      <div className="mt-3 space-y-2">
        {parts.filter(([, v]) => v).map(([label, v]) => (
          <details key={label} className="rounded-xl border border-line bg-paper px-3 py-2">
            <summary className="min-h-9 cursor-pointer pt-1.5 font-mono text-sm font-semibold text-ink">{label}</summary>
            <div className="prose-atlas mt-2 text-[0.97rem]" dangerouslySetInnerHTML={html(v)} />
          </details>
        ))}
      </div>
    </article>
  );
}

function Quiz({ b }: { b: Extract<Block, { t: 'quiz' }> }) {
  const [picked, setPicked] = useState<number | null>(null);
  const name = useId();
  const right = picked === b.correct;
  return (
    <fieldset className="rounded-2xl border border-line bg-card p-4 sm:p-5">
      <legend className="sr-only">Quiz question</legend>
      <p className="font-medium leading-snug text-ink" dangerouslySetInnerHTML={html(b.question)} />
      <div className="mt-3 grid gap-2">
        {b.options.map((o, k) => {
          const state = picked === null ? '' : k === b.correct ? 'border-ok bg-ok/10' : k === picked ? 'border-bad bg-bad/10' : 'opacity-60';
          return (
            <label key={k} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-2.5 transition hover:border-line-strong ${state}`}>
              <input type="radio" name={name} value={k} checked={picked === k} onChange={() => setPicked(k)} className="mt-1 accent-[var(--accent)]" />
              <span className="text-[0.97rem] text-ink-2" dangerouslySetInnerHTML={html(o)} />
              {picked !== null && k === b.correct && <span className="ml-auto font-mono text-xs font-bold text-ok">correct</span>}
            </label>
          );
        })}
      </div>
      <p role="status" aria-live="polite" className="mt-3 text-sm font-semibold text-ink">{picked === null ? '' : right ? 'Correct.' : 'Not quite. The explanation is below.'}</p>
      {picked !== null && <p className="prose-atlas mt-1 text-[0.97rem]" dangerouslySetInnerHTML={html(b.explain)} />}
      <noscript><p className="prose-atlas mt-2 text-sm"><strong>Answer:</strong> <span dangerouslySetInnerHTML={html(b.options[b.correct])} />. <span dangerouslySetInnerHTML={html(b.explain)} /></p></noscript>
    </fieldset>
  );
}
