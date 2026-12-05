// Interactive diagrams. Every Mermaid diagram in content.md is parsed at build time and drawn
// here as SVG that the reader can walk through step by step: the path so far stays lit, the
// rest dims, a token travels the current edge, and feedback loops are flagged. Hovering or
// focusing a node highlights its neighbors. Sequence diagrams become a timeline.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { curve, layoutFlow, layoutSequence, type FlowLayout } from './layout';
import { walkOrder, type FlowGraph, type Graph, type SeqGraph } from './parse';
import { useReducedMotion } from '../lib/motion';
import { MermaidDiagram } from '../components/blocks/Diagram';

interface Props { name: string; title: string; desc: string; source: string; graph: Graph | null }

export function DiagramView(p: Props) {
  if (!p.graph) return <MermaidDiagram name={p.name} title={p.title} desc={p.desc} source={p.source} />;
  return p.graph.kind === 'sequence' ? <SequenceView {...p} graph={p.graph} /> : <FlowView {...p} graph={p.graph} />;
}

// ---------- shared pieces ----------

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(720);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Walkthrough state: -1 is the overview; 0..n-1 are steps. Autoplay advances on a timer. */
function useWalk(n: number) {
  const [step, setStep] = useState(-1);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (step >= n - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setStep((s) => s + 1), step < 0 ? 200 : 2000);
    return () => clearTimeout(t);
  }, [playing, step, n]);
  return {
    step, playing,
    play: () => { if (step >= n - 1) setStep(-1); setPlaying(true); },
    pause: () => setPlaying(false),
    next: () => { setPlaying(false); setStep((s) => Math.min(n - 1, s + 1)); },
    back: () => { setPlaying(false); setStep((s) => Math.max(-1, s - 1)); },
    reset: () => { setPlaying(false); setStep(-1); },
  };
}

/** Moves a token along an SVG path from start to end each time `key` changes. */
function useToken(pathRef: React.RefObject<SVGPathElement | null>, key: string, reduced: boolean) {
  const [pt, setPt] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const path = pathRef.current;
    if (!path || !key) { setPt(null); return; }
    const len = path.getTotalLength();
    if (reduced) { const e = path.getPointAtLength(len); setPt({ x: e.x, y: e.y }); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const f = Math.min(1, (t - t0) / 900);
      const eased = 1 - (1 - f) ** 3;
      const q = path.getPointAtLength(len * eased);
      setPt({ x: q.x, y: q.y });
      if (f < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key, reduced, pathRef]);
  return pt;
}

/** Tells phone readers when a diagram is wider than its frame. */
function ScrollHint({ target }: { target: React.RefObject<HTMLDivElement | null> }) {
  const [over, setOver] = useState(false);
  useEffect(() => {
    const el = target.current;
    if (!el) return;
    const check = () => setOver(el.scrollWidth > el.clientWidth + 2 && el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    el.addEventListener('scroll', check, { passive: true });
    return () => { ro.disconnect(); el.removeEventListener('scroll', check); };
  }, [target]);
  return over ? <p className="pointer-events-none absolute bottom-2 right-2 rounded-full border border-line bg-card/95 px-2.5 py-1 font-mono text-[0.68rem] text-ink-2 shadow-sm">scroll sideways →</p> : null;
}

const KIND_LABEL = { flow: 'flow', state: 'state machine', sequence: 'sequence' } as const;

function Shell({ id, title, desc, source, kind, walk, total, caption, children, hint }: {
  id: string; title: string; desc: string; source: string; kind: keyof typeof KIND_LABEL;
  walk: ReturnType<typeof useWalk>; total: number; caption: React.ReactNode; children: React.ReactNode; hint: string;
}) {
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); walk.next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); walk.back(); }
    else if (e.key === 'Escape') walk.reset();
  };
  const btn = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 font-mono text-xs font-semibold text-ink hover:border-line-strong disabled:opacity-40';
  return (
    <figure id={id} className="my-7 scroll-mt-32 overflow-hidden rounded-2xl border-[1.5px] border-line-strong bg-card shadow-[0_2px_0_var(--line-strong)]" onKeyDown={onKey}>
      <figcaption className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3">
        <span className="min-w-0">
          <span className="block font-mono text-[0.65rem] font-bold uppercase tracking-[0.12em] text-accent">Interactive {KIND_LABEL[kind]}</span>
          <span className="block font-semibold leading-snug text-ink">{title}</span>
        </span>
        <span className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Walk through the diagram">
          {walk.playing
            ? <button type="button" className={btn} onClick={walk.pause}>❚❚ Pause</button>
            : <button type="button" className={`${btn} border-line-strong bg-ink text-paper hover:bg-ink`} onClick={walk.play}>▶ {walk.step < 0 ? 'Walk through' : walk.step >= total - 1 ? 'Replay' : 'Resume'}</button>}
          <button type="button" className={btn} onClick={walk.back} disabled={walk.step < 0} aria-label="Previous step">←</button>
          <button type="button" className={btn} onClick={walk.next} disabled={walk.step >= total - 1} aria-label="Next step">→</button>
          {walk.step >= 0 && <button type="button" className={btn} onClick={walk.reset}>Overview</button>}
        </span>
      </figcaption>
      {children}
      <div className="flex min-h-[3.25rem] items-start gap-3 border-t border-line bg-paper px-4 py-2.5" aria-live="polite">
        <span className="mt-0.5 shrink-0 rounded-md bg-sunk px-2 py-0.5 font-mono text-[0.68rem] font-bold tabular-nums text-ink">{walk.step < 0 ? `${total} steps` : `${walk.step + 1} / ${total}`}</span>
        <p className="text-[0.95rem] leading-snug text-ink-2">{walk.step < 0 ? hint : caption}</p>
      </div>
      <div className="border-t border-line px-4 py-3 text-sm leading-relaxed text-ink-2">
        <strong className="text-ink">Text alternative.</strong> {desc}
        <details className="mt-2">
          <summary className="cursor-pointer font-mono text-xs text-muted">Diagram source (Mermaid)</summary>
          <pre className="mt-2 max-h-60 overflow-auto rounded-lg bg-sunk p-3 font-mono text-xs text-ink-2">{source}</pre>
        </details>
      </div>
    </figure>
  );
}

function Markers({ uid }: { uid: string }) {
  const m = (name: string, color: string) => (
    <marker id={`${uid}-${name}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill={color} />
    </marker>
  );
  return <defs>{m('muted', 'var(--muted)')}{m('accent', 'var(--accent)')}{m('bad', 'var(--bad)')}{m('ink', 'var(--ink)')}</defs>;
}

function Lines({ lines, x, y, size, lh, weight = 500, fill = 'var(--ink)' }: { lines: string[]; x: number; y: number; size: number; lh: number; weight?: number; fill?: string }) {
  const top = y - ((lines.length - 1) * lh) / 2;
  return (
    <text x={x} textAnchor="middle" fontSize={size} fontWeight={weight} fill={fill} className="font-sans" style={{ pointerEvents: 'none' }}>
      {lines.map((l, i) => <tspan key={i} x={x} y={top + i * lh} dominantBaseline="central">{l}</tspan>)}
    </text>
  );
}

const quote = (s: string) => `“${s}”`;

// ---------- flowcharts and state machines ----------

function FlowView({ name, title, desc, source, graph }: Props & { graph: FlowGraph }) {
  const uid = useId().replace(/:/g, '');
  const [wrapRef, cw] = useWidth<HTMLDivElement>();
  // Keep the authored direction when it fits at a readable scale; otherwise stack vertically.
  const wide = useMemo(() => layoutFlow(graph, false), [graph]);
  const narrow = cw < 560 || (graph.dir === 'LR' && wide.width * 0.85 > cw);
  const tall = useMemo(() => (narrow ? layoutFlow(graph, true) : null), [graph, narrow]);
  const L: FlowLayout = tall ?? wide;
  const steps = useMemo(() => walkOrder(graph), [graph]);
  const loops = useMemo(() => new Set(steps.filter((s) => s.loop).map((s) => s.edge.id)), [steps]);
  const walk = useWalk(steps.length);
  const reduced = useReducedMotion();
  const [hover, setHover] = useState<string | null>(null);
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);

  const cur = walk.step >= 0 ? steps[walk.step] : null;
  const visitedEdges = new Set(steps.slice(0, walk.step + 1).map((s) => s.edge.id));
  const visitedNodes = new Set<string>();
  steps.slice(0, walk.step + 1).forEach((s) => { visitedNodes.add(s.edge.from); visitedNodes.add(s.edge.to); });
  const neighbors = useMemo(() => {
    if (!hover) return null;
    const ns = new Set([hover]);
    const es = new Set<string>();
    for (const e of graph.edges) if (e.from === hover || e.to === hover) { ns.add(e.from); ns.add(e.to); es.add(e.id); }
    return { ns, es };
  }, [hover, graph]);

  const nodeLit = (id: string) => (neighbors ? neighbors.ns.has(id) : walk.step < 0 || visitedNodes.has(id));
  const edgeLit = (id: string) => (neighbors ? neighbors.es.has(id) : walk.step < 0 || visitedEdges.has(id));

  const curPath = useRef<SVGPathElement>(null);
  const token = useToken(curPath, cur ? `${cur.edge.id}-${walk.step}-${narrow}` : '', reduced);

  const scale = Math.min(1, cw / L.width);
  const minScale = 0.7;
  const svgW = scale < minScale ? L.width * minScale : Math.min(L.width, cw);

  const label = (id: string) => byId.get(id)?.label ?? id;
  let caption: React.ReactNode = null;
  if (cur) {
    const e = cur.edge;
    const from = byId.get(e.from)!, to = byId.get(e.to)!;
    const why = e.label ? <>: <em>{e.label}</em></> : null;
    if (graph.kind === 'state') {
      caption = from.shape === 'start'
        ? <>It begins in <b>{quote(to.label)}</b>{why}.</>
        : to.shape === 'end'
          ? <>From <b>{quote(from.label)}</b>, it finishes{why}.</>
          : <>From <b>{quote(from.label)}</b>, it moves to <b>{quote(to.label)}</b>{why}.</>;
    } else caption = <><b>{quote(from.label)}</b> → <b>{quote(to.label)}</b>{why}.</>;
    if (cur.loop) caption = <><span className="mr-1 rounded bg-bad/15 px-1.5 font-mono text-xs font-bold text-bad">LOOP</span>{caption} This closes a cycle, so the path can repeat.</>;
  }
  const hint = `Press Walk through, or use the arrow keys, to follow the ${graph.kind === 'state' ? 'states' : 'flow'} one step at a time. Hover or focus a ${graph.kind === 'state' ? 'state' : 'box'} to see what connects to it.${loops.size ? ` Red dashed edges close a feedback loop.` : ''}`;

  return (
    <Shell id={`diagram-${name}`} title={title} desc={desc} source={source} kind={graph.kind} walk={walk} total={steps.length} caption={caption} hint={hint}>
      <div className="relative">
      <div ref={wrapRef} className="bg-grid overflow-x-auto bg-paper/60">
        <svg viewBox={`0 0 ${L.width} ${L.height}`} width={svgW} className="mx-auto block h-auto max-w-none" role="img" aria-label={`${title}. ${desc}`}>
          <Markers uid={uid} />
          {Object.entries(L.groups).map(([gid, gr]) => (
            <g key={gid}>
              <rect x={gr.x - gr.w / 2} y={gr.y - gr.h / 2} width={gr.w} height={gr.h} rx={16} fill="var(--sunk)" fillOpacity={0.55} stroke="var(--muted)" strokeDasharray="5 4" strokeWidth={1.2} />
              <text x={gr.x - gr.w / 2 + 12} y={gr.y - gr.h / 2 + 14} fontSize={9.5} fontWeight={700} letterSpacing="0.08em" fill="var(--muted)" className="font-mono uppercase">{gr.label}</text>
            </g>
          ))}
          {graph.edges.map((e) => {
            const p = L.edges[e.id];
            const isCur = cur?.edge.id === e.id;
            const loop = loops.has(e.id);
            const lit = edgeLit(e.id);
            const color = isCur ? 'var(--accent)' : loop ? 'var(--bad)' : 'var(--muted)';
            return (
              <g key={e.id} opacity={lit ? 1 : 0.18} style={{ transition: 'opacity .35s' }}>
                <path ref={isCur ? curPath : undefined} d={curve(p.points)} fill="none" stroke={color} strokeWidth={isCur ? 2.6 : 1.6}
                  strokeDasharray={isCur ? '7 5' : e.dashed || loop ? '5 4' : undefined} markerEnd={`url(#${uid}-${isCur ? 'accent' : loop ? 'bad' : 'muted'})`}
                  className={isCur ? 'diagram-flow' : undefined} />
                {p.label && (
                  <g>
                    <rect x={p.label.x - p.label.w / 2} y={p.label.y - p.label.h / 2} width={p.label.w} height={p.label.h} rx={7} fill="var(--card)" stroke={isCur ? 'var(--accent)' : 'var(--line)'} />
                    <Lines lines={p.label.lines} x={p.label.x} y={p.label.y} size={11} lh={14} fill={isCur ? 'var(--ink)' : 'var(--ink-2)'} />
                  </g>
                )}
              </g>
            );
          })}
          {graph.nodes.map((n) => {
            const b = L.nodes[n.id];
            const isCur = cur && (cur.edge.to === n.id);
            const lit = nodeLit(n.id);
            const common = {
              tabIndex: 0, role: 'button' as const, 'aria-label': `${n.label}. ${graph.edges.filter((e) => e.from === n.id).length} outgoing, ${graph.edges.filter((e) => e.to === n.id).length} incoming.`,
              onMouseEnter: () => setHover(n.id), onMouseLeave: () => setHover(null), onFocus: () => setHover(n.id), onBlur: () => setHover(null),
              opacity: lit ? 1 : 0.25, style: { transition: 'opacity .35s', outline: 'none', cursor: 'default' },
            };
            if (n.shape === 'start') return <g key={n.id} {...common}><circle cx={b.x} cy={b.y} r={9} fill="var(--ink)" /></g>;
            if (n.shape === 'end') return <g key={n.id} {...common}><circle cx={b.x} cy={b.y} r={10} fill="none" stroke="var(--ink)" strokeWidth={2} /><circle cx={b.x} cy={b.y} r={5.5} fill="var(--ink)" /></g>;
            const x = b.x - b.w / 2, y = b.y - b.h / 2;
            const fill = isCur ? 'var(--accent-soft)' : n.shape === 'round' ? 'var(--accent-soft)' : 'var(--card)';
            const stroke = isCur ? 'var(--accent)' : hover === n.id ? 'var(--accent)' : 'var(--line-strong)';
            return (
              <g key={n.id} {...common}>
                {n.shape === 'decision' ? (
                  <>
                    <polygon points={`${b.x},${y + 2} ${x + b.w},${b.y + 2} ${b.x},${y + b.h + 2} ${x},${b.y + 2}`} fill="var(--line-strong)" />
                    <polygon points={`${b.x},${y} ${x + b.w},${b.y} ${b.x},${y + b.h} ${x},${b.y}`} fill={fill} stroke={stroke} strokeWidth={isCur ? 2.4 : 1.5} />
                  </>
                ) : (
                  <>
                    <rect x={x} y={y + 2} width={b.w} height={b.h} rx={n.shape === 'round' ? b.h / 2 : 11} fill="var(--line-strong)" />
                    <rect x={x} y={y} width={b.w} height={b.h} rx={n.shape === 'round' ? b.h / 2 : 11} fill={fill} stroke={stroke} strokeWidth={isCur ? 2.4 : 1.5} />
                  </>
                )}
                <Lines lines={b.lines} x={b.x} y={b.y} size={13} lh={17} weight={isCur ? 650 : 520} />
              </g>
            );
          })}
          {token && cur && <circle cx={token.x} cy={token.y} r={6.5} fill="var(--accent)" stroke="var(--card)" strokeWidth={2.5} />}
        </svg>
      </div>
      <ScrollHint target={wrapRef} />
      </div>
      <span className="sr-only">{steps.map((s, i) => `${i + 1}. ${label(s.edge.from)} to ${label(s.edge.to)}${s.edge.label ? `: ${s.edge.label}` : ''}${s.loop ? ' (loop)' : ''}.`).join(' ')}</span>
    </Shell>
  );
}

// ---------- sequence diagrams ----------

function SequenceView({ name, title, desc, source, graph }: Props & { graph: SeqGraph }) {
  const uid = useId().replace(/:/g, '');
  const [wrapRef, cw] = useWidth<HTMLDivElement>();
  const L = useMemo(() => layoutSequence(graph, Math.max(320, cw)), [graph, cw]);
  const walk = useWalk(graph.items.length);
  const reduced = useReducedMotion();
  const curPath = useRef<SVGPathElement>(null);
  const cur = walk.step >= 0 ? graph.items[walk.step] : null;
  const token = useToken(curPath, cur?.type === 'msg' ? `${walk.step}-${cw}` : '', reduced);
  const nameOf = (id: string) => graph.participants.find((p) => p.id === id)?.label ?? id;
  const msgs = graph.items.filter((i) => i.type === 'msg').length;

  let caption: React.ReactNode = null;
  if (cur?.type === 'msg') {
    const verb = cur.style === 'reply' ? 'replies to' : cur.style === 'lost' ? 'sends, and never hears back from,' : cur.style === 'async' ? 'sends without waiting to' : 'sends to';
    caption = cur.from === cur.to
      ? <><b>{nameOf(cur.from)}</b> works on its own: <em>{cur.label}</em>.</>
      : <><b>{nameOf(cur.from)}</b> {verb} <b>{nameOf(cur.to)}</b>: <em>{cur.label}</em>.</>;
  } else if (cur?.type === 'note') caption = <><span className="mr-1 rounded bg-slow/15 px-1.5 font-mono text-xs font-bold text-ink">NOTE</span>{cur.text}</>;

  return (
    <Shell id={`diagram-${name}`} title={title} desc={desc} source={source} kind="sequence" walk={walk} total={graph.items.length} caption={caption}
      hint={`Time runs downward. Press Walk through, or use the arrow keys, to play the ${msgs} messages in order; each one appears as it happens.`}>
      <div className="relative">
      <div ref={wrapRef} className="overflow-x-auto bg-paper/60">
        <svg viewBox={`0 0 ${L.width} ${L.height}`} width={L.width} className="mx-auto block h-auto max-w-none" role="img" aria-label={`${title}. ${desc}`}>
          <Markers uid={uid} />
          {graph.participants.map((p) => {
            const c = L.cols[p.id];
            const w = Math.min(190, Math.max(...c.lines.map((l) => l.length)) * 7.1 + 28);
            return (
              <g key={p.id}>
                <line x1={c.x} x2={c.x} y1={L.headerH + 8} y2={L.height - 8} stroke="var(--line-strong)" strokeOpacity={0.35} strokeDasharray="4 5" strokeWidth={1.4} />
                <rect x={c.x - w / 2} y={10} width={w} height={L.headerH - 6} rx={11} fill="var(--line-strong)" />
                <rect x={c.x - w / 2} y={8} width={w} height={L.headerH - 6} rx={11} fill="var(--accent-soft)" stroke="var(--line-strong)" strokeWidth={1.5} />
                <Lines lines={c.lines} x={c.x} y={8 + (L.headerH - 6) / 2} size={13} lh={17} weight={650} />
              </g>
            );
          })}
          <text x={10} y={L.headerH + 20} fontSize={9.5} fill="var(--muted)" className="font-mono">time ↓</text>
          {graph.items.map((it, i) => {
            const r = L.rows[i];
            const lit = walk.step < 0 || i <= walk.step;
            const isCur = i === walk.step;
            const op = lit ? 1 : 0.13;
            if (it.type === 'note') {
              const xs = it.over.map((id) => L.cols[id].x);
              const x0 = Math.min(...xs) - 70, x1 = Math.max(...xs) + 70;
              const left = Math.max(6, x0), right = Math.min(L.width - 6, x1);
              return (
                <g key={i} opacity={op} style={{ transition: 'opacity .35s' }}>
                  <rect x={left} y={r.y} width={right - left} height={r.h} rx={8} fill="var(--slow)" fillOpacity={0.14} stroke={isCur ? 'var(--slow)' : 'var(--line)'} strokeWidth={isCur ? 2 : 1} />
                  <Lines lines={r.lines} x={(left + right) / 2} y={r.y + r.h / 2} size={11.5} lh={14} weight={560} />
                </g>
              );
            }
            const x1 = L.cols[it.from].x, x2 = L.cols[it.to].x;
            const yArrow = r.y + r.h - 6;
            const self = it.from === it.to;
            const d = self ? `M${x1},${r.y + 14} h46 v${r.h - 20} h-44` : `M${x1},${yArrow} L${x2 + (x2 > x1 ? -3 : 3)},${yArrow}`;
            const color = isCur ? 'var(--accent)' : it.style === 'lost' ? 'var(--bad)' : 'var(--ink)';
            return (
              <g key={i} opacity={op} style={{ transition: 'opacity .35s' }}>
                <path ref={isCur ? curPath : undefined} d={d} fill="none" stroke={color} strokeWidth={isCur ? 2.4 : 1.5}
                  strokeDasharray={it.style === 'reply' ? '6 4' : undefined} markerEnd={it.style === 'lost' ? undefined : `url(#${uid}-${isCur ? 'accent' : 'ink'})`} />
                {it.style === 'lost' && <path d={`M${x2 - 5},${yArrow - 5}l10,10m0,-10l-10,10`} stroke="var(--bad)" strokeWidth={2.2} />}
                <Lines lines={r.lines} x={self ? x1 + 60 + Math.max(...r.lines.map((l) => l.length)) * 3.1 : (x1 + x2) / 2} y={self ? r.y + r.h / 2 : yArrow - 8 - ((r.lines.length - 1) * 14) / 2 - 2} size={11.5} lh={14} weight={isCur ? 650 : 500} fill={isCur ? 'var(--ink)' : 'var(--ink-2)'} />
                <circle cx={14} cy={self ? r.y + r.h / 2 : yArrow} r={isCur ? 4 : 2.5} fill={isCur ? 'var(--accent)' : 'var(--muted)'} />
              </g>
            );
          })}
          {token && cur?.type === 'msg' && <circle cx={token.x} cy={token.y} r={6} fill="var(--accent)" stroke="var(--card)" strokeWidth={2.5} />}
        </svg>
      </div>
      <ScrollHint target={wrapRef} />
      </div>
    </Shell>
  );
}
