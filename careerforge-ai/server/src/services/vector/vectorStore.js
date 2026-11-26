import { JobDescription } from '../../models/JobDescription.js';
const DIMENSIONS = 256;
function vectorize(text = '') {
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
function cosine(a = [], b = []) {
  if (!a.length || a.length !== b.length) return 0;
  return Math.max(
    0,
    Math.min(
      1,
      a.reduce((sum, n, i) => sum + n * b[i], 0),
    ),
  );
}
export const vectorStore = {
  embed(text) {
    return vectorize(text);
  },
  similarity(textA, textB) {
    return cosine(vectorize(textA), vectorize(textB));
  },
  async saveJobEmbedding(jd) {
    jd.embedding = vectorize(
      `${jd.roleTitle || ''} ${jd.parsed?.mustHaveSkills?.join(' ') || ''} ${jd.rawText || ''}`,
    );
    return jd.save();
  },
  async roleSimilarity({ jd, profileText }) {
    const query = vectorize(profileText);
    const target =
      jd.embedding?.length === DIMENSIONS
        ? jd.embedding
        : vectorize(
            `${jd.roleTitle || ''} ${jd.parsed?.mustHaveSkills?.join(' ') || ''} ${jd.rawText || ''}`,
          );
    // Atlas Vector Search can replace the local cosine path once an index is configured.
    if (process.env.ATLAS_VECTOR_INDEX) {
      try {
        const result = await JobDescription.aggregate([
          {
            $vectorSearch: {
              index: process.env.ATLAS_VECTOR_INDEX,
              path: 'embedding',
              queryVector: query,
              numCandidates: 20,
              limit: 20,
              filter: { userId: jd.userId },
            },
          },
          { $project: { jdId: '$_id', score: { $meta: 'vectorSearchScore' } } },
        ]);
        const match = result.find((item) => String(item.jdId) === String(jd._id));
        if (match) return Math.max(0, Math.min(1, match.score));
      } catch {
        /* Local development commonly has no Atlas vector index. */
      }
    }
    return cosine(query, target);
  },
};
export { vectorize, cosine };
