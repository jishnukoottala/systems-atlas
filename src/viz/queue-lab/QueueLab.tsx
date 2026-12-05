// queue-lab: clients, a queue, and a pool of workers, animated in slow motion. The animation
// runs the simulation engine live; telemetry and the latency curve come from offline runs of
// the same engine, so every number on screen is computed, not drawn.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QueueSim, defaultConfig, simulate, sweep, type Job, type QueueConfig, type SimEvent } from '../../sim/queue';
import { useReducedMotion } from '../../lib/motion';
import { Legend, PlaybackControls, Slider, StepTrack, Telemetry, Toggle, fmt, type Metric, type Tone } from '../kit/kit';
import { LineChart } from '../kit/LineChart';
import type { VizProps } from '../registry';

// ---------- configuration from content.md ----------

const KEYS: Record<string, keyof QueueConfig> = {
  rate: 'arrivalRate', service: 'serviceMs', workers: 'workers', queue: 'queueLimit', timeout: 'timeoutMs',
  dist: 'dist', cv: 'cv', retries: 'retries', drop: 'dropExpired',
};

export function parseConfig(set: Record<string, string>, base: QueueConfig = defaultConfig): QueueConfig {
  const c: QueueConfig = { ...base };
  for (const [k, raw] of Object.entries(set)) {
    const key = KEYS[k];
    if (!key) continue;
    const v = raw.trim();
    if (key === 'queueLimit') c.queueLimit = v === 'none' || v === 'unbounded' ? null : Number(v);
    else if (key === 'timeoutMs') c.timeoutMs = v === 'off' ? null : Number(v);
    else if (key === 'dropExpired') c.dropExpired = v === 'on' || v === 'true';
    else if (key === 'dist') c.dist = v as QueueConfig['dist'];
    else (c as unknown as Record<string, number>)[key] = Number(v);
  }
  return c;
}

// ---------- layout: wide (desktop) and tall (phone) ----------

interface Pt { x: number; y: number }
interface Layout {
  w: number; h: number;
  clients: { x: number; y: number; w: number; h: number };
  entry: Pt;
  queueSlot: (i: number) => Pt;
  maxSlots: number;
  queueRail: [Pt, Pt];
  server: { x: number; y: number; w: number; h: number };
  worker: (w: number, n: number) => { slot: Pt; bar: [Pt, Pt] };
  out: (t: number) => Pt;
  rejectEnd: Pt;
  labelTitle: Pt;
}

const bez = (a: Pt, c: Pt, b: Pt, t: number): Pt => ({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });

const WIDE: Layout = {
  w: 760, h: 300,
  clients: { x: 14, y: 96, w: 136, h: 132 },
  entry: { x: 150, y: 162 },
  queueSlot: (i) => ({ x: 468 - i * 19, y: 162 }),
  maxSlots: 14,
  queueRail: [{ x: 200, y: 162 }, { x: 478, y: 162 }],
  server: { x: 520, y: 66, w: 222, h: 192 },
  worker: (w, n) => { const top = 104, span = 140, y = n === 1 ? top + span / 2 : top + (w * span) / Math.max(1, n - 1); return { slot: { x: 552, y }, bar: [{ x: 572, y }, { x: 728, y }] }; },
  out: (t) => bez({ x: 600, y: 66 }, { x: 360, y: -36 }, { x: 82, y: 96 }, t),
  rejectEnd: { x: 196, y: 286 },
  labelTitle: { x: 0, y: 0 },
};

const TALL: Layout = {
  w: 360, h: 560,
  clients: { x: 20, y: 14, w: 200, h: 92 },
  entry: { x: 120, y: 106 },
  queueSlot: (i) => ({ x: 120, y: 362 - i * 18 }),
  maxSlots: 12,
  queueRail: [{ x: 120, y: 150 }, { x: 120, y: 372 }],
  server: { x: 20, y: 396, w: 320, h: 150 },
  worker: (w, n) => { const top = 430, span = 96, y = n === 1 ? top + span / 2 : top + (w * span) / Math.max(1, n - 1); return { slot: { x: 52, y }, bar: [{ x: 72, y }, { x: 326, y }] }; },
  out: (t) => bez({ x: 300, y: 396 }, { x: 380, y: 200 }, { x: 220, y: 60 }, t),
  rejectEnd: { x: 30, y: 200 },
  labelTitle: { x: 0, y: 0 },
};

// ---------- animation particles ----------

type Particle =
  | { kind: 'in'; job: Job; t0: number; dur: number; to: 'queue' | number }
  | { kind: 'out'; t0: number; dur: number; tone: 'ok' | 'slow' | 'wasted' }
  | { kind: 'rej'; t0: number; dur: number };

const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const ease = (t: number) => 1 - (1 - t) ** 3;
const REAL_MS_PER_SERVICE = 450;

export default function QueueLab({ title, desc, params, steps = [] }: VizProps) {
  const base = useMemo(() => parseConfig(params), [params]);
  const tour = useMemo(() => steps.map((s) => ({ label: s.label, caption: s.caption, cfg: parseConfig(s.set, base) })), [steps, base]);
  const sloMs = Number(params.slo ?? base.serviceMs * 5);
  const knobs = (params.knobs ?? 'rate,workers,queue,timeout,retries,drop,dist').split(',').map((k) => k.trim());

  const [step, setStep] = useState(0);
  const [cfg, setCfg] = useState<QueueConfig>(tour[0]?.cfg ?? base);
  const [playing, setPlaying] = useState(false);
  const [, setFrame] = useState(0);
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  const L = narrow ? TALL : WIDE;

  // Offline runs for telemetry and the curve. Deterministic, so the server and browser agree.
  const stats = useMemo(() => simulate(cfg, { horizonS: 60 }), [cfg]);
  const curve = useMemo(
    () => sweep(cfg, [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.93, 0.95, 0.97]),
    [cfg.serviceMs, cfg.workers, cfg.dist, cfg.cv], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Live simulation for the animation.
  const simRef = useRef<QueueSim | null>(null);
  const parts = useRef<Particle[]>([]);
  const clock = useRef(0);
  const history = useRef<{ t: number; q: number }[]>([]);
  const lastSample = useRef(0);

  const reset = useCallback((c: QueueConfig) => {
    const sim = new QueueSim(c, 5);
    sim.runUntil(c.serviceMs * 40); // warm up so the first frame already shows a typical queue
    simRef.current = sim;
    parts.current = [];
    history.current = [];
  }, []);
  if (!simRef.current) reset(cfg);

  useEffect(() => { reset(cfg); setFrame((f) => f + 1); }, [cfg, reset]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 560));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Play only while visible, and never automatically when the reader prefers less motion.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || reduced) return;
    const io = new IntersectionObserver(([e]) => setPlaying(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  const simPerReal = cfg.serviceMs / REAL_MS_PER_SERVICE;

  const advance = useCallback((realMs: number) => {
    const sim = simRef.current!;
    clock.current += realMs;
    const now = clock.current;
    sim.runUntil(sim.now + realMs * simPerReal, (e: SimEvent) => {
      if (e.kind === 'arrive') parts.current.push({ kind: 'in', job: e.job, t0: now, dur: 420, to: 'queue' });
      else if (e.kind === 'start' && e.job.start === e.job.arrived) {
        const p = parts.current.find((x) => x.kind === 'in' && x.job === e.job) as Extract<Particle, { kind: 'in' }> | undefined;
        if (p) p.to = e.job.worker!;
      } else if (e.kind === 'done') {
        const lat = e.job.end! - e.job.arrived;
        parts.current.push({ kind: 'out', t0: now, dur: 800, tone: !e.ok ? 'wasted' : lat > sloMs ? 'slow' : 'ok' });
      } else if (e.kind === 'reject') parts.current.push({ kind: 'rej', t0: now, dur: 700 });
    });
    parts.current = parts.current.filter((p) => now - p.t0 < p.dur).slice(-80);
    if (now - lastSample.current > 250) {
      lastSample.current = now;
      history.current.push({ t: now, q: sim.queue.length });
      history.current = history.current.filter((h) => now - h.t <= 20000);
    }
    setFrame((f) => f + 1);
  }, [simPerReal, sloMs, reduced]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const loop = (t: number) => {
      advance(Math.min(120, t - last));
      last = t;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, advance]);

  const goStep = (i: number) => { setStep(i); setCfg(tour[i].cfg); };
  const update = (patch: Partial<QueueConfig>) => setCfg((c) => ({ ...c, ...patch }));

  // ---------- derived view ----------
  const sim = simRef.current!;
  const now = clock.current;
  const flying = new Set(parts.current.filter((p) => p.kind === 'in' && now - p.t0 < p.dur).map((p) => (p as Extract<Particle, { kind: 'in' }>).job.id));
  const waiting = sim.queue.filter((j) => !flying.has(j.id));
  const shown = waiting.slice(0, L.maxSlots);
  const hidden = waiting.length - shown.length;
  const workersShown = Math.min(cfg.workers, narrow ? 6 : 8);
  const rho = stats.offeredRho;
  const overloaded = rho >= 1 && cfg.queueLimit === null;

  const tone = (good: boolean, warn: boolean): Tone => (good ? 'good' : warn ? 'warn' : 'bad');
  const offered = cfg.arrivalRate;
  const metrics: Metric[] = [
    { label: 'p50 latency', value: fmt.ms(stats.p50), tone: tone(stats.p50 <= sloMs, stats.p50 <= sloMs * 3) },
    { label: 'p99 latency', value: fmt.ms(stats.p99), tone: tone(stats.p99 <= sloMs, stats.p99 <= sloMs * 3), note: overloaded ? 'still growing: no steady state' : undefined },
    { label: 'Throughput', value: fmt.rate(stats.throughput), unit: 'req/s' },
    { label: 'Goodput', value: fmt.rate(stats.goodput), unit: 'req/s', tone: tone(stats.goodput >= offered * 0.97, stats.goodput >= offered * 0.8), note: 'finished while the client still waited' },
    { label: 'Utilization', value: fmt.pct(Math.min(1, stats.utilization)), tone: tone(stats.utilization < 0.7, stats.utilization < 0.9) },
    stats.rejectRate > 0 || cfg.queueLimit !== null
      ? { label: 'Rejected', value: fmt.rate(stats.rejectRate), unit: 'req/s', tone: stats.rejectRate > 0 ? 'warn' : 'good' }
      : { label: 'Gave up', value: fmt.rate(stats.timeoutRate), unit: 'req/s', tone: stats.timeoutRate > 0 ? 'bad' : 'good', note: cfg.timeoutMs === null ? 'no client timeout set' : undefined },
  ];

  const yMax = cfg.serviceMs * 25;
  const markerY = Math.min(stats.p99, yMax);
  const slowMotion = `slow motion: 1 s here = ${Math.round(simPerReal * 1000)} ms simulated`;
  const svgDesc = `${desc} Right now: ${waiting.length} requests waiting, ${sim.busy.filter(Boolean).length} of ${cfg.workers} workers busy.`;

  return (
    <div ref={rootRef} className="not-prose my-8 overflow-hidden rounded-3xl xl:-mr-32 2xl:-mr-80 border-[1.5px] border-line-strong bg-card shadow-[0_3px_0_var(--line-strong)]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 pb-3 pt-4 sm:px-5">
        <div>
          <p className="font-mono text-[0.7rem] font-bold uppercase tracking-[0.12em] text-accent">Interactive · queue model</p>
          <h3 className="mt-0.5 text-lg font-semibold text-ink sm:text-xl">{title}</h3>
        </div>
        <PlaybackControls playing={playing} onToggle={() => setPlaying((p) => !p)} onReplay={() => { reset(cfg); clock.current = 0; setPlaying(!reduced); setFrame((f) => f + 1); }} onStep={() => advance(REAL_MS_PER_SERVICE)} />
      </div>

      <div className="space-y-4 p-3 sm:p-5">
        <Telemetry metrics={metrics} caption={`Model: ${cfg.workers} worker${cfg.workers > 1 ? 's' : ''}, ${cfg.arrivalRate} req/s offered, mean service ${cfg.serviceMs} ms (${cfg.dist === 'exp' ? 'exponential' : cfg.dist === 'fixed' ? 'fixed' : `lognormal, cv ${cfg.cv ?? 1}`}). Figures are from a seeded simulation of 60 s of traffic, not a benchmark. Offered utilization ρ = λS ÷ c = ${rho.toFixed(2)}.`} />

        <div className="grid gap-4 2xl:grid-cols-[1.55fr_1fr]">
          <div className="bg-grid relative rounded-2xl border border-line bg-paper">
            <svg viewBox={`0 0 ${L.w} ${L.h}`} className="block w-full" role="img" aria-label={svgDesc}>
              {/* clients */}
              <g>
                <rect x={L.clients.x} y={L.clients.y} width={L.clients.w} height={L.clients.h} rx={18} fill="var(--card)" stroke="var(--line-strong)" strokeWidth={1.5} />
                {Array.from({ length: 12 }, (_, i) => {
                  const cols = narrow ? 6 : 4, cx = L.clients.x + 22 + (i % cols) * ((L.clients.w - 44) / (cols - 1)), cy = L.clients.y + 30 + Math.floor(i / cols) * (narrow ? 30 : 34);
                  const hues = ['var(--req)', 'var(--ok)', 'var(--queue)', 'var(--slow)'];
                  return <g key={i}><circle cx={cx} cy={cy - 7} r={5} fill="var(--card)" stroke="var(--ink)" strokeWidth={1.4} /><rect x={cx - 6} y={cy - 1} width={12} height={12} rx={5} fill={hues[i % 4]} opacity={0.75} stroke="var(--ink)" strokeWidth={1.2} /></g>;
                })}
                <text x={narrow ? L.clients.x + L.clients.w + 12 : L.clients.x + L.clients.w / 2} y={narrow ? L.clients.y + 20 : L.clients.y + L.clients.h + 18} textAnchor={narrow ? 'start' : 'middle'} className="fill-ink font-mono text-[12px] font-bold">Clients</text>
              </g>

              {/* return path and entry path */}
              <path d={`M${L.out(0).x},${L.out(0).y} Q${narrow ? '380,200' : '360,-36'} ${L.out(1).x},${L.out(1).y}`} fill="none" stroke="var(--line)" strokeWidth={2} strokeDasharray="4 5" />
              <line x1={L.entry.x} y1={L.entry.y} x2={L.queueRail[0].x} y2={narrow ? L.queueRail[0].y : L.entry.y} stroke="var(--line)" strokeWidth={2} strokeDasharray="4 5" />

              {/* queue rail */}
              <g>
                <line x1={L.queueRail[0].x} y1={L.queueRail[0].y} x2={L.queueRail[1].x} y2={L.queueRail[1].y} stroke="var(--line-strong)" strokeWidth={22} strokeLinecap="round" opacity={0.08} />
                {cfg.queueLimit !== null && (() => {
                  const p = L.queueSlot(Math.min(cfg.queueLimit, L.maxSlots) - 0.5);
                  return narrow
                    ? <line x1={p.x - 16} x2={p.x + 16} y1={p.y} y2={p.y} stroke="var(--bad)" strokeWidth={3} strokeLinecap="round" />
                    : <line x1={p.x} x2={p.x} y1={p.y - 16} y2={p.y + 16} stroke="var(--bad)" strokeWidth={3} strokeLinecap="round" />;
                })()}
                <text x={narrow ? L.queueRail[0].x + 26 : (L.queueRail[0].x + L.queueRail[1].x) / 2} y={narrow ? (L.queueRail[0].y + L.queueRail[1].y) / 2 : L.queueRail[0].y - 26} textAnchor={narrow ? 'start' : 'middle'} className="fill-ink font-mono text-[12px] font-bold">
                  Queue · {waiting.length} waiting
                </text>
                {cfg.queueLimit !== null && <text x={narrow ? L.queueRail[0].x + 26 : (L.queueRail[0].x + L.queueRail[1].x) / 2} y={narrow ? (L.queueRail[0].y + L.queueRail[1].y) / 2 + 16 : L.queueRail[0].y + 36} textAnchor={narrow ? 'start' : 'middle'} className="fill-bad font-mono text-[11px]">limit {cfg.queueLimit}</text>}
                {shown.map((j, i) => {
                  const p = L.queueSlot(i);
                  return j.abandoned
                    ? <circle key={j.id} cx={p.x} cy={p.y} r={6.5} fill="var(--card)" stroke="var(--bad)" strokeWidth={2} strokeDasharray="2.5 2" style={{ transition: 'cx .25s, cy .25s' }} />
                    : <circle key={j.id} cx={p.x} cy={p.y} r={6.5} fill="var(--queue)" stroke="var(--card)" strokeWidth={2} style={{ transition: 'cx .25s, cy .25s' }} />;
                })}
                {hidden > 0 && (() => { const p = L.queueSlot(L.maxSlots); return <text x={p.x + (narrow ? 0 : -4)} y={p.y + (narrow ? -6 : 4)} textAnchor={narrow ? 'middle' : 'end'} className="fill-ink font-mono text-[11px] font-bold">+{hidden}</text>; })()}
              </g>

              {/* server */}
              <g>
                <rect x={L.server.x} y={L.server.y} width={L.server.w} height={L.server.h} rx={20} fill="var(--accent-soft)" stroke="var(--line-strong)" strokeWidth={1.5} />
                <text x={L.server.x + 16} y={L.server.y + 24} className="fill-ink font-mono text-[12px] font-bold">Server · {sim.busy.filter(Boolean).length}/{cfg.workers} busy</text>
                {Array.from({ length: workersShown }, (_, w) => {
                  const g = L.worker(w, workersShown);
                  const job = sim.busy[w];
                  const prog = job ? Math.min(1, (sim.now - job.start!) / (job.end! - job.start!)) : 0;
                  return (
                    <g key={w}>
                      <line x1={g.bar[0].x} y1={g.bar[0].y} x2={g.bar[1].x} y2={g.bar[1].y} stroke="var(--line)" strokeWidth={6} strokeLinecap="round" />
                      {job && <line x1={g.bar[0].x} y1={g.bar[0].y} x2={g.bar[0].x + (g.bar[1].x - g.bar[0].x) * prog} y2={g.bar[1].y} stroke={job.abandoned ? 'var(--bad)' : 'var(--req)'} strokeWidth={6} strokeLinecap="round" />}
                      <circle cx={g.slot.x} cy={g.slot.y} r={8} fill={job ? (job.abandoned ? 'var(--card)' : 'var(--req)') : 'var(--card)'} stroke={job?.abandoned ? 'var(--bad)' : 'var(--line-strong)'} strokeWidth={1.5} strokeDasharray={job?.abandoned ? '2.5 2' : undefined} />
                    </g>
                  );
                })}
                {cfg.workers > workersShown && <text x={L.server.x + L.server.w - 14} y={L.server.y + 24} textAnchor="end" className="fill-muted font-mono text-[10px]">showing {workersShown}</text>}
              </g>

              {/* particles */}
              {parts.current.map((p, i) => {
                const t = Math.min(1, (now - p.t0) / p.dur);
                if (p.kind === 'in') {
                  const target = p.to === 'queue' ? L.queueSlot(Math.min(L.maxSlots - 1, waiting.length)) : L.worker(Math.min(p.to, workersShown - 1), workersShown).slot;
                  const pos = lerp(L.entry, target, ease(t));
                  return <circle key={`i${i}`} cx={pos.x} cy={pos.y} r={6} fill="var(--req)" stroke="var(--card)" strokeWidth={2} />;
                }
                if (p.kind === 'out') {
                  const pos = L.out(ease(t));
                  return p.tone === 'wasted'
                    ? <circle key={`o${i}`} cx={pos.x} cy={pos.y} r={6} fill="var(--card)" stroke="var(--bad)" strokeWidth={2} strokeDasharray="2.5 2" />
                    : <circle key={`o${i}`} cx={pos.x} cy={pos.y} r={6} fill={p.tone === 'slow' ? 'var(--slow)' : 'var(--ok)'} stroke="var(--card)" strokeWidth={2} />;
                }
                const pos = lerp(narrow ? { x: 120, y: 150 } : { x: 200, y: 162 }, L.rejectEnd, ease(t));
                return <g key={`r${i}`} opacity={1 - t} transform={`translate(${pos.x},${pos.y})`}><path d="M-5,-5L5,5M5,-5L-5,5" stroke="var(--bad)" strokeWidth={2.5} strokeLinecap="round" /></g>;
              })}
            </svg>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2">
              <Legend items={[
                { label: 'arriving', swatch: <circle cx={8} cy={8} r={5} fill="var(--req)" /> },
                { label: 'waiting', swatch: <circle cx={8} cy={8} r={5} fill="var(--queue)" /> },
                { label: 'response', swatch: <circle cx={8} cy={8} r={5} fill="var(--ok)" /> },
                { label: `slow (> ${fmt.ms(sloMs)})`, swatch: <circle cx={8} cy={8} r={5} fill="var(--slow)" /> },
                { label: 'client gave up', swatch: <circle cx={8} cy={8} r={5} fill="none" stroke="var(--bad)" strokeWidth={2} strokeDasharray="2.5 2" /> },
                { label: 'rejected', swatch: <path d="M4,4L12,12M12,4L4,12" stroke="var(--bad)" strokeWidth={2.5} /> },
              ]} />
              <span className="font-mono text-[0.7rem] text-muted">{slowMotion}</span>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-1">
            <LineChart
              title="Latency vs. how busy"
              description={`Simulated p50 and p99 latency against offered utilization for ${cfg.workers} worker(s). Latency stays flat at low utilization and rises steeply past about 80%. The marker shows the current setting at ρ ${rho.toFixed(2)} with p99 ${fmt.ms(stats.p99)}.`}
              series={[
                { id: 'p50', label: 'p50', color: 'var(--req)', points: curve.map((c) => ({ x: c.rho, y: c.p50 })) },
                { id: 'p99', label: 'p99', color: 'var(--queue)', points: curve.map((c) => ({ x: c.rho, y: c.p99 })) },
              ]}
              xDomain={[0, 1]} yMax={yMax} xLabel="utilization" yLabel="latency"
              formatX={(x) => `${Math.round(x * 100)}%`} formatY={fmt.ms}
              band={{ from: 0.8, to: 1, label: 'queueing zone' }}
              marker={{ x: Math.min(rho, 0.995), y: markerY, label: `${Math.round(rho * 100)}%${stats.p99 > yMax ? ' · off the chart' : ''}`, offChart: stats.p99 > yMax }}
            />
            <LineChart
              title="Queue right now"
              height={150}
              description={`Requests waiting in the animated queue over the last 20 seconds on screen. Currently ${waiting.length}.`}
              series={[{ id: 'q', label: 'waiting', color: 'var(--queue)', points: history.current.map((h) => ({ x: (h.t - now) / 1000, y: h.q })) }]}
              xDomain={[-20, 0]} yMax={Math.max(10, ...history.current.map((h) => h.q)) * 1.15} xLabel="seconds on screen" yLabel="waiting"
              formatX={(x) => `${Math.round(x)}s`} formatY={(y) => (Number.isFinite(y) ? `${Math.round(y)}` : '–')}
            />
          </div>
        </div>

        {tour.length > 0 && <StepTrack steps={tour} active={step} onSelect={goStep} title="Guided tour" />}

        <details className="group rounded-2xl border border-line bg-paper p-3 sm:p-4" open={tour.length === 0}>
          <summary className="cursor-pointer font-mono text-xs font-bold uppercase tracking-[0.1em] text-ink">Try it yourself: change the system</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {knobs.includes('rate') && <Slider label="Offered load" value={cfg.arrivalRate} min={0} max={Math.round((1.5 * cfg.workers * 1000) / cfg.serviceMs)} onChange={(v) => update({ arrivalRate: v })} format={(v) => `${v} req/s`} />}
            {knobs.includes('workers') && <Slider label="Workers" value={cfg.workers} min={1} max={8} onChange={(v) => update({ workers: v })} />}
            {knobs.includes('queue') && (
              <div className="grid gap-2">
                <Toggle label="Bound the queue" checked={cfg.queueLimit !== null} onChange={(on) => update({ queueLimit: on ? 10 : null })} hint="reject when full instead of waiting" />
                {cfg.queueLimit !== null && <Slider label="Queue limit" value={cfg.queueLimit} min={0} max={50} onChange={(v) => update({ queueLimit: v })} />}
              </div>
            )}
            {knobs.includes('timeout') && (
              <div className="grid gap-2">
                <Toggle label="Client timeout" checked={cfg.timeoutMs !== null} onChange={(on) => update({ timeoutMs: on ? cfg.serviceMs * 15 : null })} hint="clients give up after a deadline" />
                {cfg.timeoutMs !== null && <Slider label="Timeout" value={cfg.timeoutMs} min={cfg.serviceMs * 2} max={cfg.serviceMs * 50} step={cfg.serviceMs} onChange={(v) => update({ timeoutMs: v })} format={fmt.ms} />}
              </div>
            )}
            {knobs.includes('retries') && <Slider label="Retries per request" value={cfg.retries} min={0} max={3} onChange={(v) => update({ retries: v })} />}
            {knobs.includes('drop') && <Toggle label="Drop expired work" checked={cfg.dropExpired} onChange={(v) => update({ dropExpired: v })} hint="skip requests whose client left" />}
            {knobs.includes('dist') && (
              <label className="flex flex-col gap-1">
                <span className="font-mono text-xs text-muted">Service-time variability</span>
                <select value={cfg.dist === 'lognormal' ? `lognormal:${cfg.cv ?? 1}` : cfg.dist} onChange={(e) => { const [d, cv] = e.target.value.split(':'); update({ dist: d as QueueConfig['dist'], cv: cv ? Number(cv) : undefined }); }} className="min-h-11 rounded-xl border border-line bg-card px-3 text-sm text-ink">
                  <option value="fixed">None: every request takes the same time</option>
                  <option value="exp">Typical: exponential</option>
                  <option value="lognormal:3">Heavy tail: lognormal, cv 3</option>
                </select>
              </label>
            )}
          </div>
          <p className="mt-3 text-xs text-muted">Changing a control leaves the guided tour; pick a step to return to it.</p>
        </details>

        <p className="sr-only">{desc}</p>
      </div>
    </div>
  );
}
