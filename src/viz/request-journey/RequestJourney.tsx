// request-journey: follows one page load through the states of the Latency lesson's state
// diagram and adds up where the time goes. A playhead sweeps a waterfall timeline while the
// state cards fill in. Every number comes from src/sim/journey.ts, which uses the lesson's formulas.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { STATES, defaultJourney, journey, type JourneyConfig, type Kind, type StateName } from '../../sim/journey';
import { useReducedMotion } from '../../lib/motion';
import { Legend, PlaybackControls, Slider, StepTrack, Telemetry, Toggle, fmt, type Metric } from '../kit/kit';
import type { VizProps } from '../registry';

const KEYS: Record<string, keyof JourneyConfig> = {
  km: 'distanceKm', route: 'routeFactor', reuse: 'reuse', calls: 'calls', util: 'utilization', service: 'serviceMs',
  random: 'randomService', deps: 'deps', dep: 'depMs', parallel: 'parallelDeps', kb: 'responseKB', mbps: 'bandwidthMbps', deadline: 'deadlineMs',
};
const BOOL = new Set(['reuse', 'random', 'parallel']);

export function parseJourney(set: Record<string, string>, base: JourneyConfig = defaultJourney): JourneyConfig {
  const c = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(set)) {
    const key = KEYS[k];
    if (!key) continue;
    c[key] = BOOL.has(k) ? v === 'on' || v === 'true' : Number(v);
  }
  return c as unknown as JourneyConfig;
}

const KIND_COLOR: Record<Kind, string> = { network: 'var(--req)', queue: 'var(--queue)', work: 'var(--ok)', dependency: 'var(--slow)', transfer: 'var(--muted)' };
const KIND_LABEL: Record<Kind, string> = { network: 'network travel', queue: 'waiting in queue', work: 'server work', dependency: 'waiting on dependencies', transfer: 'transferring bytes' };
const PLACES = [[50, 'Same metro, 50 km'], [1500, 'Same continent, 1,500 km'], [4000, 'Across a country, 4,000 km'], [5600, 'New York to London, 5,600 km'], [15700, 'Sydney to Virginia, 15,700 km']] as const;
const PLAY_MS = 6500;

export default function RequestJourney({ title, desc, params, steps = [] }: VizProps) {
  const base = useMemo(() => parseJourney(params), [params]);
  const tour = useMemo(() => steps.map((s) => ({ label: s.label, caption: s.caption, cfg: parseJourney(s.set, base) })), [steps, base]);
  const [step, setStep] = useState(0);
  const [cfg, setCfg] = useState<JourneyConfig>(tour[0]?.cfg ?? base);
  const j = useMemo(() => journey(cfg), [cfg]);
  const reduced = useReducedMotion();
  const [t, setT] = useState(Number.POSITIVE_INFINITY); // playhead in model ms; ∞ shows the finished journey
  const [playing, setPlaying] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const seen = useRef(false);

  const end = j.timedOutIn ? j.timedOutIn.at : j.totalMs;
  const play = useCallback(() => { setT(0); setPlaying(!reduced); if (reduced) setT(Number.POSITIVE_INFINITY); }, [reduced]);

  // Replay whenever the configuration changes, and the first time the visual scrolls into view.
  useEffect(() => { if (seen.current) play(); }, [cfg]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = rootRef.current;
    if (!el || reduced) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !seen.current) { seen.current = true; play(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [play, reduced]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      let done = false;
      setT((x) => { const nx = x + (dt / PLAY_MS) * end; if (nx >= end) { done = true; return Number.POSITIVE_INFINITY; } return nx; });
      if (done) setPlaying(false); else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, end]);

  const shown = Math.min(t, end);
  const finished = t === Number.POSITIVE_INFINITY;
  const segs = j.segments;
  const current = finished ? null : segs.find((s) => shown >= s.start && shown < s.start + s.ms) ?? null;
  const soFar = (state: StateName) => segs.filter((s) => s.state === state).reduce((a, s) => a + Math.max(0, Math.min(s.ms, shown - s.start)), 0);
  const total = j.totalMs;
  const network = j.byKind.network + j.byKind.transfer;
  const biggest = [...STATES].sort((a, b) => j.byState[b] - j.byState[a])[0];
  const overDeadline = Boolean(j.timedOutIn);

  const stepSeg = () => {
    setPlaying(false);
    const next = segs.find((s) => s.start > (finished ? -1 : shown) + 1e-9);
    setT(next && (!j.timedOutIn || next.start < j.timedOutIn.at) ? next.start + 1e-6 : Number.POSITIVE_INFINITY);
  };

  const metrics: Metric[] = [
    { label: 'Total', value: fmt.ms(total), tone: overDeadline ? 'bad' : total > cfg.deadlineMs * 0.6 ? 'warn' : 'good', note: overDeadline ? `over the ${fmt.ms(cfg.deadlineMs)} deadline` : `deadline ${fmt.ms(cfg.deadlineMs)}` },
    { label: 'Round trip', value: cfg.distanceKm >= 200 ? fmt.ms(j.rtt) : `${j.rtt.toFixed(1)} ms`, note: `${cfg.distanceKm.toLocaleString('en-US')} km × ${cfg.routeFactor} route factor` },
    { label: 'Network share', value: fmt.pct(network / total), tone: network / total > 0.5 ? 'warn' : 'neutral', note: 'travel, handshakes, transfer' },
    { label: 'Largest part', value: fmt.ms(j.byState[biggest]), note: biggest.toLowerCase() },
    { label: 'Round trips', value: `${(cfg.reuse ? 0 : 2) + cfg.calls}`, note: cfg.reuse ? 'connection reused' : '2 for handshakes' },
    { label: 'Queue wait', value: fmt.ms(j.byState.Queued / Math.max(1, cfg.calls)), tone: cfg.utilization >= 0.85 ? 'bad' : cfg.utilization >= 0.7 ? 'warn' : 'good', note: `per call at ${fmt.pct(cfg.utilization)} busy` },
  ];

  // ---------- waterfall geometry ----------
  const rows = [...new Set(segs.map((s) => (s.state === 'Connecting' ? -1 : s.call)))];
  const W = 640, rowH = 26, top = 26, left = 70, right = 14;
  const H = top + rows.length * rowH + 30;
  const span = Math.max(total, cfg.deadlineMs) * 1.04;
  const x = (ms: number) => left + (ms / span) * (W - left - right);
  const ticks = niceTicks(span);
  const update = (patch: Partial<JourneyConfig>) => setCfg((c) => ({ ...c, ...patch }));

  return (
    <div ref={rootRef} className="not-prose my-8 overflow-hidden rounded-3xl border-[1.5px] border-line-strong bg-card shadow-[0_3px_0_var(--line-strong)] xl:-mr-32 2xl:-mr-80">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 pb-3 pt-4 sm:px-5">
        <div>
          <p className="font-mono text-[0.7rem] font-bold uppercase tracking-[0.12em] text-accent">Interactive · request journey</p>
          <h3 className="mt-0.5 text-lg font-semibold text-ink sm:text-xl">{title}</h3>
        </div>
        <PlaybackControls playing={playing} onToggle={() => (playing ? setPlaying(false) : finished ? play() : setPlaying(true))} onReplay={play} onStep={stepSeg} />
      </div>

      <div className="space-y-4 p-3 sm:p-5">
        <Telemetry metrics={metrics} caption="Model: the Latency lesson's formulas with fixed values: 200 km per ms in fiber, TCP plus TLS 1.3 handshakes on a new connection, mean queueing wait (M/M/1 when service times vary), and size ÷ bandwidth for transfer. Averages, not percentiles." />

        <div>
          <p className="mb-2 font-mono text-xs font-bold uppercase tracking-[0.1em] text-ink">Where the time goes, by state</p>
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-6" aria-label="Time spent in each state">
            {STATES.map((s, i) => {
              const ms = finished ? j.byState[s] : soFar(s);
              const share = total ? j.byState[s] / total : 0;
              const here = current?.state === s;
              const timedOutHere = finished && j.timedOutIn?.state === s;
              return (
                <li key={s} className={`relative rounded-xl border px-3 py-2 transition ${here ? 'border-line-strong bg-accent-soft shadow-[0_2px_0_var(--line-strong)]' : 'border-line bg-paper'} ${j.byState[s] === 0 ? 'opacity-45' : ''}`}>
                  <span className="flex items-center gap-1.5 font-mono text-[0.68rem] uppercase tracking-wider text-muted">
                    <span className="tabular-nums">{i + 1}</span>
                    {here && <span aria-hidden className="size-2 animate-pulse rounded-full bg-accent" />}
                    <span className="truncate">{s}</span>
                  </span>
                  <span className="mt-0.5 block font-mono text-lg font-semibold tabular-nums text-ink">{ms < 10 ? ms.toFixed(1) : Math.round(ms).toLocaleString('en-US')}<span className="ml-1 text-xs font-medium text-muted">ms</span></span>
                  <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-line">
                    <span className="block h-full rounded-full" style={{ width: `${Math.min(100, (ms / Math.max(1, total)) * 100)}%`, background: KIND_COLOR[s === 'Responding' ? 'network' : (segs.find((g) => g.state === s)?.kind ?? 'network')] }} />
                  </span>
                  <span className="sr-only">{fmt.pct(share)} of the total</span>
                  {timedOutHere && <span className="absolute right-2 top-2 rounded bg-bad/15 px-1 font-mono text-[0.6rem] font-bold text-bad">DEADLINE</span>}
                </li>
              );
            })}
          </ol>
        </div>

        <figure className="rounded-2xl border border-line bg-paper p-3">
          <figcaption className="mb-1 flex flex-wrap items-baseline justify-between gap-2 font-mono text-xs">
            <span className="font-bold uppercase tracking-[0.1em] text-ink">Timeline: one row per call</span>
            <span className="text-muted" aria-live="polite">{current ? `${current.state}, call ${current.call + 1}: ${current.note}` : overDeadline ? `The client gave up at ${fmt.ms(cfg.deadlineMs)}, during call ${j.timedOutIn!.call + 1} (${j.timedOutIn!.state.toLowerCase()}).` : `Finished in ${fmt.ms(total)}.`}</span>
          </figcaption>
          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[30rem]" role="img" aria-label={`${desc} Total ${fmt.ms(total)}; ${STATES.map((s) => `${s} ${Math.round(j.byState[s])} ms`).join(', ')}.`}>
              {ticks.map((tk) => (
                <g key={tk}>
                  <line x1={x(tk)} x2={x(tk)} y1={top - 6} y2={H - 24} stroke="var(--line)" />
                  <text x={x(tk)} y={H - 10} textAnchor="middle" fontSize={10} fill="var(--muted)" className="font-mono">{fmt.ms(tk)}</text>
                </g>
              ))}
              {rows.map((r, ri) => (
                <text key={r} x={left - 8} y={top + ri * rowH + rowH / 2 + 3} textAnchor="end" fontSize={10.5} fill="var(--ink-2)" className="font-mono">{r === -1 ? 'connect' : `call ${r + 1}`}</text>
              ))}
              {segs.map((s, i) => {
                const ri = rows.indexOf(s.state === 'Connecting' ? -1 : s.call);
                const visible = Math.max(0, Math.min(s.ms, shown - s.start));
                if (visible <= 0) return null;
                const x0 = x(s.start), w = Math.max(1.5, x(s.start + visible) - x0 - 1);
                return (
                  <rect key={i} x={x0} y={top + ri * rowH + 4} width={w} height={rowH - 8} rx={4} fill={KIND_COLOR[s.kind]} opacity={current && current !== s ? 0.75 : 1}>
                    <title>{`Call ${s.call + 1}, ${s.state}: ${s.ms < 10 ? s.ms.toFixed(1) : Math.round(s.ms)} ms. ${s.note}.`}</title>
                  </rect>
                );
              })}
              <line x1={x(cfg.deadlineMs)} x2={x(cfg.deadlineMs)} y1={top - 14} y2={H - 24} stroke="var(--bad)" strokeWidth={1.8} strokeDasharray="5 4" />
              <text x={x(cfg.deadlineMs) - 4} y={top - 16} textAnchor="end" fontSize={10} fontWeight={700} fill="var(--bad)" className="font-mono">deadline</text>
              {!finished && <line x1={x(shown)} x2={x(shown)} y1={top - 8} y2={H - 24} stroke="var(--ink)" strokeWidth={2} />}
            </svg>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <Legend items={(Object.keys(KIND_COLOR) as Kind[]).map((k) => ({ label: KIND_LABEL[k], swatch: <rect x={2} y={4} width={12} height={8} rx={2} fill={KIND_COLOR[k]} /> }))} />
          </div>
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer font-mono text-muted">Table view</summary>
            <table className="mt-2 w-full font-mono text-[11px] text-ink-2">
              <thead><tr><th className="text-left">Call</th><th className="text-left">State</th><th className="text-right">Starts</th><th className="text-right">Lasts</th><th className="text-left pl-3">What happens</th></tr></thead>
              <tbody>{segs.map((s, i) => <tr key={i}><td>{s.state === 'Connecting' ? '–' : s.call + 1}</td><td>{s.state}</td><td className="text-right">{s.start.toFixed(1)} ms</td><td className="text-right">{s.ms.toFixed(1)} ms</td><td className="pl-3">{s.note}</td></tr>)}</tbody>
            </table>
          </details>
        </figure>

        {tour.length > 0 && <StepTrack steps={tour} active={step} onSelect={(i) => { setStep(i); setCfg(tour[i].cfg); }} title="Guided tour" />}

        <details className="rounded-2xl border border-line bg-paper p-3 sm:p-4" open={tour.length === 0}>
          <summary className="cursor-pointer font-mono text-xs font-bold uppercase tracking-[0.1em] text-ink">Try it yourself: change the request</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span className="font-mono text-xs text-muted">Distance to the server</span>
              <select value={cfg.distanceKm} onChange={(e) => update({ distanceKm: Number(e.target.value) })} className="min-h-11 rounded-xl border border-line bg-card px-3 text-sm text-ink">
                {PLACES.map(([km, l]) => <option key={km} value={km}>{l}</option>)}
                {!PLACES.some(([km]) => km === cfg.distanceKm) && <option value={cfg.distanceKm}>{cfg.distanceKm.toLocaleString('en-US')} km</option>}
              </select>
            </label>
            <Toggle label="Reuse the connection" checked={cfg.reuse} onChange={(v) => update({ reuse: v })} hint="skips TCP and TLS handshakes" />
            <Slider label="Calls, one after another" value={cfg.calls} min={1} max={10} onChange={(v) => update({ calls: v })} />
            <Slider label="Server utilization" value={Math.round(cfg.utilization * 100)} min={0} max={95} step={5} onChange={(v) => update({ utilization: v / 100 })} format={(v) => `${v}%`} />
            <Slider label="Downstream calls per request" value={cfg.deps} min={0} max={6} onChange={(v) => update({ deps: v })} />
            <Toggle label="Call dependencies in parallel" checked={cfg.parallelDeps} onChange={(v) => update({ parallelDeps: v })} hint="cost the slowest, not the sum" />
            <Slider label="Response size" value={cfg.responseKB} min={0} max={2000} step={50} onChange={(v) => update({ responseKB: v })} format={(v) => (v >= 1000 ? `${v / 1000} MB` : `${v} KB`)} />
          </div>
          <p className="mt-3 text-xs text-muted">Changing a control leaves the guided tour; pick a step to return to it.</p>
        </details>
        <p className="sr-only">{desc}</p>
      </div>
    </div>
  );
}

function niceTicks(span: number) {
  const raw = span / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = 0; v <= span; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}
