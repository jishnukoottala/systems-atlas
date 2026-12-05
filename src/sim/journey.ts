// Where a request's time goes: a deterministic model of one page load as a series of calls,
// each passing through the states of the Latency lesson's state diagram. The formulas are the
// lesson's own (topics/latency/content.md, "Mathematics"); journey.test.ts checks its examples.

export interface JourneyConfig {
  /** One-way distance between client and server, km. */
  distanceKm: number;
  /** Real fiber routes are longer than the great-circle distance. The lesson uses 1.4. */
  routeFactor: number;
  /** New connections pay TCP and TLS 1.3 handshakes, one round trip each, before the first request. */
  reuse: boolean;
  /** Calls the client makes one after another (each waits for the previous reply). */
  calls: number;
  /** Server utilization, 0 to 0.99. */
  utilization: number;
  /** Server work per call, ms. */
  serviceMs: number;
  /** Random service times queue like M/M/1; fixed ones like M/D/1 (half the wait). */
  randomService: boolean;
  /** Downstream calls the server makes per request, and how long each takes, ms. */
  deps: number;
  depMs: number;
  parallelDeps: boolean;
  /** Response size per call in KB (1 KB = 1,000 bytes) and client bandwidth in Mbit/s. */
  responseKB: number;
  bandwidthMbps: number;
  /** The client gives up after this long in total, ms. */
  deadlineMs: number;
}

export const STATES = ['Connecting', 'Sending', 'Queued', 'Processing', 'Awaiting dependency', 'Responding'] as const;
export type StateName = (typeof STATES)[number];
export type Kind = 'network' | 'queue' | 'work' | 'dependency' | 'transfer';
export const KIND_OF: Record<StateName, Kind> = {
  Connecting: 'network', Sending: 'network', Queued: 'queue', Processing: 'work', 'Awaiting dependency': 'dependency', Responding: 'network',
};

export interface Segment { call: number; state: StateName; kind: Kind; start: number; ms: number; note: string }

export const propagationMs = (km: number, routeFactor: number) => (km * routeFactor) / 200;
export const rttMs = (km: number, routeFactor: number) => 2 * propagationMs(km, routeFactor);
export const transmissionMs = (bytes: number, mbps: number) => (bytes * 8) / (mbps * 1000);
export const queueWaitMs = (rho: number, serviceMs: number, random: boolean) =>
  rho >= 1 ? Infinity : (random ? rho / (1 - rho) : rho / (2 * (1 - rho))) * serviceMs;

export interface Journey {
  segments: Segment[];
  totalMs: number;
  rtt: number;
  byState: Record<StateName, number>;
  byKind: Record<Kind, number>;
  /** Where the deadline falls, if it is crossed: the state the request is in at that moment. */
  timedOutIn: { call: number; state: StateName; at: number } | null;
}

export function journey(c: JourneyConfig): Journey {
  const rtt = rttMs(c.distanceKm, c.routeFactor);
  const oneWay = rtt / 2;
  const wait = queueWaitMs(c.utilization, c.serviceMs, c.randomService);
  const deps = c.deps === 0 ? 0 : c.parallelDeps ? c.depMs : c.deps * c.depMs;
  const tx = transmissionMs(c.responseKB * 1000, c.bandwidthMbps);
  const segments: Segment[] = [];
  let t = 0;
  const add = (call: number, state: StateName, ms: number, note: string) => {
    if (ms <= 0) return;
    segments.push({ call, state, kind: state === 'Responding' && tx > 0 && note.startsWith('transfer') ? 'transfer' : KIND_OF[state], start: t, ms, note });
    t += ms;
  };
  if (!c.reuse) add(0, 'Connecting', 2 * rtt, 'TCP and TLS 1.3 handshakes: 2 round trips');
  for (let k = 0; k < c.calls; k++) {
    add(k, 'Sending', oneWay, 'request travels to the server');
    add(k, 'Queued', wait, `waits for a worker at ${Math.round(c.utilization * 100)}% utilization`);
    add(k, 'Processing', c.serviceMs, 'server work');
    if (deps > 0) add(k, 'Awaiting dependency', deps, `${c.deps} downstream call${c.deps > 1 ? 's' : ''}, ${c.parallelDeps ? 'in parallel' : 'one after another'}`);
    add(k, 'Responding', oneWay, 'response travels back');
    add(k, 'Responding', tx, `transfer of ${c.responseKB} KB at ${c.bandwidthMbps} Mbit/s`);
  }
  const byState = Object.fromEntries(STATES.map((s) => [s, 0])) as Record<StateName, number>;
  const byKind: Record<Kind, number> = { network: 0, queue: 0, work: 0, dependency: 0, transfer: 0 };
  for (const s of segments) { byState[s.state] += s.ms; byKind[s.kind] += s.ms; }
  const cross = segments.find((s) => s.start + s.ms > c.deadlineMs);
  return {
    segments, totalMs: t, rtt, byState, byKind,
    timedOutIn: cross && t > c.deadlineMs ? { call: cross.call, state: cross.state, at: c.deadlineMs } : null,
  };
}

export const defaultJourney: JourneyConfig = {
  distanceKm: 50, routeFactor: 1.4, reuse: true, calls: 1, utilization: 0.5, serviceMs: 20, randomService: true,
  deps: 1, depMs: 10, parallelDeps: false, responseKB: 50, bandwidthMbps: 50, deadlineMs: 1000,
};
