// Deterministic layout for parsed diagrams. Text is measured by character count, not by the
// browser, so pre-rendered HTML and the hydrated page produce identical geometry.
import dagre from '@dagrejs/dagre';
import type { FlowGraph, SeqGraph } from './parse';

export const FONT = { node: 13, label: 11 };
const CHAR = { node: 7.1, label: 6.3 };
const LINE = { node: 17, label: 14 };

export function wrap(text: string, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= max) cur += ` ${w}`;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

export interface Box { x: number; y: number; w: number; h: number }
export interface NodeBox extends Box { lines: string[] }
export interface EdgePath { points: { x: number; y: number }[]; label?: Box & { lines: string[] } }
export interface FlowLayout { width: number; height: number; dir: 'LR' | 'TB'; nodes: Record<string, NodeBox>; edges: Record<string, EdgePath>; groups: Record<string, Box & { label: string }> }

/** Lays out a flowchart or state machine. On narrow screens, left-to-right flows stack vertically. */
export function layoutFlow(g: FlowGraph, narrow: boolean): FlowLayout {
  const dir = narrow ? 'TB' : g.dir;
  const maxChars = narrow ? 20 : 24;
  const G = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  G.setGraph({ rankdir: dir, nodesep: narrow ? 22 : 30, ranksep: narrow ? 42 : 52, edgesep: 16, marginx: 18, marginy: 26 });
  G.setDefaultEdgeLabel(() => ({}));
  for (const gr of g.groups) G.setNode(`group:${gr.id}`, { label: gr.label });
  for (const gr of g.groups) if (gr.parent) G.setParent(`group:${gr.id}`, `group:${gr.parent}`);

  const lines: Record<string, string[]> = {};
  for (const n of g.nodes) {
    if (n.shape === 'start' || n.shape === 'end') { G.setNode(n.id, { width: 22, height: 22 }); lines[n.id] = []; continue; }
    const l = wrap(n.label, maxChars);
    lines[n.id] = l;
    const textW = Math.max(...l.map((s) => s.length)) * CHAR.node;
    const w = Math.max(n.shape === 'decision' ? 120 : 84, textW + (n.shape === 'decision' ? 56 : 30));
    const h = l.length * LINE.node + (n.shape === 'decision' ? 34 : 20);
    G.setNode(n.id, { width: w, height: h });
    if (n.group) G.setParent(n.id, `group:${n.group}`);
  }
  const labelLines: Record<string, string[]> = {};
  for (const e of g.edges) {
    const l = e.label ? wrap(e.label, narrow ? 18 : 22) : [];
    labelLines[e.id] = l;
    const w = l.length ? Math.max(...l.map((s) => s.length)) * CHAR.label + 14 : 0;
    G.setEdge(e.from, e.to, { width: w, height: l.length ? l.length * LINE.label + 6 : 0, labelpos: 'c' }, e.id);
  }
  dagre.layout(G);

  const nodes: FlowLayout['nodes'] = {};
  for (const n of g.nodes) {
    const v = G.node(n.id);
    nodes[n.id] = { x: v.x, y: v.y, w: v.width, h: v.height, lines: lines[n.id] };
  }
  const edges: FlowLayout['edges'] = {};
  for (const e of g.edges) {
    const v = G.edge({ v: e.from, w: e.to, name: e.id });
    const l = labelLines[e.id];
    edges[e.id] = {
      points: (v.points ?? []).map((p: { x: number; y: number }) => ({ x: p.x, y: p.y })),
      label: l.length ? { x: v.x!, y: v.y!, w: v.width!, h: v.height!, lines: l } : undefined,
    };
  }
  const groups: FlowLayout['groups'] = {};
  for (const gr of g.groups) {
    const v = G.node(`group:${gr.id}`);
    if (v) groups[gr.id] = { x: v.x, y: v.y - 9, w: v.width, h: v.height + 18, label: gr.label };
  }
  const gg = G.graph();
  return { width: gg.width ?? 0, height: (gg.height ?? 0) + 8, dir, nodes, edges, groups };
}

export interface SeqLayout {
  width: number; height: number; headerH: number;
  cols: Record<string, { x: number; lines: string[] }>;
  rows: { y: number; h: number; lines: string[] }[];
}

/** Lays out a sequence diagram as a timeline: one column per participant, one row per step. */
export function layoutSequence(g: SeqGraph, containerW: number): SeqLayout {
  const n = Math.max(1, g.participants.length);
  // Phones get narrower columns, so a four-party exchange still fits a 340 px frame.
  const colW = Math.max(containerW < 560 ? 78 : 112, Math.min(220, (containerW - 24) / n));
  const width = Math.max(containerW, colW * n + 24);
  const offset = (width - colW * n) / 2;
  const cols: SeqLayout['cols'] = {};
  let headerLines = 1;
  g.participants.forEach((p, i) => {
    const lines = wrap(p.label, Math.max(6, Math.floor((colW - 16) / CHAR.node)));
    headerLines = Math.max(headerLines, lines.length);
    cols[p.id] = { x: offset + colW * (i + 0.5), lines };
  });
  const headerH = headerLines * LINE.node + 24;
  let y = headerH + 22;
  const rows: SeqLayout['rows'] = g.items.map((it) => {
    if (it.type === 'note') {
      const xs = it.over.map((id) => cols[id].x);
      const span = Math.max(colW - 16, Math.max(...xs) - Math.min(...xs) + colW - 24);
      const lines = wrap(it.text, Math.floor((span - 20) / CHAR.label));
      const h = lines.length * LINE.label + 22;
      const row = { y, h, lines };
      y += h + 10;
      return row;
    }
    const span = it.from === it.to ? colW : Math.abs(cols[it.to].x - cols[it.from].x);
    const lines = wrap(it.label, Math.max(10, Math.floor((span - 10) / CHAR.label)));
    const h = lines.length * LINE.label + (it.from === it.to ? 34 : 20);
    const row = { y, h, lines };
    y += h + 8;
    return row;
  });
  return { width, height: y + 14, headerH, cols, rows };
}

/** Smooth curve through dagre's polyline points (uniform B-spline, as in d3's curveBasis). */
export function curve(points: { x: number; y: number }[]): string {
  if (points.length < 3) return points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
  const p = points;
  let d = `M${p[0].x.toFixed(1)},${p[0].y.toFixed(1)}`;
  d += `L${((5 * p[0].x + p[1].x) / 6).toFixed(1)},${((5 * p[0].y + p[1].y) / 6).toFixed(1)}`;
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1];
    d += `C${((2 * a.x + b.x) / 3).toFixed(1)},${((2 * a.y + b.y) / 3).toFixed(1)} ${((a.x + 2 * b.x) / 3).toFixed(1)},${((a.y + 2 * b.y) / 3).toFixed(1)} ${((a.x + 4 * b.x + c.x) / 6).toFixed(1)},${((a.y + 4 * b.y + c.y) / 6).toFixed(1)}`;
  }
  const a = p[p.length - 2], b = p[p.length - 1];
  d += `C${((2 * a.x + b.x) / 3).toFixed(1)},${((2 * a.y + b.y) / 3).toFixed(1)} ${((a.x + 2 * b.x) / 3).toFixed(1)},${((a.y + 2 * b.y) / 3).toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
  return d;
}
