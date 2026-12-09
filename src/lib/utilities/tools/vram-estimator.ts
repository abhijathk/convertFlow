import type { UtilityToolModule, UtilityPayload, UtilityResult } from '../types';

// ── Architecture presets ─────────────────────────────────────────────────────
// layers/kvHeads/headDim drive the KV-cache size; paramsB drives weight size.

export interface ModelArch {
  id: string;
  name: string;
  paramsB: number;
  layers: number;
  kvHeads: number;
  headDim: number;
}

export const MODEL_ARCHS: ModelArch[] = [
  { id: 'llama-3.2-1b',   name: 'Llama 3.2 1B',    paramsB: 1.24,  layers: 16,  kvHeads: 8,  headDim: 64  },
  { id: 'llama-3.2-3b',   name: 'Llama 3.2 3B',    paramsB: 3.21,  layers: 28,  kvHeads: 8,  headDim: 128 },
  { id: 'llama-3.1-8b',   name: 'Llama 3.1 8B',    paramsB: 8.03,  layers: 32,  kvHeads: 8,  headDim: 128 },
  { id: 'llama-3.3-70b',  name: 'Llama 3.3 70B',   paramsB: 70.6,  layers: 80,  kvHeads: 8,  headDim: 128 },
  { id: 'llama-3.1-405b', name: 'Llama 3.1 405B',  paramsB: 405.9, layers: 126, kvHeads: 8,  headDim: 128 },
  { id: 'mistral-7b',     name: 'Mistral 7B',      paramsB: 7.25,  layers: 32,  kvHeads: 8,  headDim: 128 },
  { id: 'mixtral-8x7b',   name: 'Mixtral 8x7B',    paramsB: 46.7,  layers: 32,  kvHeads: 8,  headDim: 128 },
  { id: 'qwen-2.5-7b',    name: 'Qwen 2.5 7B',     paramsB: 7.62,  layers: 28,  kvHeads: 4,  headDim: 128 },
  { id: 'qwen-2.5-14b',   name: 'Qwen 2.5 14B',    paramsB: 14.8,  layers: 48,  kvHeads: 8,  headDim: 128 },
  { id: 'qwen-2.5-32b',   name: 'Qwen 2.5 32B',    paramsB: 32.8,  layers: 64,  kvHeads: 8,  headDim: 128 },
  { id: 'qwen-2.5-72b',   name: 'Qwen 2.5 72B',    paramsB: 72.7,  layers: 80,  kvHeads: 8,  headDim: 128 },
  { id: 'gemma-2-9b',     name: 'Gemma 2 9B',      paramsB: 9.24,  layers: 42,  kvHeads: 8,  headDim: 256 },
  { id: 'gemma-2-27b',    name: 'Gemma 2 27B',     paramsB: 27.2,  layers: 46,  kvHeads: 16, headDim: 128 },
  { id: 'phi-4',          name: 'Phi-4 14B',       paramsB: 14.7,  layers: 40,  kvHeads: 10, headDim: 128 },
  // Newer open-weight models. Mixture-of-experts models list TOTAL parameters: every expert must sit in memory.
  { id: 'qwen3-8b',          name: 'Qwen3 8B',                 paramsB: 8.2,   layers: 36, kvHeads: 8,  headDim: 128 },
  { id: 'qwen3-14b',         name: 'Qwen3 14B',                paramsB: 14.8,  layers: 40, kvHeads: 8,  headDim: 128 },
  { id: 'qwen3-32b',         name: 'Qwen3 32B',                paramsB: 32.8,  layers: 64, kvHeads: 8,  headDim: 128 },
  { id: 'qwen3-30b-a3b',     name: 'Qwen3 30B-A3B (MoE)',      paramsB: 30.5,  layers: 48, kvHeads: 4,  headDim: 128 },
  { id: 'qwen3-235b-a22b',   name: 'Qwen3 235B-A22B (MoE)',    paramsB: 235,   layers: 94, kvHeads: 4,  headDim: 128 },
  { id: 'gemma-3-4b',        name: 'Gemma 3 4B',               paramsB: 4.3,   layers: 34, kvHeads: 4,  headDim: 256 },
  { id: 'gemma-3-12b',       name: 'Gemma 3 12B',              paramsB: 12.2,  layers: 48, kvHeads: 8,  headDim: 256 },
  { id: 'gemma-3-27b',       name: 'Gemma 3 27B',              paramsB: 27.4,  layers: 62, kvHeads: 16, headDim: 128 },
  { id: 'mistral-small-3.1', name: 'Mistral Small 3.1 24B',    paramsB: 24,    layers: 40, kvHeads: 8,  headDim: 128 },
  { id: 'llama-4-scout',     name: 'Llama 4 Scout (MoE)',      paramsB: 109,   layers: 48, kvHeads: 8,  headDim: 128 },
  { id: 'llama-4-maverick',  name: 'Llama 4 Maverick (MoE)',   paramsB: 400,   layers: 48, kvHeads: 8,  headDim: 128 },
  { id: 'gpt-oss-20b',       name: 'gpt-oss 20B (MoE)',        paramsB: 21,    layers: 24, kvHeads: 8,  headDim: 64  },
  { id: 'gpt-oss-120b',      name: 'gpt-oss 120B (MoE)',       paramsB: 117,   layers: 36, kvHeads: 8,  headDim: 64  },
  { id: 'custom',         name: 'Custom (params only)', paramsB: 8, layers: 0,  kvHeads: 0,  headDim: 0   },
];

// ── Quantization: effective bits per weight (GGUF-style, incl. overhead) ────

export const QUANTS: { id: string; name: string; bitsPerWeight: number }[] = [
  { id: 'fp32',   name: 'FP32',            bitsPerWeight: 32   },
  { id: 'fp16',   name: 'FP16 / BF16',     bitsPerWeight: 16   },
  { id: 'q8',     name: 'INT8 / Q8_0',     bitsPerWeight: 8.5  },
  { id: 'q6_k',   name: 'Q6_K',            bitsPerWeight: 6.6  },
  { id: 'q5_k_m', name: 'Q5_K_M',          bitsPerWeight: 5.7  },
  { id: 'q4_k_m', name: 'Q4_K_M / 4-bit',  bitsPerWeight: 4.85 },
  { id: 'q3_k_m', name: 'Q3_K_M',          bitsPerWeight: 3.9  },
  { id: 'q2_k',   name: 'Q2_K',            bitsPerWeight: 3.35 },
];

export const GPUS: { name: string; gb: number }[] = [
  { name: 'RTX 3060 12GB',        gb: 12  },
  { name: 'RTX 4060 Ti 16GB',     gb: 16  },
  { name: 'RTX 3090 / 4090 24GB', gb: 24  },
  { name: 'RTX 5090 32GB',        gb: 32  },
  { name: 'A100 40GB',            gb: 40  },
  { name: 'A100 / H100 80GB',     gb: 80  },
  { name: 'Mac unified 36GB',     gb: 36  },
  { name: 'Mac unified 64GB',     gb: 64  },
  { name: 'Mac unified 128GB',    gb: 128 },
  { name: 'L40S 48GB',            gb: 48  },
  { name: 'RTX PRO 6000 96GB',    gb: 96  },
  { name: 'H200 141GB',           gb: 141 },
  { name: 'B200 192GB',           gb: 192 },
];

export interface VramOptions {
  modelId: string;
  customParamsB?: number;
  quantId: string;
  contextLen: number;
  batchSize: number;
  kvCacheFp8: boolean;
}

export interface VramResult {
  model: string;
  paramsB: number;
  quant: string;
  weightsGb: number;
  kvCacheGb: number;
  overheadGb: number;
  inferenceTotalGb: number;
  contextLen: number;
  batchSize: number;
  kvNote: string;
  training: {
    fullFtGb: number;
    loraGb: number;
    qloraGb: number;
  };
  gpuFit: { name: string; gb: number; fits: boolean; headroomGb: number }[];
}

const GIB = 1024 ** 3;

// KV cache bytes/token for a custom model: approximate a Llama-style GQA stack
// scaled from parameter count (layers ≈ 26·params^0.25, kv width ≈ 1024 dims).
function customKvBytesPerToken(paramsB: number, kvBytes: number): number {
  const layers = Math.round(26 * Math.pow(paramsB, 0.25));
  return 2 * layers * 1024 * kvBytes;
}

const vramEstimator: UtilityToolModule = {
  id: 'vram-estimator',
  name: 'VRAM Estimator',
  category: 'llm',
  run(payload: UtilityPayload): UtilityResult {
    const opts = (payload.options ?? {}) as Partial<VramOptions>;
    const arch = MODEL_ARCHS.find(m => m.id === (opts.modelId ?? 'llama-3.1-8b')) ?? MODEL_ARCHS[2];
    const quant = QUANTS.find(q => q.id === (opts.quantId ?? 'q4_k_m')) ?? QUANTS[5];
    const contextLen = Math.max(1, Math.min(opts.contextLen ?? 8192, 10_000_000));
    const batchSize = Math.max(1, Math.min(opts.batchSize ?? 1, 4096));
    const kvBytes = opts.kvCacheFp8 ? 1 : 2;

    const paramsB = arch.id === 'custom'
      ? Math.max(0.01, opts.customParamsB ?? 8)
      : arch.paramsB;
    if (!Number.isFinite(paramsB)) return { ok: false, error: 'Invalid parameter count.' };

    const params = paramsB * 1e9;
    const weightsGb = (params * quant.bitsPerWeight / 8) / GIB;

    // KV cache: 2 (K+V) × layers × kv_heads × head_dim × bytes × tokens × batch
    const kvPerToken = arch.id === 'custom'
      ? customKvBytesPerToken(paramsB, kvBytes)
      : 2 * arch.layers * arch.kvHeads * arch.headDim * kvBytes;
    const kvCacheGb = (kvPerToken * contextLen * batchSize) / GIB;

    // Runtime overhead: activation buffers + framework/CUDA context.
    const overheadGb = weightsGb * 0.10 + 0.75;

    const inferenceTotalGb = weightsGb + kvCacheGb + overheadGb;

    // Training estimates (rough, activation-checkpointing assumed):
    // Full FT (mixed precision AdamW): ~16 bytes/param + activations margin.
    const fullFtGb = (params * 16) / GIB * 1.2;
    // LoRA: bf16 base + adapter grads/optimizer (~2% of full) + activations.
    const loraBaseGb = (params * 2) / GIB;
    const loraGb = loraBaseGb * 1.35 + 1;
    // QLoRA: 4-bit base + same adapter machinery.
    const qloraBaseGb = (params * 4.85 / 8) / GIB;
    const qloraGb = qloraBaseGb * 1.5 + 1;

    const gpuFit = GPUS.map(g => ({
      ...g,
      fits: inferenceTotalGb <= g.gb,
      headroomGb: g.gb - inferenceTotalGb,
    }));

    const data: VramResult = {
      model: arch.name,
      paramsB,
      quant: quant.name,
      weightsGb,
      kvCacheGb,
      overheadGb,
      inferenceTotalGb,
      contextLen,
      batchSize,
      kvNote: arch.id === 'custom'
        ? 'KV cache approximated from parameter count (Llama-style GQA assumed).'
        : `${arch.layers} layers × ${arch.kvHeads} KV heads × ${arch.headDim} head dim, ${opts.kvCacheFp8 ? 'FP8' : 'FP16'} cache.`,
      training: { fullFtGb, loraGb, qloraGb },
      gpuFit,
    };

    return { ok: true, data };
  },
};

export default vramEstimator;
