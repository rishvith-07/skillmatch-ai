import { useState } from 'react'
import { ChartNoAxesColumn, ChevronDown, FlaskConical } from 'lucide-react'
import { useBenchmark, percent } from '../services/api'
import { methodInfo, methods } from '../services/methods'
import { Alert, Loader, Meter, RoleSelect } from './Common'

const metrics = {
  ndcg_at_3: [
    'nDCG@3',
    'How well the top three jobs follow the graded relevance order. A score of 1 means an ideal top three.',
  ],
  recall_at_3: [
    'Recall@3',
    'The share of relevant jobs found in the first three positions, averaged across resumes.',
  ],
  mrr: [
    'MRR',
    'The average reciprocal position of the first relevant job. A first-place match contributes 1, a second-place match contributes 0.5.',
  ],
  median_ms: [
    'Warm latency',
    'Median milliseconds for a single resume and job on the benchmark machine. Shorter is faster.',
  ],
}
export function BenchmarkPanel() {
  const query = useBenchmark()
  const [metric, setMetric] = useState<keyof typeof metrics>('ndcg_at_3')
  if (!query.data)
    return query.error ? (
      <Alert error={query.error} retry={() => query.refetch()} />
    ) : (
      <Loader text="Loading measurements…" compact />
    )
  const data = query.data,
    time = metric === 'median_ms'
  const names = methods.filter((m) => data.models[m])
  const max = time ? Math.max(1, ...names.map((m) => data.models[m]![metric])) : 1
  return (
    <section className="panel padded benchmark stack">
      <div className="between flex-wrap">
        <div>
          <div className="row">
            <FlaskConical size={20} />
            <h2>Controlled benchmark</h2>
          </div>
          <p>
            {data.resumes} fictional resumes × {data.jobs} jobs · {data.pairs} synthetic pairs
          </p>
        </div>
        <RoleSelect
          label="Benchmark metric"
          value={metric}
          onChange={(v) => setMetric(v as keyof typeof metrics)}
          options={Object.entries(metrics).map(([key, item]) => ({ label: item[0], value: key }))}
        />
      </div>
      <div className="benchmark-grid">
        <div>
          {names.map((m) => {
            const value = data.models[m]![metric]
            return (
              <Meter
                key={m}
                name={methodInfo[m].name}
                score={(100 * value) / max}
                extra={time ? value.toFixed(2) + ' ms' : value.toFixed(4)}
                color={m === 'hybrid' ? 'var(--chart-2)' : undefined}
              />
            )
          })}
        </div>
        <div className="benchmark-note">
          <ChartNoAxesColumn size={20} />
          <h3>{metrics[metric][0]}</h3>
          <p>{metrics[metric][1]}</p>
          <p>
            These are test-set measurements. They do not measure hiring outcomes or your personal match.
          </p>
        </div>
      </div>
      <details>
        <summary className="between">
          Full results and test conditions <ChevronDown size={18} />
        </summary>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Evaluation table">
          <table>
            <thead>
              <tr>
                {[
                  'Method',
                  'P@3',
                  'R@3',
                  'F1@3',
                  'nDCG@3',
                  'MRR',
                  'Cold ms',
                  'Warm ms',
                  'p95 ms',
                  'RAM MiB',
                ].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {names.map((m) => {
                const r = data.models[m]!
                return (
                  <tr key={m}>
                    <th>{methodInfo[m].name}</th>
                    {[
                      r.precision_at_3,
                      r.recall_at_3,
                      r.f1_at_3,
                      r.ndcg_at_3,
                      r.mrr,
                      r.cold_ms,
                      r.median_ms,
                      r.p95_ms,
                      r.rss_mib,
                    ].map((v, i) => (
                      <td key={i}>{v.toFixed(i < 5 ? 4 : 2)}</td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p>
          {data.platform}. The first run includes model initialization. Warm and p95 use {data.warm_runs}{' '}
          subsequent calls on one example pair. RAM is resident process memory after timing.
        </p>
        <p>
          Relevance was assigned by hand from 0 to 3. Grades 2 and 3 count as relevant. P@3 is the
          fraction of the first three jobs that are relevant. F1 balances precision and recall. Scores
          are averaged by resume.
        </p>
        <p>
          Skill extraction across the fictional resumes reached{' '}
          {percent(data.extraction.precision * 100, 2)} precision,{' '}
          {percent(data.extraction.recall * 100, 2)} recall and {data.extraction.f1.toFixed(4)} F1. The
          examples are small and technology-focused, with limited coverage of unfamiliar language.
        </p>
      </details>
    </section>
  )
}
