import type { Method, Signal } from '../types'

export const signalInfo: Record<Signal, { label: string; weight: number; description: string }> = {
  required: {
    label: 'Required skills',
    weight: 45,
    description:
      'The share of recognized must-have skills found in the resume. Unmarked skills are treated as required.',
  },
  preferred: {
    label: 'Preferred skills',
    weight: 12,
    description:
      'The share of recognized optional skills found. Phrases like “nice to have” identify these.',
  },
  keyword: {
    label: 'Keyword match',
    weight: 10,
    description:
      'The share of all recognized job skills found, counting each once. This deliberately overlaps both skill groups.',
  },
  tfidf: {
    label: 'TF-IDF similarity',
    weight: 10,
    description:
      'Cosine similarity between weighted word and phrase vectors. Rare terms receive more weight.',
  },
  semantic: {
    label: 'Semantic similarity',
    weight: 23,
    description:
      'Similarity of meaning from MiniLM. Each job passage is compared with its closest resume passage.',
  },
}
export const signals = Object.keys(signalInfo) as Signal[]
export const methodInfo: Record<Method, { name: string; description: string; limit: string }> = {
  keyword: {
    name: 'Keyword',
    description:
      'Resolves aliases such as Postgres and PostgreSQL. Counts unique skills the two documents share.',
    limit: 'Misses tools outside the taxonomy and can reward lists without evidence.',
  },
  tfidf: {
    name: 'TF-IDF',
    description:
      'Compares individual terms and two-word phrases. IDF weights come from a fixed occupational reference corpus.',
    limit: 'Similar ideas with different words may appear unrelated.',
  },
  semantic: {
    name: 'MiniLM',
    description:
      'Encodes passages into 384 numbers each and finds semantically related text, even with different wording.',
    limit: 'A high similarity can hide a missing requirement or a negation.',
  },
  hybrid: {
    name: 'Hybrid',
    description:
      'Blends skill coverage with textual and semantic similarity. The report shows how many points each signal adds.',
    limit: 'The weights are heuristics. Correlated signals can count a skill more than once.',
  },
}
export const methods = Object.keys(methodInfo) as Method[]
