// Types and file access for curriculum-manifest.json and generation-state.json. Both files are
// updated by scripts only; never hand-edit statuses.
import { readFileSync, writeFileSync } from 'node:fs';

export type Language = 'typescript' | 'python' | 'go' | 'rust';

export interface Entry {
  id: string; order: number; title: string; slug: string; domain: string; domainName: string; level: string;
  prerequisites: string[]; studyMinutes: number; relatedTopics: string[]; requiredLanguages: Language[];
  status: string; pagePath: string; keywords: string[];
  originalTopicNumber?: number | null; additionalTopicNumber?: number | null;
}

export interface Manifest {
  title: string; tagline: string; schemaVersion: number; storageNamespace: string;
  domains: Record<string, string>; topics: Entry[]; systems: Entry[];
  patterns: { status: string; pagePath: string; items: string[] };
}

export interface State {
  schemaVersion: number; phase: number; batchSize: number; updatedAt: string; nextItems: string[];
  batchesCompleted?: number;
  items: Record<string, { status: string; batch?: number; examples?: Record<string, string>; sourcesChecked?: string; title?: string }>;
  claimsRequiringVerification: string[]; notes: string[];
}

export const loadManifest = (): Manifest => JSON.parse(readFileSync('curriculum-manifest.json', 'utf8'));
export const loadState = (): State => JSON.parse(readFileSync('generation-state.json', 'utf8'));
export const saveJson = (path: string, value: unknown) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

/** The folder holding an entry's content.md, examples, and generated artifacts. */
export const dirOf = (e: Entry) => e.pagePath.replace(/index\.html$/, '');
/** The site route, identical to the legacy URLs. */
export const routeOf = (e: Entry) => (e.domain === 'S' ? `/${dirOf(e)}` : `/topics/${e.slug}/`);
export const stableOf = (short: string) => short[0].toUpperCase() + short.slice(1).padStart(3, '0');
export const allEntries = (m: Manifest) => [...m.topics, ...m.systems];
