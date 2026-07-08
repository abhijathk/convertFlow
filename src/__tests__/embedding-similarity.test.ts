import { describe, it, expect } from 'vitest';
import { cosine, buildSimilarityMatrix } from '../lib/utilities/tools/embedding-similarity';

describe('cosine', () => {
  it('is 1 for identical vectors', () => {
    expect(cosine([1, 2, 3], [1, 2, 3])).toBeCloseTo(1, 6);
  });
  it('is 0 for orthogonal vectors', () => {
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0, 6);
  });
  it('is -1 for opposite vectors', () => {
    expect(cosine([1, 1], [-1, -1])).toBeCloseTo(-1, 6);
  });
  it('handles a zero vector without NaN', () => {
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });
  it('accepts Float32Array', () => {
    expect(cosine(new Float32Array([1, 0]), new Float32Array([1, 0]))).toBeCloseTo(1, 6);
  });
});

describe('buildSimilarityMatrix', () => {
  const vectors = [
    [1, 0, 0],   // 0
    [1, 0, 0],   // 1 — identical to 0
    [0, 1, 0],   // 2 — orthogonal
  ];

  it('produces a symmetric matrix with 1 on the diagonal', () => {
    const { matrix } = buildSimilarityMatrix(vectors);
    expect(matrix.length).toBe(3);
    for (let i = 0; i < 3; i++) expect(matrix[i][i]).toBeCloseTo(1, 6);
    expect(matrix[0][1]).toBeCloseTo(matrix[1][0], 6);
    expect(matrix[0][1]).toBeCloseTo(1, 6);
    expect(matrix[0][2]).toBeCloseTo(0, 6);
  });

  it('ranks pairs by score descending', () => {
    const { pairs } = buildSimilarityMatrix(vectors);
    expect(pairs.length).toBe(3); // C(3,2)
    expect(pairs[0].score).toBeGreaterThanOrEqual(pairs[1].score);
    expect(pairs[0]).toMatchObject({ i: 0, j: 1 });
  });

  it('flags near-duplicates at/above the threshold', () => {
    const { nearDuplicates } = buildSimilarityMatrix(vectors, 0.9);
    expect(nearDuplicates.length).toBe(1);
    expect(nearDuplicates[0]).toMatchObject({ i: 0, j: 1 });
  });

  it('returns no near-duplicates when the threshold is above all scores', () => {
    const distinct = [[1, 0], [0, 1], [-1, 0]];
    const { nearDuplicates } = buildSimilarityMatrix(distinct, 0.9);
    expect(nearDuplicates.length).toBe(0);
  });
});
