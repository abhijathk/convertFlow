import { describe, expect, it } from 'vitest';
import { arrivals, backoffSchedule, bdpBytes, erlangB, erlangC, mathis, mmc, remapShare, retryStorm, serversNeeded, simulateBalancer, simulateCache, simulateLimiter, simulateService, tcpCongestion } from '../lib/toolkit/more-sim';

describe('queueing theory', () => {
  it('Erlang B and C match reference values', () => {
    expect(erlangB(1, 1)).toBeCloseTo(0.5, 12);
    expect(erlangB(2, 1)).toBeCloseTo(0.2, 12);
    expect(erlangB(10, 5)).toBeCloseTo(0.0183846, 6);
    expect(erlangB(12, 10)).toBeCloseTo(0.1197392, 6);
    expect(erlangC(12, 10)).toBeCloseTo(0.4493882, 6);
    expect(erlangC(2, 1.5)).toBeCloseTo(0.6428571, 6);
    expect(erlangC(2, 3)).toBe(1);
  });
  it('M/M/1 reduces to the textbook formulas', () => {
    const m = mmc(8, 0.1, 1);
    expect(m.rho).toBeCloseTo(0.8, 12);
    expect(m.wq).toBeCloseTo(0.4, 12);
    expect(m.w).toBeCloseTo(0.5, 12);
    expect(m.l).toBeCloseTo(4, 12);
    expect(m.l).toBeCloseTo(8 * m.w, 12);
    expect(m.pctWaitOver(0.4)).toBeCloseTo(0.8 * Math.exp(-2 * 0.4), 12);
  });
  it('flags overload and sizes servers', () => {
    expect(mmc(20, 0.1, 2).stable).toBe(false);
    expect(serversNeeded(100, 0.1, 0.05, 99)).toBeGreaterThanOrEqual(11);
    const c = serversNeeded(100, 0.1, 0.05, 99);
    expect(mmc(100, 0.1, c).pctWaitOver(0.05)).toBeLessThanOrEqual(0.01);
    expect(mmc(100, 0.1, c - 1).pctWaitOver(0.05)).toBeGreaterThan(0.01);
    expect(() => mmc(0, 1, 1)).toThrow(/greater than zero/);
    expect(() => mmc(1, 1, 0)).toThrow(/at least 1/);
  });
});
describe('service simulation', () => {
  it('agrees with M/M/c theory', () => {
    const sim = simulateService({ lambda: 8, serviceSec: 0.1, servers: 1, n: 300000, seed: 7, dist: 'exp', queueLimit: 0, timeoutSec: 0 }), th = mmc(8, 0.1, 1);
    expect(sim.mean).toBeGreaterThan(th.w * 0.93);
    expect(sim.mean).toBeLessThan(th.w * 1.07);
    expect(sim.utilisation).toBeGreaterThan(0.77);
    expect(sim.utilisation).toBeLessThan(0.83);
    const c3 = simulateService({ lambda: 25, serviceSec: 0.1, servers: 3, n: 300000, seed: 3, dist: 'exp', queueLimit: 0, timeoutSec: 0 }), t3 = mmc(25, 0.1, 3);
    expect(c3.meanWait).toBeGreaterThan(t3.wq * 0.9);
    expect(c3.meanWait).toBeLessThan(t3.wq * 1.1);
  });
  it('is repeatable, and limits and timeouts shed load', () => {
    const o = { lambda: 20, serviceSec: 0.1, servers: 1, n: 5000, seed: 1, dist: 'exp' as const, queueLimit: 0, timeoutSec: 0 };
    expect(simulateService(o)).toEqual(simulateService(o));
    const lim = simulateService({ ...o, queueLimit: 5 });
    expect(lim.rejected).toBeGreaterThan(1000);
    expect(lim.maxQueue).toBeLessThanOrEqual(6);
    expect(lim.served + lim.rejected).toBe(5000);
    expect(simulateService({ ...o, timeoutSec: 0.5 }).timedOut).toBeGreaterThan(0);
    const det = simulateService({ ...o, lambda: 5, dist: 'const', n: 2000 });
    expect(det.p50).toBeGreaterThanOrEqual(0.1);
    expect(() => simulateService({ ...o, n: 5 })).toThrow(/100 and 2,000,000/);
    expect(() => simulateService({ ...o, servers: 0 })).toThrow(/at least 1/);
  });
});
describe('rate limiters', () => {
  it('token bucket allows the burst, then the refill rate', () => {
    const t0 = Array(20).fill(0);
    expect(simulateLimiter('token', 5, 10, t0).allowedCount).toBe(10);
    expect(simulateLimiter('token', 5, 10, [...t0, ...Array(8).fill(1)]).allowedCount).toBe(15);
    expect(simulateLimiter('token', 5, 10, [0, 0.1, 0.2]).allowedCount).toBe(3);
  });
  it('leaky bucket, fixed and sliding windows behave as defined', () => {
    expect(simulateLimiter('leaky', 2, 4, [0, 0, 0, 0, 0, 0]).allowedCount).toBe(4);
    expect(simulateLimiter('leaky', 2, 4, [0, 0, 0, 0, 1, 1, 1]).allowedCount).toBe(6);
    // fixed window of 2 s, limit 4: a burst at the end of one window and the start of the next lets 8 through
    const edge = [1.9, 1.9, 1.9, 1.9, 2.0, 2.0, 2.0, 2.0];
    expect(simulateLimiter('fixed', 2, 4, edge).allowedCount).toBe(8);
    expect(simulateLimiter('sliding', 2, 4, edge).allowedCount).toBe(4);
    expect(() => simulateLimiter('token', 0, 1, [])).toThrow(/Rate must be/);
  });
  it('generates arrivals', () => {
    expect(arrivals('steady', 10, 2, 1)).toHaveLength(20);
    const p = arrivals('poisson', 100, 10, 5);
    expect(p.length).toBeGreaterThan(900);
    expect(p.length).toBeLessThan(1100);
    expect(arrivals('burst', 10, 10, 1).length).toBeGreaterThan(90);
    expect(() => arrivals('steady', 1e6, 10, 1)).toThrow(/500,000/);
  });
});
describe('load balancing', () => {
  it('round robin is even, weights are honoured', () => {
    const rr = simulateBalancer('round-robin', [1, 1, 1], 3000, 100, 0.05, 1);
    expect(rr.counts).toEqual([1000, 1000, 1000]);
    const w = simulateBalancer('weighted', [1, 1, 2], 4000, 100, 0.05, 1);
    expect(w.counts).toEqual([1000, 1000, 2000]);
    const lc = simulateBalancer('least-connections', [1, 1, 1], 20000, 100, 0.05, 2);
    const rnd = simulateBalancer('random', [1, 1, 1], 20000, 100, 0.05, 2);
    expect(lc.imbalance).toBeLessThan(1.1);
    expect(rnd.imbalance).toBeLessThan(1.15);
    expect(() => simulateBalancer('random', [1, 0], 1000, 1, 1, 1)).toThrow(/weight/);
  });
  it('consistent hashing moves far fewer keys than modulo', () => {
    const r = remapShare(4, 200);
    expect(r.modulo).toBeGreaterThan(0.7);
    expect(r.ring).toBeLessThan(0.3);
    expect(r.ring).toBeGreaterThan(0.1);
    expect(r.ideal).toBeCloseTo(0.2, 12);
    expect(() => remapShare(1, 10)).toThrow(/2 to 200/);
  });
});
describe('TCP congestion control', () => {
  it('doubles in slow start, then grows by one', () => {
    const s = tcpCongestion('reno', 12, [], 16);
    expect(s.slice(0, 6).map((x) => x.cwnd)).toEqual([1, 2, 4, 8, 16, 17]);
    expect(s[4].event).toBe('congestion avoidance');
  });
  it('loss handling', () => {
    const reno = tcpCongestion('reno', 12, [5], 64), tahoe = tcpCongestion('tahoe', 12, [5], 64);
    expect(reno[5].cwnd).toBe(32);
    expect(reno[6].cwnd).toBe(16);
    expect(reno[6].ssthresh).toBe(16);
    expect(tahoe[6].cwnd).toBe(1);
    expect(tahoe[6].ssthresh).toBe(16);
    expect(tcpCongestion('reno', 10, [], 64, [4])[5].cwnd).toBe(1);
    expect(() => tcpCongestion('reno', 0, [])).toThrow(/1 to 1000/);
  });
  it('bandwidth-delay product and Mathis throughput', () => {
    expect(bdpBytes(100, 50)).toBeCloseTo(625000, 6);
    expect(mathis(1460, 100, 0.01)).toBeCloseTo(((1460 * 8) / 0.1) * (1.224745 / 0.1) / 1e6, 3);
    expect(mathis(1460, 100, 0.0001)).toBeCloseTo(mathis(1460, 100, 0.01) * 10, 6);
    expect(() => mathis(1460, 100, 0)).toThrow(/Loss must be/);
  });
});
describe('retries and caches', () => {
  it('back-off schedules', () => {
    expect(backoffSchedule('none', 100, 1000, 6, 1)).toEqual([100, 200, 400, 800, 1000, 1000]);
    const full = backoffSchedule('full', 100, 1000, 6, 1);
    full.forEach((d, i) => { expect(d).toBeGreaterThanOrEqual(0); expect(d).toBeLessThanOrEqual(Math.min(1000, 100 * 2 ** i)); });
    backoffSchedule('equal', 100, 1000, 6, 1).forEach((d, i) => expect(d).toBeGreaterThanOrEqual(Math.min(1000, 100 * 2 ** i) / 2));
    backoffSchedule('decorrelated', 100, 1000, 20, 1).forEach((d) => { expect(d).toBeGreaterThanOrEqual(100); expect(d).toBeLessThanOrEqual(1000); });
    expect(() => backoffSchedule('none', 100, 50, 3, 1)).toThrow(/cap at least/);
  });
  it('jitter spreads a retry storm', () => {
    const plain = retryStorm('none', 500, 100, 5000, 5, 10, 1), jit = retryStorm('full', 500, 100, 5000, 5, 10, 1);
    expect(plain.peak).toBe(500);
    expect(jit.peak).toBeLessThan(plain.peak / 2);
  });
  it('cache hit rates follow the policy', () => {
    const lru = simulateCache('lru', 100, 1000, 50000, 1, 1), fifo = simulateCache('fifo', 100, 1000, 50000, 1, 1), lfu = simulateCache('lfu', 100, 1000, 50000, 1, 1);
    expect(lru.hitRate).toBeGreaterThan(fifo.hitRate - 0.01);
    expect(lfu.hitRate).toBeGreaterThan(lru.hitRate - 0.01);
    expect(lru.hits + lru.misses).toBe(50000);
    expect(simulateCache('lru', 1000, 1000, 200000, 1, 1).hitRate).toBeGreaterThan(0.99);
    expect(simulateCache('lru', 100, 1000, 20000, 0, 1).hitRate).toBeCloseTo(0.1, 1);
    expect(() => simulateCache('lru', 10, 5, 10, 1, 1)).toThrow(/at least as large/);
  });
});
