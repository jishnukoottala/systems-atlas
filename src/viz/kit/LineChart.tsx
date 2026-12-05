// A small SVG line chart with a crosshair tooltip, direct labels, a highlighted marker, and a
// table view for screen readers. One y-axis only (no dual axes).
import { useId, useMemo, useState, type PointerEvent } from 'react';

export interface Series { id: string; label: string; color: string; points: { x: number; y: number }[]; dash?: string }

interface Props {
  title: string;
  series: Series[];
  xDomain: [number, number];
  yMax: number;
  xLabel: string;
  yLabel: string;
  formatX: (x: number) => string;
  formatY: (y: number) => string;
  marker?: { x: number; y: number; label: string; offChart?: boolean };
  /** Shaded x range, e.g. the danger zone above 80% utilization. */
  band?: { from: number; to: number; label: string };
  height?: number;
  description: string;
}

const W = 420;
const PAD = { l: 44, r: 16, t: 14, b: 34 };

export function LineChart({ title, series, xDomain, yMax, xLabel, yLabel, formatX, formatY, marker, band, height = 220, description }: Props) {
  const id = useId();
  const H = height;
  const sx = (x: number) => PAD.l + ((x - xDomain[0]) / (xDomain[1] - xDomain[0])) * (W - PAD.l - PAD.r);
  const sy = (y: number) => H - PAD.b - (Math.min(y, yMax) / yMax) * (H - PAD.t - PAD.b);
  const [hover, setHover] = useState<number | null>(null);
  const xs = useMemo(() => series[0]?.points.map((p) => p.x) ?? [], [series]);
  const path = (s: Series) => s.points.filter((p) => Number.isFinite(p.y)).map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
  const ticksY = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  const ticksX = [0, 0.25, 0.5, 0.75, 1].map((f) => xDomain[0] + f * (xDomain[1] - xDomain[0]));

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    xs.forEach((v, i) => { if (Math.abs(sx(v) - x) < Math.abs(sx(xs[best]) - x)) best = i; });
    setHover(best);
  };
  const hx = hover !== null ? xs[hover] : null;

  return (
    <figure className="rounded-2xl border border-line bg-card p-3">
      <figcaption className="mb-1 flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.1em] text-ink">
        <svg viewBox="0 0 24 24" className="size-4" aria-hidden fill="none" stroke="currentColor" strokeWidth={2.2}><path d="M3 17l6-6 4 4 8-8M15 7h6v6" /></svg>
        {title}
      </figcaption>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-labelledby={`${id}-d`}>
          <desc id={`${id}-d`}>{description}</desc>
          {band && (
            <g>
              <rect x={sx(band.from)} y={PAD.t} width={sx(band.to) - sx(band.from)} height={H - PAD.t - PAD.b} fill="var(--bad)" opacity={0.08} />
              <text x={sx(band.to) - 4} y={PAD.t + 11} textAnchor="end" className="fill-muted font-mono text-[9px]">{band.label}</text>
            </g>
          )}
          {ticksY.map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={W - PAD.r} y1={sy(t)} y2={sy(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={PAD.l - 6} y={sy(t) + 3} textAnchor="end" className="fill-muted font-mono text-[9px]">{formatY(t)}</text>
            </g>
          ))}
          {ticksX.map((t) => (
            <text key={t} x={sx(t)} y={H - PAD.b + 14} textAnchor="middle" className="fill-muted font-mono text-[9px]">{formatX(t)}</text>
          ))}
          <text x={W - PAD.r} y={H - 4} textAnchor="end" className="fill-ink-2 font-mono text-[10px]">{xLabel} →</text>
          <text x={PAD.l} y={PAD.t - 3} className="fill-ink-2 font-mono text-[10px]">{yLabel}</text>
          {series.map((s) => (
            <g key={s.id}>
              <path d={path(s)} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap="round" />
              {(() => {
                const last = [...s.points].reverse().find((p) => p.y <= yMax);
                return last ? <text x={sx(last.x) - 4} y={sy(last.y) - 6} textAnchor="end" className="fill-ink font-mono text-[10px] font-semibold">{s.label}</text> : null;
              })()}
            </g>
          ))}
          {marker && (
            <g>
              <line x1={sx(marker.x)} x2={sx(marker.x)} y1={sy(marker.y)} y2={H - PAD.b} stroke="var(--slow)" strokeDasharray="3 3" strokeWidth={1.5} />
              <circle cx={sx(marker.x)} cy={sy(marker.y)} r={6} fill="var(--slow)" stroke="var(--card)" strokeWidth={2} />
              <text x={sx(marker.x) + (sx(marker.x) > W - 110 ? -9 : 9)} y={sy(marker.y) + (marker.offChart ? 14 : -8)} textAnchor={sx(marker.x) > W - 110 ? 'end' : 'start'} className="fill-ink font-mono text-[10px] font-bold">{marker.label}</text>
            </g>
          )}
          {hx !== null && (
            <line x1={sx(hx)} x2={sx(hx)} y1={PAD.t} y2={H - PAD.b} stroke="var(--ink)" strokeWidth={1} opacity={0.35} />
          )}
          <rect x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={H - PAD.t - PAD.b} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
        </svg>
        {hx !== null && (
          <div className="pointer-events-none absolute top-1 rounded-lg border border-line bg-card px-2 py-1 font-mono text-[11px] shadow-sm" style={{ left: `${Math.min(70, (sx(hx) / W) * 100)}%` }}>
            <div className="font-bold text-ink">{xLabel} {formatX(hx)}</div>
            {series.map((s) => (
              <div key={s.id} className="flex items-center gap-1.5 text-ink-2">
                <span className="inline-block h-0.5 w-3" style={{ background: s.color }} />{s.label}: {formatY(s.points[hover!]?.y ?? NaN)}
              </div>
            ))}
          </div>
        )}
      </div>
      <details className="mt-1 text-xs">
        <summary className="cursor-pointer font-mono text-muted">Table view</summary>
        <div className="mt-2 max-h-48 overflow-auto">
          <table className="w-full font-mono text-[11px]">
            <thead><tr><th className="text-left">{xLabel}</th>{series.map((s) => <th key={s.id} className="text-right">{s.label}</th>)}</tr></thead>
            <tbody>{xs.map((x, i) => <tr key={x}><td>{formatX(x)}</td>{series.map((s) => <td key={s.id} className="text-right">{formatY(s.points[i]?.y ?? NaN)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
