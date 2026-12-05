// Parses the subset of Mermaid syntax used in content.md into plain graph data that the
// interactive diagram renderer lays out and animates. Mermaid stays the authoring format
// (readable on GitHub as diagrams/*.mmd). Unsupported syntax throws, and the page then falls
// back to rendering that one diagram with Mermaid itself.
// Self-contained on purpose: scripts/export-content.ts imports it under Node.

export type Shape = 'box' | 'decision' | 'round' | 'start' | 'end';

export interface DNode { id: string; label: string; shape: Shape; group?: string }
export interface DEdge { id: string; from: string; to: string; label?: string; dashed?: boolean }
export interface DGroup { id: string; label: string; parent?: string }

export interface FlowGraph {
  kind: 'flow' | 'state';
  dir: 'LR' | 'TB';
  nodes: DNode[];
  edges: DEdge[];
  groups: DGroup[];
}

export type SeqItem =
  | { type: 'msg'; from: string; to: string; label: string; style: 'sync' | 'reply' | 'lost' | 'async' }
  | { type: 'note'; over: string[]; text: string };

export interface SeqGraph { kind: 'sequence'; participants: { id: string; label: string }[]; items: SeqItem[] }

export type Graph = FlowGraph | SeqGraph;

export function parseDiagram(source: string): Graph {
  const lines = source.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('%%'));
  const head = lines.shift() ?? '';
  if (/^(flowchart|graph)\s+(LR|RL|TD|TB|BT)\b/.test(head)) return parseFlow(head, lines);
  if (/^stateDiagram(-v2)?\b/.test(head)) return parseState(lines);
  if (/^sequenceDiagram\b/.test(head)) return parseSequence(lines);
  throw new Error(`unsupported diagram type "${head}"`);
}

// ---------- flowchart ----------

const NODE = /^([A-Za-z0-9_]+)\s*(?:\["([^"]*)"\]|\[([^\]"]*)\]|\{"([^"]*)"\}|\{([^}"]*)\}|\(\["([^"]*)"\]\)|\("([^"]*)"\)|\(([^)"]*)\))?/;
const ARROW = /^\s*(-\.->|==>|-->|---)\s*(?:\|"?([^|"]*)"?\|)?\s*/;

function parseFlow(head: string, lines: string[]): FlowGraph {
  const dir = /\b(LR|RL)\b/.test(head) ? 'LR' : 'TB';
  const nodes = new Map<string, DNode>();
  const edges: DEdge[] = [];
  const groups: DGroup[] = [];
  const stack: string[] = [];

  const node = (text: string): [DNode, string] => {
    const m = text.match(NODE);
    if (!m || !m[0]) throw new Error(`cannot read node in "${text}"`);
    const id = m[1];
    const label = m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[6] ?? m[7] ?? m[8];
    const shape: Shape = m[4] !== undefined || m[5] !== undefined ? 'decision' : m[6] !== undefined || m[7] !== undefined || m[8] !== undefined ? 'round' : 'box';
    let n = nodes.get(id);
    if (!n) { n = { id, label: label ?? id, shape }; nodes.set(id, n); }
    else if (label !== undefined) { n.label = label; n.shape = shape; }
    if (stack.length && !n.group) n.group = stack[stack.length - 1];
    return [n, text.slice(m[0].length)];
  };

  for (const line of lines) {
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^subgraph\s+([A-Za-z0-9_]+)\s*(?:\["([^"]*)"\]|\[([^\]]*)\])?\s*$/))) {
      groups.push({ id: m[1], label: m[2] ?? m[3] ?? m[1], parent: stack[stack.length - 1] });
      stack.push(m[1]);
      continue;
    }
    if (line === 'end') { if (!stack.pop()) throw new Error('"end" without subgraph'); continue; }
    if (/^direction\s+/.test(line) || /^(classDef|class|style|linkStyle)\b/.test(line)) continue;
    let [from, rest] = node(line);
    if (!rest.trim()) continue;
    while (rest.trim()) {
      const a = rest.match(ARROW);
      if (!a) throw new Error(`cannot read edge in "${line}"`);
      const [to, after] = node(rest.slice(a[0].length));
      edges.push({ id: `e${edges.length}`, from: from.id, to: to.id, label: a[2]?.trim() || undefined, dashed: a[1] === '-.->' });
      from = to;
      rest = after;
    }
  }
  if (stack.length) throw new Error('unclosed subgraph');
  return { kind: 'flow', dir, nodes: [...nodes.values()], edges, groups };
}

// ---------- state diagram ----------

/** AwaitingDependency → "Awaiting dependency". */
export const humanize = (id: string) => id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/ ([A-Z])(?=[a-z])/g, (_, c: string) => ` ${c.toLowerCase()}`);

function parseState(lines: string[]): FlowGraph {
  const nodes = new Map<string, DNode>();
  const edges: DEdge[] = [];
  const get = (raw: string, side: 'from' | 'to') => {
    const id = raw === '[*]' ? (side === 'from' ? '__start' : '__end') : raw;
    if (!nodes.has(id)) nodes.set(id, { id, label: id.startsWith('__') ? (side === 'from' ? 'Start' : 'End') : humanize(id), shape: id === '__start' ? 'start' : id === '__end' ? 'end' : 'round' });
    return id;
  };
  for (const line of lines) {
    if (/^direction\s+/.test(line)) continue;
    const m = line.match(/^(\[\*\]|[A-Za-z0-9_]+)\s*-->\s*(\[\*\]|[A-Za-z0-9_]+)\s*(?::\s*(.+))?$/);
    if (m) { edges.push({ id: `e${edges.length}`, from: get(m[1], 'from'), to: get(m[2], 'to'), label: m[3]?.trim() }); continue; }
    const s = line.match(/^state\s+"([^"]+)"\s+as\s+([A-Za-z0-9_]+)$/);
    if (s) { nodes.set(s[2], { id: s[2], label: s[1], shape: 'round' }); continue; }
    throw new Error(`cannot read state line "${line}"`);
  }
  return { kind: 'state', dir: 'TB', nodes: [...nodes.values()], edges, groups: [] };
}

// ---------- sequence diagram ----------

function parseSequence(lines: string[]): SeqGraph {
  const participants: { id: string; label: string }[] = [];
  const items: SeqItem[] = [];
  const ensure = (id: string) => { if (!participants.some((p) => p.id === id)) participants.push({ id, label: id }); return id; };
  for (const line of lines) {
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^(?:participant|actor)\s+([A-Za-z0-9_]+)(?:\s+as\s+(.+))?$/))) {
      const existing = participants.find((p) => p.id === m![1]);
      if (existing) existing.label = m[2] ?? existing.label;
      else participants.push({ id: m[1], label: m[2]?.trim() ?? m[1] });
      continue;
    }
    if ((m = line.match(/^Note\s+(?:over|left of|right of)\s+([A-Za-z0-9_, ]+?)\s*:\s*(.+)$/i))) {
      items.push({ type: 'note', over: m[1].split(',').map((x) => ensure(x.trim())), text: m[2].trim() });
      continue;
    }
    if ((m = line.match(/^([A-Za-z0-9_]+)\s*(-->>|->>|--x|-x|--\)|-\)|-->|->)\s*([A-Za-z0-9_]+)\s*:\s*(.*)$/))) {
      const op = m[2];
      const style = op.includes('x') ? 'lost' : op.includes(')') ? 'async' : op.startsWith('--') ? 'reply' : 'sync';
      items.push({ type: 'msg', from: ensure(m[1]), to: ensure(m[3]), label: m[4].trim(), style });
      continue;
    }
    if (/^(autonumber|activate|deactivate)\b/.test(line)) continue;
    throw new Error(`cannot read sequence line "${line}"`);
  }
  return { kind: 'sequence', participants, items };
}

// ---------- walkthrough order ----------

export interface WalkStep { edge: DEdge; loop: boolean }

/**
 * Orders edges as a narrative: depth-first from the entry points, following edges in the order
 * they were written, visiting each edge once. An edge back to a node still on the path is a loop
 * (a feedback cycle such as a retry storm), and the renderer marks it.
 */
export function walkOrder(g: FlowGraph): WalkStep[] {
  const out = new Map<string, DEdge[]>();
  const indeg = new Map<string, number>();
  for (const n of g.nodes) { out.set(n.id, []); indeg.set(n.id, 0); }
  for (const e of g.edges) { out.get(e.from)!.push(e); indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1); }
  const roots = g.nodes.filter((n) => n.shape === 'start' || indeg.get(n.id) === 0).map((n) => n.id);
  if (!roots.length && g.nodes.length) roots.push(g.nodes[0].id);
  const seenNode = new Set<string>();
  const seenEdge = new Set<string>();
  const onPath = new Set<string>();
  const steps: WalkStep[] = [];
  const visit = (id: string) => {
    seenNode.add(id);
    onPath.add(id);
    for (const e of out.get(id) ?? []) {
      if (seenEdge.has(e.id)) continue;
      seenEdge.add(e.id);
      steps.push({ edge: e, loop: onPath.has(e.to) });
      if (!seenNode.has(e.to)) visit(e.to);
    }
    onPath.delete(id);
  };
  for (const r of roots) if (!seenNode.has(r)) visit(r);
  for (const n of g.nodes) if (!seenNode.has(n.id)) visit(n.id);
  return steps;
}
