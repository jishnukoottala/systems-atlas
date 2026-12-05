// Shapes produced by ../../scripts/export-content.ts. Keep the two in step.
import type { Graph } from '../diagrams/parse';
import type { VizStep } from '../viz/registry';
export type LayerId = 'intuition' | 'mechanism' | 'judgment';

export type Block =
  | { t: 'html'; html: string }
  | { t: 'heading'; level: number; id: string; html: string; text: string }
  | { t: 'diagram'; name: string; title: string; desc: string; source: string; graph: Graph | null }
  | { t: 'viz'; name: string; title: string; desc: string; params: Record<string, string>; steps: VizStep[] }
  | { t: 'hook'; html: string }
  | { t: 'terms'; items: { term: string; meaning: string; picture: string }[] }
  | { t: 'q'; level: string; question: string; html: string }
  | { t: 'failure'; id: string; name: string; text: string; fields: { label: string; html: string }[] }
  | { t: 'challenge'; kind: string; title: string; prompt: string; hint: string; solution: string; mistakes: string }
  | { t: 'quiz'; question: string; options: string[]; correct: number; explain: string }
  | { t: 'examples'; items: { lang: string; label: string; file: string; readme: string; code: string }[] };

export interface Section { id: string; title: string; layer: LayerId; blocks: Block[] }

export interface TopicRef { id: string; title: string; route: string; written: boolean }

export interface Topic {
  id: string; slug: string; route: string; title: string; domain: string; domainName: string;
  level: string; studyMinutes: number; lastReviewed: string; summary: string; subtitle: string;
  prerequisites: TopicRef[]; related: TopicRef[];
  counts: { questions: number; quiz: number; failures: number; diagrams: number; visuals: number };
  sections: Section[];
}

export interface CatalogEntry {
  id: string; title: string; slug: string; route: string; domain: string; level: string;
  studyMinutes: number; written: boolean; keywords: string; o?: number; a?: number; pre?: string[];
}

export interface Catalog {
  title: string; tagline: string; storageNamespace: string;
  domains: Record<string, string>;
  layers: { id: LayerId; label: string; question: string }[];
  topics: CatalogEntry[]; systems: CatalogEntry[];
  patterns: { status: string; items: string[] };
}

/** Everything one page needs to render, embedded in pre-rendered HTML for hydration. */
export interface PageData { path: string; topic?: Topic | null }
