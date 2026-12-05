import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { humanize, parseDiagram, walkOrder, type FlowGraph } from './parse';
import { layoutFlow, layoutSequence } from './layout';

const topics = join(__dirname, '../../topics');
const diagrams = readdirSync(topics).flatMap((slug) => {
  let md = '';
  try { md = readFileSync(join(topics, slug, 'content.md'), 'utf8'); } catch { return []; }
  return [...md.matchAll(/^```mermaid ([^|\n]+)\|[^\n]*\n([\s\S]*?)^```$/gm)].map((m) => ({ id: `${slug}/${m[1].trim()}`, source: m[2] }));
});

describe('every diagram in the curriculum', () => {
  it('finds the 50 diagrams of the 10 written topics', () => expect(diagrams.length).toBeGreaterThanOrEqual(50));

  for (const d of diagrams) {
    it(`parses and lays out ${d.id}`, () => {
      const g = parseDiagram(d.source);
      const arrows = (d.source.match(/-\.->|==>|-->>|->>|--x|-->|---/g) ?? []).length;
      if (g.kind === 'sequence') {
        expect(g.items.filter((i) => i.type === 'msg').length).toBe(arrows);
        const L = layoutSequence(g, 720);
        expect(L.height).toBeGreaterThan(0);
      } else {
        expect(g.edges.length).toBe(arrows);
        expect(walkOrder(g).length).toBe(g.edges.length);
        for (const narrow of [false, true]) {
          const L = layoutFlow(g, narrow);
          for (const n of g.nodes) expect(Number.isFinite(L.nodes[n.id].x)).toBe(true);
          for (const e of g.edges) expect(L.edges[e.id].points.length).toBeGreaterThan(1);
        }
      }
    });
  }
});

describe('parser details', () => {
  it('reads state diagrams with start, end, labels, and a loop', () => {
    const g = parseDiagram(`stateDiagram-v2
    [*] --> Queued: arrives
    Queued --> Processing: worker free
    Processing --> AwaitingDependency: downstream call
    AwaitingDependency --> Processing: reply received
    Processing --> [*]`) as FlowGraph;
    expect(g.nodes.map((n) => n.id)).toEqual(['__start', 'Queued', 'Processing', 'AwaitingDependency', '__end']);
    const loops = walkOrder(g).filter((s) => s.loop).map((s) => `${s.edge.from}>${s.edge.to}`);
    expect(loops).toEqual(['AwaitingDependency>Processing']);
  });

  it('reads flowchart subgraphs, labels, dashed edges, and decisions', () => {
    const g = parseDiagram(`flowchart LR
    A["Client"] -->|"HTTPS"| B{"Cache hit?"}
    subgraph dc["Data center"]
      B -.->|"miss"| C["Database"]
    end`) as FlowGraph;
    expect(g.dir).toBe('LR');
    expect(g.nodes.find((n) => n.id === 'B')?.shape).toBe('decision');
    expect(g.edges[1]).toMatchObject({ from: 'B', to: 'C', label: 'miss', dashed: true });
    expect(g.nodes.find((n) => n.id === 'C')?.group).toBe('dc');
  });

  it('humanizes state names', () => {
    expect(humanize('AwaitingDependency')).toBe('Awaiting dependency');
    expect(humanize('TimedOut')).toBe('Timed out');
  });

  it('throws on syntax it does not support, so the page can fall back to Mermaid', () => {
    expect(() => parseDiagram('erDiagram\n  A ||--o{ B : has')).toThrow();
  });
});
