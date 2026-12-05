// Fallback for diagrams the interactive renderer cannot parse (src/diagrams/parse.ts). The pinned
// Mermaid build loads only when such a diagram scrolls near the viewport. Before that, and without
// JavaScript, the reader sees the text alternative and the source.
import { useEffect, useRef, useState } from 'react';
import { BASE } from '../../lib/router';

declare global { interface Window { mermaid?: { initialize: (c: object) => void; render: (id: string, src: string) => Promise<{ svg: string }> } } }

let loading: Promise<void> | null = null;
function loadMermaid() {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${BASE}/vendor/mermaid.min.js`;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Mermaid failed to load'));
    document.head.appendChild(s);
  });
  return loading;
}

const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
let seq = 0;

export function MermaidDiagram({ name, title, desc, source }: { name: string; title: string; desc: string; source: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');
  const [theme, setTheme] = useState('');

  useEffect(() => {
    const obs = new MutationObserver(() => setTheme(document.documentElement.dataset.theme ?? ''));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    setTheme(document.documentElement.dataset.theme ?? '');
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !theme) return;
    let cancelled = false;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      try {
        await loadMermaid();
        const m = window.mermaid!;
        m.initialize({
          startOnLoad: false, securityLevel: 'strict', theme: 'base', fontFamily: 'Inter Variable, system-ui, sans-serif',
          themeVariables: {
            darkMode: theme === 'dark', background: css('--card'), primaryColor: css('--accent-soft'), primaryTextColor: css('--ink'),
            primaryBorderColor: css('--line-strong'), lineColor: css('--muted'), secondaryColor: css('--sunk'), tertiaryColor: css('--card'),
            textColor: css('--ink'), mainBkg: css('--accent-soft'), nodeBorder: css('--line-strong'), clusterBkg: css('--sunk'), edgeLabelBackground: css('--card'),
            actorBkg: css('--accent-soft'), actorBorder: css('--line-strong'), actorTextColor: css('--ink'), signalColor: css('--ink'), signalTextColor: css('--ink'),
            noteBkgColor: css('--sunk'), noteTextColor: css('--ink'), labelBoxBkgColor: css('--card'), labelTextColor: css('--ink'),
          },
        });
        const { svg } = await m.render(`mmd-${name}-${seq++}`, source);
        if (!cancelled) { setSvg(svg); setError(''); }
      } catch (err) {
        if (!cancelled) setError(String((err as Error).message ?? err));
      }
    }, { rootMargin: '400px' });
    io.observe(el);
    return () => { cancelled = true; io.disconnect(); };
  }, [theme, name, source]);

  return (
    <figure id={`diagram-${name}`} className="my-6 scroll-mt-32 overflow-hidden rounded-2xl border border-line bg-card">
      <figcaption className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <span className="font-semibold text-ink">{title}</span>
        <span className="font-mono text-[0.65rem] uppercase tracking-wider text-muted">diagram</span>
      </figcaption>
      <div ref={ref} className="overflow-x-auto p-3" role="img" aria-label={desc}>
        {svg
          ? <div className="mx-auto w-fit min-w-[min(100%,36rem)] [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
          : <pre className="max-h-64 overflow-auto font-mono text-xs text-muted">{error ? `Diagram could not render: ${error}\n\n` : ''}{source}</pre>}
      </div>
      <p className="border-t border-line px-4 py-3 text-sm leading-relaxed text-ink-2"><strong className="text-ink">Text alternative.</strong> {desc}</p>
    </figure>
  );
}
