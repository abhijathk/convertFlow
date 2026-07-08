// ── Embedding similarity helpers ─────────────────────────────────────────────
// Pure math used by the Embedding Similarity Playground. The actual embedding
// (MiniLM via @huggingface/transformers) runs in the browser inside the view;
// these helpers turn the resulting vectors into a similarity matrix and a
// ranked list of the most-similar pairs. Kept dependency-free so they are unit
// testable in Node without loading a model.

export function cosine(a: Float32Array | number[], b: Float32Array | number[]): number {
  let dot = 0, na = 0, nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

export interface SimilarityPair {
  i: number;
  j: number;
  score: number;
}

export interface SimilarityMatrix {
  matrix: number[][];
  pairs: SimilarityPair[];      // upper triangle, sorted by score desc
  nearDuplicates: SimilarityPair[]; // pairs at/above the threshold
}

export function buildSimilarityMatrix(
  vectors: Array<Float32Array | number[]>,
  nearDuplicateThreshold = 0.9,
): SimilarityMatrix {
  const n = vectors.length;
  const matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  const pairs: SimilarityPair[] = [];

  for (let i = 0; i < n; i++) {
    matrix[i][i] = 1;
    for (let j = i + 1; j < n; j++) {
      const score = cosine(vectors[i], vectors[j]);
      matrix[i][j] = score;
      matrix[j][i] = score;
      pairs.push({ i, j, score });
    }
  }

  pairs.sort((a, b) => b.score - a.score);
  const nearDuplicates = pairs.filter(p => p.score >= nearDuplicateThreshold);
  return { matrix, pairs, nearDuplicates };
}
