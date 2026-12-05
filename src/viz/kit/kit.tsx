// Reusable pieces every interactive visual is built from: telemetry cards, playback controls,
// a legend, a step track for guided tours, and form controls sized for touch.
import type { ReactNode } from 'react';

export type Tone = 'neutral' | 'good' | 'warn' | 'bad';
const toneBar: Record<Tone, string> = { neutral: 'bg-line', good: 'bg-ok', warn: 'bg-slow', bad: 'bg-bad' };
const toneWord: Record<Tone, string> = { neutral: '', good: 'healthy', warn: 'watch', bad: 'problem' };

export interface Metric { label: string; value: string; unit?: string; tone?: Tone; note?: string }

export function Telemetry({ metrics, caption }: { metrics: Metric[]; caption?: string }) {
  return (
    <div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-6" aria-live="polite">
        {metrics.map((m) => (
          <div key={m.label} className="relative overflow-hidden rounded-xl border border-line bg-card px-3 py-2.5 pl-4">
            <span aria-hidden className={`absolute inset-y-2 left-0 w-1 rounded-r ${toneBar[m.tone ?? 'neutral']}`} />
            <dt className="font-mono text-[0.68rem] uppercase tracking-[0.08em] text-muted">{m.label}</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink sm:text-xl">
              {m.value}
              {m.unit && <span className="ml-1 text-sm font-medium text-muted">{m.unit}</span>}
              {m.tone && m.tone !== 'neutral' && <span className="sr-only"> ({toneWord[m.tone]})</span>}
            </dd>
            {m.note && <p className="mt-0.5 text-[0.72rem] leading-snug text-muted">{m.note}</p>}
          </div>
        ))}
      </dl>
      {caption && <p className="mt-2 text-xs text-muted">{caption}</p>}
    </div>
  );
}

export function Button({ children, onClick, pressed, label, disabled }: { children: ReactNode; onClick: () => void; pressed?: boolean; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      aria-label={label}
      disabled={disabled}
      className="chunky inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-3.5 font-mono text-sm font-semibold text-ink transition active:translate-y-px active:shadow-none disabled:opacity-40 aria-pressed:bg-ink aria-pressed:text-paper"
    >
      {children}
    </button>
  );
}

export function PlaybackControls({ playing, onToggle, onReplay, onStep, slowMotion }: { playing: boolean; onToggle: () => void; onReplay: () => void; onStep: () => void; slowMotion?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={onReplay} label="Replay from the start"><Icon d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" /> Replay</Button>
      <Button onClick={onToggle} label={playing ? 'Pause the animation' : 'Play the animation'}>
        {playing ? <Icon d="M8 5v14M16 5v14" /> : <Icon d="M7 4l13 8-13 8z" />} {playing ? 'Pause' : 'Play'}
      </Button>
      <Button onClick={onStep} label="Advance one step"><Icon d="M5 5l9 7-9 7zM18 5v14" /> Step</Button>
      {slowMotion && <span className="font-mono text-xs text-muted">{slowMotion}</span>}
    </div>
  );
}

export function Icon({ d, className = 'size-4' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export interface LegendItem { label: string; swatch: ReactNode }

export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 font-mono text-xs text-ink-2" aria-label="Legend">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden>{i.swatch}</svg>
          {i.label}
        </li>
      ))}
    </ul>
  );
}

export interface Step { label: string; caption: string }

/** Numbered tour through preset states, like chapters in a short film. */
export function StepTrack({ steps, active, onSelect, title = 'In this visual' }: { steps: Step[]; active: number; onSelect: (i: number) => void; title?: string }) {
  return (
    <nav aria-label={title} className="rounded-2xl border border-line bg-card p-3 sm:p-4">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h4 className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-ink">{title}</h4>
        <span className="font-mono text-xs text-muted">Step {active + 1} of {steps.length}</span>
      </div>
      <ol className="no-scrollbar -mx-1 flex snap-x gap-1 overflow-x-auto px-1 pb-1">
        {steps.map((s, i) => (
          <li key={s.label} className="relative flex min-w-[5.5rem] flex-1 snap-start flex-col items-center">
            {i > 0 && <span aria-hidden className={`absolute right-1/2 top-[1.1rem] h-0.5 w-full -translate-y-1/2 ${i <= active ? 'bg-ink' : 'bg-line'}`} />}
            <button
              type="button"
              onClick={() => onSelect(i)}
              aria-current={i === active ? 'step' : undefined}
              className={`relative z-10 grid size-9 place-items-center rounded-full border-[1.5px] font-mono text-sm font-bold transition ${i === active ? 'border-ink bg-ok/30 text-ink shadow-[0_2px_0_var(--line-strong)]' : i < active ? 'border-ink bg-sunk text-ink' : 'border-line-strong/40 bg-card text-muted'}`}
            >
              {i + 1}
              <span className="sr-only">: {s.label}</span>
            </button>
            <span aria-hidden className={`mt-1.5 text-center font-mono text-[0.7rem] leading-tight ${i === active ? 'font-bold text-ink' : 'text-muted'}`}>{s.label}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 min-h-[3.2rem] border-t border-line pt-3 text-[0.95rem] leading-relaxed text-ink-2" aria-live="polite" dangerouslySetInnerHTML={{ __html: steps[active]?.caption ?? '' }} />
    </nav>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, format }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex justify-between font-mono text-xs text-muted"><span>{label}</span><b className="text-ink tabular-nums">{format ? format(value) : value}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-11 w-full accent-[var(--accent)]" />
    </label>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-card px-3">
      <span className="flex flex-col"><span className="text-sm font-medium text-ink">{label}</span>{hint && <span className="text-xs text-muted">{hint}</span>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className="relative h-6 w-11 shrink-0 rounded-full border-[1.5px] border-line-strong bg-sunk transition peer-checked:bg-ok peer-focus-visible:outline-2 peer-focus-visible:outline-accent after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-ink after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}

export const fmt = {
  ms: (v: number) => (!Number.isFinite(v) ? '∞' : v >= 10000 ? `${(v / 1000).toFixed(0)} s` : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`),
  rate: (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(v >= 10 ? 0 : 1)),
  pct: (v: number) => `${Math.round(v * 100)}%`,
};
