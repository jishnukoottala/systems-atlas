// Deterministic discrete-event simulation of a multi-worker queue (G/G/c/K) with client
// timeouts and retries. It drives the queue-lab visual: the animation runs it in slow motion,
// and the telemetry and charts come from fast offline runs of the same engine with the same
// seed. Tests in queue.test.ts check it against M/M/1, M/D/1, Erlang C, and Little's Law.

export type ServiceDist = 'exp' | 'fixed' | 'lognormal';

export interface QueueConfig {
  /** Offered load in requests per second, before retries. */
  arrivalRate: number;
  /** Mean service time in milliseconds. */
  serviceMs: number;
  workers: number;
  /** Maximum number waiting (not in service). null means unbounded. */
  queueLimit: number | null;
  /** Client timeout in milliseconds. null means clients wait forever. */
  timeoutMs: number | null;
  dist: ServiceDist;
  /** Coefficient of variation for lognormal service times. */
  cv?: number;
  /** How many times a client retries after a timeout or a rejection. */
  retries: number;
  /** Server discards queued requests whose client has already timed out. */
  dropExpired: boolean;
  /** Delay before retrying a rejected request, in milliseconds. */
  retryDelayMs?: number;
}

export const defaultConfig: QueueConfig = {
  arrivalRate: 35, serviceMs: 20, workers: 1, queueLimit: null, timeoutMs: null,
  dist: 'exp', retries: 0, dropExpired: false, retryDelayMs: 100,
};

/** mulberry32: small, fast, seedable. Same seed, same run, on the server and in the browser. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Job {
  id: number;
  /** When the client first sent this logical request. */
  born: number;
  /** When this attempt arrived. */
  arrived: number;
  attempt: number;
  start?: number;
  end?: number;
  worker?: number;
  /** The client gave up on this attempt; the server may still be working on it. */
  abandoned?: boolean;
}

export type SimEvent =
  | { kind: 'arrive'; job: Job; t: number }
  | { kind: 'reject'; job: Job; t: number }
  | { kind: 'start'; job: Job; t: number }
  | { kind: 'done'; job: Job; t: number; ok: boolean }
  | { kind: 'timeout'; job: Job; t: number }
  | { kind: 'drop'; job: Job; t: number };

/** Minimal binary min-heap keyed by time. */
class Heap<T extends { at: number }> {
  private a: T[] = [];
  get size() { return this.a.length; }
  peek() { return this.a[0]; }
  push(x: T) {
    const a = this.a; a.push(x);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].at <= a[i].at) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop(): T | undefined {
    const a = this.a; const top = a[0]; const last = a.pop();
    if (a.length && last) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && a[l].at < a[m].at) m = l;
        if (r < a.length && a[r].at < a[m].at) m = r;
        if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}

type Pending = { at: number; kind: 'retry'; born: number; attempt: number } | { at: number; kind: 'timeout'; job: Job };

export class QueueSim {
  readonly cfg: QueueConfig;
  /** Simulated time in milliseconds. */
  now = 0;
  queue: Job[] = [];
  busy: (Job | null)[];
  private nextArrival: number;
  private nextId = 0;
  private rand: () => number;
  private pending = new Heap<Pending>();
  busyMs = 0;

  constructor(cfg: QueueConfig, seed = 1) {
    this.cfg = cfg;
    this.rand = rng(seed);
    this.busy = Array.from({ length: cfg.workers }, () => null);
    this.nextArrival = this.interarrival();
  }

  private interarrival() {
    return this.cfg.arrivalRate > 0 ? -Math.log(1 - this.rand()) * (1000 / this.cfg.arrivalRate) : Infinity;
  }

  private service() {
    const s = this.cfg.serviceMs;
    if (this.cfg.dist === 'fixed') return s;
    if (this.cfg.dist === 'lognormal') {
      const cv = this.cfg.cv ?? 1;
      const sigma2 = Math.log(1 + cv * cv);
      const mu = Math.log(s) - sigma2 / 2;
      // Box-Muller from two uniforms.
      const z = Math.sqrt(-2 * Math.log(1 - this.rand())) * Math.cos(2 * Math.PI * this.rand());
      return Math.exp(mu + Math.sqrt(sigma2) * z);
    }
    return -Math.log(1 - this.rand()) * s;
  }

  /** Advances simulated time to `until` (ms), reporting each event to `on`. */
  runUntil(until: number, on?: (e: SimEvent) => void) {
    for (;;) {
      const tFinish = this.nextFinish();
      const tPend = this.pending.size ? this.pending.peek()!.at : Infinity;
      const t = Math.min(this.nextArrival, tFinish.t, tPend);
      if (t > until) break;
      this.accountBusy(t);
      this.now = t;
      if (t === tFinish.t) this.finish(tFinish.w, on);
      else if (t === tPend) this.firePending(this.pending.pop()!, on);
      else { this.nextArrival = t + this.interarrival(); this.arrive(t, 1, t, on); }
    }
    this.accountBusy(until);
    this.now = until;
  }

  private accountBusy(t: number) {
    const n = this.busy.reduce((k, j) => k + (j ? 1 : 0), 0);
    this.busyMs += n * (t - this.now);
  }

  private nextFinish() {
    let t = Infinity, w = -1;
    this.busy.forEach((j, i) => { if (j && j.end! < t) { t = j.end!; w = i; } });
    return { t, w };
  }

  private arrive(t: number, attempt: number, born: number, on?: (e: SimEvent) => void) {
    const job: Job = { id: this.nextId++, born, arrived: t, attempt };
    on?.({ kind: 'arrive', job, t });
    const free = this.busy.indexOf(null);
    if (free >= 0) { this.startJob(job, free, t, on); }
    else if (this.cfg.queueLimit !== null && this.queue.length >= this.cfg.queueLimit) {
      on?.({ kind: 'reject', job, t });
      if (attempt <= this.cfg.retries) this.pending.push({ at: t + (this.cfg.retryDelayMs ?? 100), kind: 'retry', born, attempt: attempt + 1 });
      return;
    } else this.queue.push(job);
    if (this.cfg.timeoutMs !== null) this.pending.push({ at: t + this.cfg.timeoutMs, kind: 'timeout', job });
  }

  private startJob(job: Job, w: number, t: number, on?: (e: SimEvent) => void) {
    job.start = t; job.end = t + this.service(); job.worker = w;
    this.busy[w] = job;
    on?.({ kind: 'start', job, t });
  }

  private finish(w: number, on?: (e: SimEvent) => void) {
    const job = this.busy[w]!;
    // Report before freeing the worker: observers integrate state over the interval that ends here.
    on?.({ kind: 'done', job, t: job.end!, ok: !job.abandoned });
    this.busy[w] = null;
    this.pullNext(w, job.end!, on);
  }

  private pullNext(w: number, t: number, on?: (e: SimEvent) => void) {
    while (this.queue.length) {
      const next = this.queue.shift()!;
      if (this.cfg.dropExpired && next.abandoned) { on?.({ kind: 'drop', job: next, t }); continue; }
      this.startJob(next, w, t, on);
      return;
    }
  }

  private firePending(p: Pending, on?: (e: SimEvent) => void) {
    if (p.kind === 'retry') { this.arrive(p.at, p.attempt, p.born, on); return; }
    const job = p.job;
    if (job.end !== undefined && job.end <= p.at) return; // finished in time
    job.abandoned = true;
    on?.({ kind: 'timeout', job, t: p.at });
    if (job.attempt <= this.cfg.retries) this.arrive(p.at, job.attempt + 1, job.born, on);
  }

  get inSystem() { return this.queue.length + this.busy.filter(Boolean).length; }
}

export interface QueueStats {
  /** Response time of completed attempts, as the server's logs see it (ms). */
  p50: number; p95: number; p99: number; mean: number;
  /** Completions per second, useful or not. */
  throughput: number;
  /** Completions per second whose client was still waiting. */
  goodput: number;
  /** Arrivals per second including retries. */
  attempts: number;
  rejectRate: number; timeoutRate: number;
  /** Busy worker time divided by total worker time, 0 to 1. */
  utilization: number;
  /** Time-averaged number in the system, for Little's Law checks. */
  meanInSystem: number;
  meanQueue: number;
  completed: number;
  horizonS: number;
  /** Offered utilization λS/c, before retries. Above 1 there is no steady state. */
  offeredRho: number;
}

export function percentile(sorted: number[], p: number) {
  if (!sorted.length) return NaN;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[i];
}

/** Runs the model for `horizonS` simulated seconds after a warm-up and summarizes it. */
export function simulate(cfg: QueueConfig, opts: { horizonS?: number; warmupS?: number; seed?: number } = {}): QueueStats {
  const horizonS = opts.horizonS ?? 60;
  const warm = (opts.warmupS ?? 5) * 1000;
  const sim = new QueueSim(cfg, opts.seed ?? 7);
  sim.runUntil(warm);
  const busy0 = sim.busyMs;
  const lat: number[] = [];
  let ok = 0, done = 0, rejects = 0, timeouts = 0, arrivals = 0;
  let area = 0, qArea = 0, last = warm;
  const end = warm + horizonS * 1000;
  sim.runUntil(end, (e) => {
    area += sim.inSystem * (e.t - last);
    qArea += sim.queue.length * (e.t - last);
    last = e.t;
    if (e.kind === 'done') { done++; lat.push(e.job.end! - e.job.arrived); if (e.ok) ok++; }
    else if (e.kind === 'reject') rejects++;
    else if (e.kind === 'timeout') timeouts++;
    else if (e.kind === 'arrive') arrivals++;
  });
  area += sim.inSystem * (end - last);
  qArea += sim.queue.length * (end - last);
  lat.sort((a, b) => a - b);
  const span = end - warm;
  return {
    p50: percentile(lat, 50), p95: percentile(lat, 95), p99: percentile(lat, 99),
    mean: lat.reduce((s, x) => s + x, 0) / (lat.length || 1),
    throughput: done / horizonS, goodput: ok / horizonS, attempts: arrivals / horizonS,
    rejectRate: rejects / horizonS, timeoutRate: timeouts / horizonS,
    utilization: (sim.busyMs - busy0) / (span * cfg.workers),
    meanInSystem: area / span, meanQueue: qArea / span,
    completed: done, horizonS,
    offeredRho: (cfg.arrivalRate * cfg.serviceMs) / 1000 / cfg.workers,
  };
}

/** Erlang C: probability an arrival waits, for M/M/c with offered load a = λ/μ. */
export function erlangC(c: number, a: number) {
  if (a >= c) return 1;
  let term = 1, sum = 1;
  for (let k = 1; k < c; k++) { term *= a / k; sum += term; }
  const top = term * (a / c) * (c / (c - a));
  return top / (sum + top);
}

/** Mean response time for M/M/c in ms. Infinity at or above saturation. */
export function mmcMeanMs(c: number, arrivalRate: number, serviceMs: number) {
  const mu = 1000 / serviceMs;
  const a = arrivalRate / mu;
  if (a >= c) return Infinity;
  return (erlangC(c, a) / (c * mu - arrivalRate)) * 1000 + serviceMs;
}

/** Simulated sweep of offered utilization, for latency-versus-utilization curves. */
export function sweep(cfg: QueueConfig, rhos: number[], opts: { horizonS?: number; seed?: number } = {}) {
  return rhos.map((rho) => {
    const arrivalRate = (rho * cfg.workers * 1000) / cfg.serviceMs;
    // Tail estimates near saturation need far longer runs: relaxation time grows like 1 ÷ (1 - ρ)².
    const horizonS = opts.horizonS ?? Math.min(900, 40 / (1 - rho));
    const s = simulate({ ...cfg, arrivalRate, timeoutMs: null, retries: 0, queueLimit: null }, { horizonS, warmupS: Math.min(60, 2 / (1 - rho)), seed: opts.seed ?? 11 });
    return { rho, p50: s.p50, p99: s.p99, mean: s.mean };
  });
}
