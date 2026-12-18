import { ArrowLeftRight, ArrowRight, CircleAlert, Info } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Alert, ExportButton, Loader } from '../components/Common'
import { Calculation, Recommendations, ResultHero, SkillOverview } from '../components/ResultsUI'
import { AnalyzeLink, PageHeading } from '../components/WorkUI'
import { displayDate, useAnalysis } from '../services/api'
import { useWorkspace } from '../services/workspace'

export default function Results() {
  const { id } = useParams()
  const { draft } = useWorkspace()
  const query = useAnalysis(id)
  if (query.error)
    return (
      <div className="stack">
        <Alert error={query.error} />
        <Link className="link" to="/history">
          Back to history <ArrowRight size={15} />
        </Link>
      </div>
    )
  if (!query.data) return <Loader text="Opening your analysis…" />
  const item = query.data
  return (
    <>
      <PageHeading
        title={item.role}
        subtitle={[item.company, displayDate(item.created_at), 'Saved to history']
          .filter(Boolean)
          .join('  ·  ')}
      >
        <ExportButton id={item.id} />
        <AnalyzeLink />
      </PageHeading>
      <div className="stack" key={item.id}>
        {item.warnings.map((w) => (
          <div className="note" key={w}>
            <CircleAlert size={18} />
            {w}
          </div>
        ))}
        <ResultHero result={item} />
        <div className="result-links">
          <p>
            <Info size={15} />
            Estimated compatibility only. Employer ATS scores and hiring outcomes may differ.
          </p>
          <Link className="link" to={'/models?id=' + item.id}>
            Compare models <ArrowRight size={15} />
          </Link>
        </div>
        <div className="analysis-columns">
          <SkillOverview item={item} />
          <Recommendations item={item} />
        </div>
        <Calculation item={item} />
        <section className="panel comparison-cta">
          <div>
            <h2>Considering another role?</h2>
            <p className="subtext">
              {draft?.analysisId === id
                ? 'Reuse the current resume and job while this workspace is open.'
                : 'Add a resume and two or more job descriptions to rank your options.'}
            </p>
          </div>
          <Link
            to={draft?.analysisId === id ? '/compare?from=' + id : '/compare'}
            className="btn secondary"
          >
            <ArrowLeftRight size={17} /> Compare jobs
          </Link>
        </section>
      </div>
    </>
  )
}
