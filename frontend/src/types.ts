export type Account = {
  id: string
  name: string
  email: string
  save_evidence: boolean
  email_login: boolean
  google_linked: boolean
  created_at: number
}
export type Job = { role: string; company: string; description: string }
export type Signal = 'required' | 'preferred' | 'keyword' | 'tfidf' | 'semantic'
export type Component = { score: number | null; weight: number; points: number }
export type Skill = {
  name: string
  category: string
  importance: 'required' | 'preferred'
  matched: boolean
  section: string | null
  evidence: string | null
  job_evidence: string | null
  project: string | null
}
export type Advice = {
  title: string
  text: string
  priority: string
  skill: string | null
  project: string | null
}
export type Result = {
  score: number
  interpretation: string
  skills: Skill[]
  components: Record<Signal, Component>
  recommendations: Advice[]
  warnings: string[]
  semantic_model: string | null
  sections: string[]
}
export type Entry = {
  favorite: boolean
  id: string
  created_at: number
  role: string
  company: string
  score: number
}
export type Saved = Entry & Result
export type Summary = Entry & { matched: number; missing: number }
export type Snapshot = { analysis: Saved; signature: string }
export type Preferences = {
  appearance: 'light' | 'dark' | 'system' | null
  onboarding_dismissed: boolean
}
export type Step = {
  analysis_id: string
  role: string
  company: string
  skill: string
  completed: boolean
  priority: 'high' | 'medium' | 'optional'
  project: string
}
export type HistoryData = { items: Summary[]; total: number }
export type SkillCount = { name: string; count: number }
export type DashboardData = {
  total: number
  average: number | null
  best: number | null
  recent: Summary[]
  trend: Summary[]
  favorites: number
  matched: SkillCount[]
  missing: SkillCount[]
  sample_size: number
}
export type Example = { job: Job; result: Result }
export type Demo = { resume: string; examples: Example[] }
export type Method = 'keyword' | 'tfidf' | 'semantic' | 'hybrid'
export type Measurement = {
  precision_at_3: number
  recall_at_3: number
  f1_at_3: number
  ndcg_at_3: number
  mrr: number
  top1_hits: number
  cold_ms: number
  median_ms: number
  p95_ms: number
  rss_mib: number
}
export type Benchmark = {
  dataset: string
  resumes: number
  jobs: number
  pairs: number
  platform: string
  warm_runs: number
  semantic_available: boolean
  models: Partial<Record<Method, Measurement>>
  extraction: { precision: number; recall: number; f1: number; correct: number; gold: number }
}
export type Parsed = { text: string; characters: number; sections: string[] }
