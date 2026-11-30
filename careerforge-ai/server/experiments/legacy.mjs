// Algorithms from the original CareerForge release, kept only so the paper's offline
// experiments (run.mjs) stay reproducible. The app no longer uses them.
const DIMENSIONS = 256;
export function vectorize(text = '') {
  const vector = Array(DIMENSIONS).fill(0);
  for (const token of text.toLowerCase().match(/[a-z0-9+#.]+/g) || []) {
    let hash = 2166136261;
    for (let i = 0; i < token.length; i++) {
      hash ^= token.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const index = (hash >>> 0) % DIMENSIONS;
    vector[index] += 1;
  }
  const norm = Math.sqrt(vector.reduce((sum, n) => sum + n * n, 0)) || 1;
  return vector.map((n) => n / norm);
}
export function cosine(a = [], b = []) {
  if (!a.length || a.length !== b.length) return 0;
  return Math.max(
    0,
    Math.min(
      1,
      a.reduce((sum, n, i) => sum + n * b[i], 0),
    ),
  );
}
// Original role-fit blend: 60% hashed-vector text similarity, 40% required-skill coverage.
export const roleFitScore = (similarity, coverage) =>
  Math.round((0.6 * similarity + 0.4 * coverage) * 100);
