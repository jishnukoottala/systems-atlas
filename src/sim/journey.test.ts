import { describe, expect, it } from 'vitest';
import { defaultJourney, journey, propagationMs, queueWaitMs, rttMs, transmissionMs } from './journey';

describe('request journey uses the Latency lesson formulas', () => {
  it('lesson example: 5,600 km × 1.4 ÷ 200 = 39.2 ms one way, 78.4 ms round trip', () => {
    expect(propagationMs(5600, 1.4)).toBeCloseTo(39.2, 6);
    expect(rttMs(5600, 1.4)).toBeCloseTo(78.4, 6);
  });

  it('lesson example: a new TLS 1.3 connection takes 3 RTT to first byte (235 ms), a reused one 1 RTT', () => {
    const base = { ...defaultJourney, distanceKm: 5600, calls: 1, utilization: 0, serviceMs: 0, deps: 0, responseKB: 0 };
    expect(journey({ ...base, reuse: false }).totalMs).toBeCloseTo(235.2, 6);
    expect(journey({ ...base, reuse: true }).totalMs).toBeCloseTo(78.4, 6);
  });

  it('lesson example: M/D/1 at 90% with 10 ms service waits 45 ms; M/M/1 waits twice that', () => {
    expect(queueWaitMs(0.9, 10, false)).toBeCloseTo(45, 6);
    expect(queueWaitMs(0.9, 10, true)).toBeCloseTo(90, 6);
  });

  it('lesson table: 1 MB at 100 Mbit/s takes 80 ms to transmit', () => {
    expect(transmissionMs(1_000_000, 100)).toBeCloseTo(80, 6);
  });

  it('lesson scenario: Sydney to Virginia, 15,700 km, is about 220 ms per round trip', () => {
    expect(rttMs(15700, 1.4)).toBeCloseTo(219.8, 1);
  });

  it('parallel dependencies cost the slowest one, sequential ones add up', () => {
    const seq = journey({ ...defaultJourney, deps: 4, depMs: 10, parallelDeps: false });
    const par = journey({ ...defaultJourney, deps: 4, depMs: 10, parallelDeps: true });
    expect(seq.byState['Awaiting dependency']).toBe(40);
    expect(par.byState['Awaiting dependency']).toBe(10);
  });

  it('segments tile the timeline and sum to the total', () => {
    const j = journey({ ...defaultJourney, reuse: false, calls: 3, distanceKm: 4000 });
    let t = 0;
    for (const s of j.segments) { expect(s.start).toBeCloseTo(t, 9); t += s.ms; }
    expect(j.totalMs).toBeCloseTo(t, 9);
  });

  it('reports the state a request is in when the deadline passes', () => {
    const j = journey({ ...defaultJourney, distanceKm: 15700, reuse: false, calls: 8, deadlineMs: 1000 });
    expect(j.totalMs).toBeGreaterThan(1000);
    expect(j.timedOutIn).not.toBeNull();
    expect(j.timedOutIn!.at).toBe(1000);
  });
});
