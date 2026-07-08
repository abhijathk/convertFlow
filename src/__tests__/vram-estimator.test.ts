import { describe, it, expect } from 'vitest';
import vramEstimator, { type VramResult } from '../lib/utilities/tools/vram-estimator';

function run(options: Record<string, unknown>): VramResult {
  const res = vramEstimator.run({ input: '', options });
  if (res instanceof Promise) throw new Error('expected sync result');
  expect(res.ok).toBe(true);
  return res.data as VramResult;
}

describe('vram-estimator', () => {
  it('estimates an 8B model at Q4 in the single-digit GB range', () => {
    const d = run({ modelId: 'llama-3.1-8b', quantId: 'q4_k_m', contextLen: 8192, batchSize: 1 });
    expect(d.weightsGb).toBeGreaterThan(3.5);
    expect(d.weightsGb).toBeLessThan(6);
    expect(d.inferenceTotalGb).toBeGreaterThan(d.weightsGb);
  });

  it('FP16 weights are roughly 2 bytes per param', () => {
    const d = run({ modelId: 'llama-3.1-8b', quantId: 'fp16', contextLen: 1, batchSize: 1 });
    expect(d.weightsGb).toBeGreaterThan(14);
    expect(d.weightsGb).toBeLessThan(16);
  });

  it('KV cache scales linearly with context and batch', () => {
    const base = run({ modelId: 'llama-3.1-8b', quantId: 'q4_k_m', contextLen: 4096, batchSize: 1 });
    const doubled = run({ modelId: 'llama-3.1-8b', quantId: 'q4_k_m', contextLen: 8192, batchSize: 1 });
    const batched = run({ modelId: 'llama-3.1-8b', quantId: 'q4_k_m', contextLen: 4096, batchSize: 4 });
    expect(doubled.kvCacheGb).toBeCloseTo(base.kvCacheGb * 2, 5);
    expect(batched.kvCacheGb).toBeCloseTo(base.kvCacheGb * 4, 5);
  });

  it('FP8 KV cache halves the cache size', () => {
    const fp16 = run({ modelId: 'llama-3.1-8b', quantId: 'q4_k_m', contextLen: 8192, batchSize: 1, kvCacheFp8: false });
    const fp8 = run({ modelId: 'llama-3.1-8b', quantId: 'q4_k_m', contextLen: 8192, batchSize: 1, kvCacheFp8: true });
    expect(fp8.kvCacheGb).toBeCloseTo(fp16.kvCacheGb / 2, 5);
  });

  it('training tiers are ordered QLoRA < LoRA < full FT', () => {
    const d = run({ modelId: 'llama-3.1-8b', quantId: 'fp16', contextLen: 2048, batchSize: 1 });
    expect(d.training.qloraGb).toBeLessThan(d.training.loraGb);
    expect(d.training.loraGb).toBeLessThan(d.training.fullFtGb);
  });

  it('custom model uses the provided parameter count', () => {
    const d = run({ modelId: 'custom', customParamsB: 20, quantId: 'fp16', contextLen: 2048, batchSize: 1 });
    expect(d.paramsB).toBe(20);
    expect(d.weightsGb).toBeGreaterThan(35);
    expect(d.kvCacheGb).toBeGreaterThan(0);
  });

  it('gpu fit table marks small cards as too small for 70B fp16', () => {
    const d = run({ modelId: 'llama-3.3-70b', quantId: 'fp16', contextLen: 8192, batchSize: 1 });
    const small = d.gpuFit.find(g => g.gb === 24);
    const big = d.gpuFit.find(g => g.gb === 128);
    expect(small?.fits).toBe(false);
    expect(big?.fits).toBe(false); // 70B fp16 ≈ 140GB+ — doesn't fit 128GB either
  });
});
