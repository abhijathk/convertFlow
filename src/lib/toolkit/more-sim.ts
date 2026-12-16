// Load and protocol simulators. Everything runs as arithmetic or a seeded simulation in the browser: no traffic is ever sent.
import { ToolError } from './define';
import { rng } from './more-data';

// ── Queueing theory (M/M/c) ──
export function erlangB(c: number, a: number): number { let b = 1; for (let k = 1; k <= c; k++) b = (a * b) / (k + a * b); return b; }
export function erlangC(c: number, a: number): number { if (a >= c) return 1; const b = erlangB(c, a); return b / (1 - (a / c) * (1 - b)); }
export interface Mmc { rho: number; pWait: number; wq: number; w: number; lq: number; l: number; stable: boolean; pctWaitOver: (t: number) => number }
/** λ arrivals per second, mean service time 1/μ, c servers. */
export function mmc(lambda: number, serviceSec: number, c: number): Mmc {
  if (!(lambda > 0) || !(serviceSec > 0)) throw new ToolError('Arrival rate and service time must be greater than zero.');
  if (!Number.isInteger(c) || c < 1 || c > 100000) throw new ToolError('Servers must be a whole number of at least 1.');
  const mu = 1 / serviceSec, a = lambda / mu, rho = a / c;
  if (rho >= 1) return { rho, pWait: 1, wq: Infinity, w: Infinity, lq: Infinity, l: Infinity, stable: false, pctWaitOver: () => 1 };
  const pw = erlangC(c, a), wq = pw / (c * mu - lambda);
  return { rho, pWait: pw, wq, w: wq + serviceSec, lq: lambda * wq, l: lambda * (wq + serviceSec), stable: true, pctWaitOver: (t) => pw * Math.exp(-(c * mu - lambda) * t) };
}
export function serversNeeded(lambda: number, serviceSec: number, targetWaitSec: number, pctTarget: number): number {
  for (let c = Math.max(1, Math.ceil(lambda * serviceSec) + (lambda * serviceSec === Math.floor(lambda * serviceSec) ? 1 : 0)); c < 100000; c++) {
    const m = mmc(lambda, serviceSec, c);
    if (m.stable && m.pctWaitOver(targetWaitSec) <= 1 - pctTarget / 100) return c;
  }
  throw new ToolError('No reasonable number of servers meets that target.');
}

// ── Discrete-event simulation of a service ──
export interface SimOpts { lambda: number; serviceSec: number; servers: number; n: number; seed: number; dist: 'exp' | 'const'; queueLimit: number; timeoutSec: number }
export interface SimResult { served: number; rejected: number; timedOut: number; utilisation: number; mean: number; p50: number; p95: number; p99: number; max: number; meanWait: number; maxQueue: number }
export const pct = (sorted: number[], p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))] : 0);
export function simulateService(o: SimOpts): SimResult {
  if (!(o.lambda > 0 && o.serviceSec > 0)) throw new ToolError('Arrival rate and service time must be greater than zero.');
  if (!Number.isInteger(o.servers) || o.servers < 1) throw new ToolError('Servers must be a whole number of at least 1.');
  if (!(o.n >= 100 && o.n <= 2_000_000)) throw new ToolError('Simulate between 100 and 2,000,000 requests.');
  const r = rng(o.seed), exp = (mean: number) => -mean * Math.log(1 - r());
  const free = new Array<number>(o.servers).fill(0), starts: number[] = [], lat: number[] = [], waits: number[] = [];
  let t = 0, head = 0, rejected = 0, timedOut = 0, busy = 0, maxQ = 0, end = 0;
  for (let i = 0; i < o.n; i++) {
    t += exp(1 / o.lambda);
    while (head < starts.length && starts[head] <= t) head++;
    const waiting = starts.length - head;
    if (o.queueLimit > 0 && waiting >= o.queueLimit) { rejected++; continue; }
    let k = 0; for (let j = 1; j < free.length; j++) if (free[j] < free[k]) k = j;
    const start = Math.max(t, free[k]), wait = start - t;
    if (o.timeoutSec > 0 && wait > o.timeoutSec) { timedOut++; continue; }
    const svc = o.dist === 'exp' ? exp(o.serviceSec) : o.serviceSec, done = start + svc;
    free[k] = done; starts.push(start); busy += svc; end = Math.max(end, done); waits.push(wait); lat.push(done - t);
    maxQ = Math.max(maxQ, waiting + (start > t ? 1 : 0));
  }
  const s = [...lat].sort((a, b) => a - b), span = Math.max(end, t) || 1;
  return { served: lat.length, rejected, timedOut, utilisation: busy / (span * o.servers), mean: lat.reduce((a, b) => a + b, 0) / (lat.length || 1), p50: pct(s, 50), p95: pct(s, 95), p99: pct(s, 99), max: s[s.length - 1] ?? 0, meanWait: waits.reduce((a, b) => a + b, 0) / (waits.length || 1), maxQueue: maxQ };
}

// ── Rate limiters ──
export type Limiter = 'token' | 'leaky' | 'fixed' | 'sliding';
export interface LimitResult { allowed: boolean[]; allowedCount: number; rejectedCount: number }
/** `times` are request times in seconds, ascending. rate = requests per second, burst = bucket size / window limit. */
export function simulateLimiter(kind: Limiter, rate: number, burst: number, times: number[]): LimitResult {
  if (!(rate > 0) || !(burst >= 1)) throw new ToolError('Rate must be above zero and burst at least 1.');
  const allowed: boolean[] = [];
  let tokens = burst, last = 0, level = 0, win = -1, count = 0, log: number[] = [];
  const windowSec = burst / rate;
  for (const t of times) {
    let ok = false;
    if (kind === 'token') { tokens = Math.min(burst, tokens + (t - last) * rate); last = t; if (tokens >= 1) { tokens -= 1; ok = true; } }
    else if (kind === 'leaky') { level = Math.max(0, level - (t - last) * rate); last = t; if (level + 1 <= burst) { level += 1; ok = true; } }
    else if (kind === 'fixed') { const w = Math.floor(t / windowSec); if (w !== win) { win = w; count = 0; } if (count < burst) { count++; ok = true; } }
    else { log = log.filter((x) => x > t - windowSec); if (log.length < burst) { log.push(t); ok = true; } }
    allowed.push(ok);
  }
  const a = allowed.filter(Boolean).length;
  return { allowed, allowedCount: a, rejectedCount: allowed.length - a };
}
export function arrivals(pattern: 'poisson' | 'burst' | 'steady', rate: number, seconds: number, seed: number): number[] {
  if (!(rate > 0 && seconds > 0)) throw new ToolError('Rate and duration must be greater than zero.');
  if (rate * seconds > 500000) throw new ToolError('That is more than 500,000 requests; reduce the rate or duration.');
  const out: number[] = [], r = rng(seed);
  if (pattern === 'steady') for (let i = 1; i <= Math.floor(rate * seconds + 1e-9); i++) out.push(i / rate);
  else if (pattern === 'poisson') for (let t = -Math.log(1 - r()) / rate; t <= seconds; t += -Math.log(1 - r()) / rate) out.push(t);
  else for (let s = 0; s < seconds; s += 5) for (let k = 0; k < rate * 5 && s + 0.001 * k < seconds; k++) out.push(s + 0.001 * k); // everything for 5 s arrives in the first moments
  return out;
}

// ── Load balancing ──
export type Balancer = 'round-robin' | 'random' | 'least-connections' | 'weighted' | 'hash';
export function simulateBalancer(kind: Balancer, weights: number[], n: number, lambda: number, serviceSec: number, seed: number) {
  if (weights.length < 1 || weights.some((w) => !(w > 0))) throw new ToolError('Give each server a weight above zero, for example 1 1 1 2.');
  if (!(n >= 100 && n <= 1_000_000) || !(lambda > 0) || !(serviceSec > 0)) throw new ToolError('Requests must be 100–1,000,000, and rate and service time above zero.');
  const k = weights.length, r = rng(seed), counts = new Array(k).fill(0), busyUntil: number[][] = Array.from({ length: k }, () => []), work = new Array(k).fill(0), wtotal = weights.reduce((a, b) => a + b, 0), cw = new Array(k).fill(0);
  let t = 0, rr = 0, peak = 0;
  for (let i = 0; i < n; i++) {
    t += -Math.log(1 - r()) / lambda;
    const svc = -serviceSec * Math.log(1 - r());
    for (const q of busyUntil) while (q.length && q[0] <= t) q.shift();
    let s = 0;
    if (kind === 'round-robin') s = rr++ % k;
    else if (kind === 'random') s = Math.floor(r() * k);
    else if (kind === 'hash') s = Math.floor(r() * 4294967296) % k;
    else if (kind === 'least-connections') { const load = (j: number) => busyUntil[j].length / weights[j]; s = rr % k; for (let d = 1; d < k; d++) { const j = (rr + d) % k; if (load(j) < load(s)) s = j; } rr++; } // ties rotate, as real balancers do
    else { for (let j = 0; j < k; j++) cw[j] += weights[j]; s = cw.indexOf(Math.max(...cw)); cw[s] -= wtotal; } // smooth weighted round robin
    counts[s]++; work[s] += svc;
    const q = busyUntil[s]; q.push(t + svc); q.sort((a, b) => a - b);
    peak = Math.max(peak, ...busyUntil.map((x) => x.length));
  }
  const share = counts.map((c) => c / n), ideal = weights.map((w) => w / wtotal);
  return { counts, share, ideal, work, imbalance: Math.max(...share.map((s, i) => s / ideal[i])) / Math.min(...share.map((s, i) => s / ideal[i])), peakConcurrent: peak };
}
/** Share of keys that move when a server is added, with plain modulo hashing and with a consistent-hash ring. */
export function remapShare(servers: number, vnodes: number, keys = 20000) {
  if (!Number.isInteger(servers) || servers < 2 || servers > 200) throw new ToolError('Use 2 to 200 servers.');
  const h = (x: string) => { let a = 2166136261; for (let i = 0; i < x.length; i++) { a ^= x.charCodeAt(i); a = Math.imul(a, 16777619); } a ^= a >>> 15; a = Math.imul(a, 2246822519); a ^= a >>> 13; return a >>> 0; };
  const ring = (n: number) => { const pts: [number, number][] = []; for (let s = 0; s < n; s++) for (let v = 0; v < vnodes; v++) pts.push([h(`srv${s}#${v}`), s]); return pts.sort((a, b) => a[0] - b[0]); };
  const pick = (pts: [number, number][], key: number) => { let lo = 0, hi = pts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (pts[m][0] < key) lo = m + 1; else hi = m; } return pts[lo % pts.length][1]; };
  const a = ring(servers), b = ring(servers + 1);
  let modMoved = 0, ringMoved = 0;
  for (let i = 0; i < keys; i++) { const k = h(`key${i}`); if (k % servers !== k % (servers + 1)) modMoved++; if (pick(a, k) !== pick(b, k)) ringMoved++; }
  return { modulo: modMoved / keys, ring: ringMoved / keys, ideal: 1 / (servers + 1) };
}

// ── TCP congestion control ──
export interface CwndStep { rtt: number; cwnd: number; ssthresh: number; event: string }
/** Simulates a window in segments per round trip. `lossAt` lists the round trips where a loss is detected. */
export function tcpCongestion(variant: 'tahoe' | 'reno', rounds: number, lossAt: number[], ssthresh0 = 64, timeoutAt: number[] = []): CwndStep[] {
  if (!(rounds >= 1 && rounds <= 1000)) throw new ToolError('Simulate 1 to 1000 round trips.');
  const out: CwndStep[] = []; let cwnd = 1, ss = ssthresh0;
  for (let t = 0; t < rounds; t++) {
    let ev = cwnd < ss ? 'slow start' : 'congestion avoidance';
    out.push({ rtt: t, cwnd, ssthresh: ss, event: ev });
    if (timeoutAt.includes(t)) { ss = Math.max(2, Math.floor(cwnd / 2)); cwnd = 1; out[out.length - 1].event = 'timeout → restart'; continue; }
    if (lossAt.includes(t)) {
      ss = Math.max(2, Math.floor(cwnd / 2));
      cwnd = variant === 'reno' ? ss : 1;
      out[out.length - 1].event = variant === 'reno' ? 'triple duplicate ACK → halve' : 'loss → restart';
      continue;
    }
    cwnd = cwnd < ss ? Math.min(cwnd * 2, ss) : cwnd + 1;
  }
  return out;
}
export const bdpBytes = (mbit: number, rttMs: number) => (mbit * 1e6 * (rttMs / 1000)) / 8;
/** Mathis et al. steady-state TCP throughput in Mbit/s: MSS/RTT · 1.22/√p. */
export function mathis(mss: number, rttMs: number, loss: number): number {
  if (!(loss > 0 && loss < 1) || !(rttMs > 0) || !(mss > 0)) throw new ToolError('Loss must be between 0 and 1 (for example 0.01 = 1%), and RTT and segment size above zero.');
  return ((mss * 8) / (rttMs / 1000)) * (Math.sqrt(1.5) / Math.sqrt(loss)) / 1e6;
}

// ── Retry back-off ──
export type Jitter = 'none' | 'full' | 'equal' | 'decorrelated';
export function backoffSchedule(kind: Jitter, base: number, cap: number, attempts: number, seed: number): number[] {
  if (!(base > 0 && cap >= base) || !(attempts >= 1 && attempts <= 50)) throw new ToolError('Base delay must be above zero, the cap at least the base, and attempts 1 to 50.');
  const r = rng(seed), out: number[] = []; let prev = base;
  for (let i = 0; i < attempts; i++) {
    const exp = Math.min(cap, base * 2 ** i);
    const d = kind === 'none' ? exp : kind === 'full' ? r() * exp : kind === 'equal' ? exp / 2 + (r() * exp) / 2 : Math.min(cap, base + r() * (prev * 3 - base));
    out.push(d); prev = d;
  }
  return out;
}
/** How many clients retry in each time slice when `clients` all fail at once. */
export function retryStorm(kind: Jitter, clients: number, base: number, cap: number, attempts: number, slice: number, seed: number) {
  const buckets = new Map<number, number>();
  for (let c = 0; c < clients; c++) { let t = 0; backoffSchedule(kind, base, cap, attempts, seed + c).forEach((d) => { t += d; const b = Math.floor(t / slice); buckets.set(b, (buckets.get(b) ?? 0) + 1); }); }
  return { peak: Math.max(...buckets.values()), slices: buckets.size };
}

// ── Cache ──
export type Evict = 'lru' | 'fifo' | 'lfu';
export function simulateCache(kind: Evict, size: number, keys: number, requests: number, skew: number, seed: number) {
  if (!Number.isInteger(size) || size < 1 || !Number.isInteger(keys) || keys < size) throw new ToolError('The cache must hold at least 1 item and the key space must be at least as large as the cache.');
  const r = rng(seed), w = Array.from({ length: keys }, (_, i) => 1 / (i + 1) ** skew), total = w.reduce((a, b) => a + b, 0), cdf: number[] = []; let acc = 0;
  for (const x of w) cdf.push((acc += x / total));
  const draw = () => { const u = r(); let lo = 0, hi = keys - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < u) lo = m + 1; else hi = m; } return lo; };
  const map = new Map<number, number>(); let hits = 0;
  for (let i = 0; i < requests; i++) {
    const k = draw();
    if (map.has(k)) { hits++; if (kind === 'lru') { map.delete(k); map.set(k, 1); } else if (kind === 'lfu') map.set(k, map.get(k)! + 1); continue; }
    if (map.size >= size) { if (kind === 'lfu') { let vk = -1, vf = Infinity; for (const [kk, f] of map) if (f < vf) { vf = f; vk = kk; } map.delete(vk); } else map.delete(map.keys().next().value as number); }
    map.set(k, 1);
  }
  return { hitRate: hits / requests, hits, misses: requests - hits };
}
