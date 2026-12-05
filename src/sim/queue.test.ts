import { describe, expect, it } from 'vitest';
import { defaultConfig, erlangC, mmcMeanMs, simulate, type QueueConfig } from './queue';

const cfg = (over: Partial<QueueConfig>): QueueConfig => ({ ...defaultConfig, ...over });
const near = (actual: number, expected: number, tol: number) => expect(Math.abs(actual - expected) / expected).toBeLessThan(tol);

describe('queue simulation against queueing theory', () => {
  it('M/M/1 at 50% utilization: mean 2S, p99 = ln(100)/(μ-λ)', () => {
    // S = 10 ms, λ = 50/s, μ = 100/s. Mean W = 1/(μ-λ) = 20 ms. p99 = ln(100)/50 s = 92.1 ms.
    const s = simulate(cfg({ arrivalRate: 50, serviceMs: 10 }), { horizonS: 400 });
    near(s.mean, 20, 0.06);
    near(s.p99, 92.1, 0.1);
    near(s.utilization, 0.5, 0.03);
  });

  it('M/M/1 at 90% utilization: mean 10S', () => {
    const s = simulate(cfg({ arrivalRate: 90, serviceMs: 10 }), { horizonS: 1500 });
    near(s.mean, 100, 0.12);
  });

  it('M/D/1 matches Pollaczek-Khinchine: Wq = ρS / (2(1-ρ))', () => {
    // ρ = 0.8, S = 10 ms: Wq = 8 / 0.4 = 20 ms, W = 30 ms.
    const s = simulate(cfg({ arrivalRate: 80, serviceMs: 10, dist: 'fixed' }), { horizonS: 600 });
    near(s.mean, 30, 0.08);
  });

  it('M/M/c matches Erlang C', () => {
    // c = 4, S = 20 ms, λ = 160/s, a = 3.2. Closed form below.
    const expected = mmcMeanMs(4, 160, 20);
    const s = simulate(cfg({ arrivalRate: 160, serviceMs: 20, workers: 4 }), { horizonS: 600 });
    near(s.mean, expected, 0.08);
    expect(erlangC(1, 0.5)).toBeCloseTo(0.5, 10);
  });

  it("obeys Little's Law: L = λW", () => {
    const s = simulate(cfg({ arrivalRate: 70, serviceMs: 10 }), { horizonS: 400 });
    near(s.meanInSystem, (s.throughput * s.mean) / 1000, 0.04);
  });

  it('a bounded queue sheds load instead of letting latency grow', () => {
    const unbounded = simulate(cfg({ arrivalRate: 120, serviceMs: 10 }), { horizonS: 60 });
    const bounded = simulate(cfg({ arrivalRate: 120, serviceMs: 10, queueLimit: 10 }), { horizonS: 60 });
    expect(unbounded.p99).toBeGreaterThan(5000);
    expect(bounded.p99).toBeLessThan(250);
    expect(bounded.rejectRate).toBeGreaterThan(15);
    near(bounded.throughput, 100, 0.05);
  });

  it('overload with timeouts: throughput stays high while goodput collapses', () => {
    const s = simulate(cfg({ arrivalRate: 130, serviceMs: 10, timeoutMs: 500 }), { horizonS: 60 });
    expect(s.throughput).toBeGreaterThan(95);
    expect(s.goodput).toBeLessThan(10);
  });

  it('dropping expired work restores goodput', () => {
    const s = simulate(cfg({ arrivalRate: 130, serviceMs: 10, timeoutMs: 500, dropExpired: true }), { horizonS: 60 });
    expect(s.goodput).toBeGreaterThan(80);
  });

  it('is deterministic for a seed', () => {
    const a = simulate(cfg({ arrivalRate: 60, serviceMs: 10 }), { horizonS: 20, seed: 3 });
    const b = simulate(cfg({ arrivalRate: 60, serviceMs: 10 }), { horizonS: 20, seed: 3 });
    expect(a).toEqual(b);
  });
});
