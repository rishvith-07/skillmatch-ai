import { BookmarkButton } from '../components/AccountControls'
import { LearningPlan } from '../components/LearningPlan'
import { ArrowLeftRight, ArrowRight, CircleAlert, Info } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Alert, ExportButton, Loader } from '../components/Common'
import { Calculation, Recommendations, ResultHero, SkillOverview } from '../components/ResultsUI'
import { AnalyzeLink, PageHeading } from '../components/WorkUI'
import { displayDate, useAnalysis } from '../services/api'
import { useDesk, selectForSave } from '../services/guest'

export default function Results() {
  const { id } = useParams()
  const { draft, guest, memory, base } = useDesk()
  const snapshot = guest ? memory.reports.find((item) => item.analysis.id === id) : undefined
  const ranked = guest && !!memory.comparison
  const query = useAnalysis(guest ? undefined : id)
  if (guest && !snapshot)
    return (
      <section className="panel stack padded">
        <h1>Guest result unavailable</h1>
        <p>Guest results clear when you refresh, start a new analysis or reach the one-hour limit.</p>
        <AnalyzeLink />
      </section>
    )
  if (query.error)
    return (
      <div className="stack">
        <Alert error={query.error} />
        <Link className="link" to="/history">
          Back to history <ArrowRight size={15} />
        </Link>
      </div>
    )
  const item = guest ? snapshot?.analysis : query.data
  if (!item) return <Loader text="Opening your analysis…" />
  return (
    <>
      <PageHeading
        title={item.role}
        subtitle={[
          item.company,
          displayDate(item.created_at),
          guest ? 'Guest report · In this tab only' : 'Saved to history',
        ]
          .filter(Boolean)
          .join('  ·  ')}
      >
        {!guest && <BookmarkButton item={item} />}
        <ExportButton id={item.id} snapshot={snapshot} />
        {guest ? (
          <Link
            className="btn primary"
            to="/login"
            state={{ from: '/save-guest' }}
            onClick={() => selectForSave(item.id)}
          >
            Save to account
          </Link>
        ) : (
          <AnalyzeLink />
        )}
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
          <Link className="link" to={base + '/models?id=' + item.id}>
            Compare models <ArrowRight size={15} />
          </Link>
        </div>
        <SkillOverview item={item} />
        <div className="analysis-columns next-projects">
          <LearningPlan item={item} />
          <Recommendations item={item} />
        </div>
        <Calculation item={item} />
        <section className="panel comparison-cta">
          <div>
            <h2>Considering another role?</h2>
            <p className="subtext">
              {ranked
                ? 'Return to your ranking or edit the job descriptions in this tab.'
                : draft?.analysisId === id
                  ? 'Reuse the current resume and job while this workspace is open.'
                  : 'Add a resume and two or more job descriptions to rank your options.'}
            </p>
          </div>
          <Link
            to={
              base +
              (ranked
                ? '/compare?ranked=1'
                : draft?.analysisId === id
                  ? '/compare?from=' + id
                  : '/compare')
            }
            className="btn secondary"
          >
            <ArrowLeftRight size={17} /> {ranked ? 'Back to ranking' : 'Compare jobs'}
          </Link>
        </section>
      </div>
    </>
  )
}
