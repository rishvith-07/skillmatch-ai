import { ChevronDown, FlaskConical, Info } from 'lucide-react'
import { BenchmarkPanel } from '../components/BenchmarkPanel'
import { Meter } from '../components/Common'
import { AnalysisPicker, PageHeading } from '../components/WorkUI'
import { methods, methodInfo } from '../services/methods'
import '../styles/method.css'
import '../styles/results.css'

export default function Models() {
  return (
    <>
      <PageHeading
        title="Model comparison"
        subtitle="Compare your own similarity scores, then explore how each method ranked jobs on a controlled test."
      />
      <div className="stack">
        <div>
          <AnalysisPicker>
            {(item) => (
              <section className="panel padded personal-models">
                <div className="row">
                  <FlaskConical size={19} />
                  <h2>One resume · {item.role}</h2>
                </div>
                <p className="subtext">
                  These percentages measure different aspects of this particular match.
                </p>
                <div className="personal-scores">
                  {methods.map((key) => {
                    const value = key === 'hybrid' ? item.score : item.components[key].score
                    return (
                      <Meter
                        key={key}
                        name={methodInfo[key].name}
                        score={value}
                        color={key === 'hybrid' ? 'var(--chart-2)' : undefined}
                      />
                    )
                  })}
                </div>
                {!item.semantic_model && (
                  <div className="note">
                    <Info size={17} />
                    MiniLM was unavailable for this analysis. The hybrid estimate uses the other
                    available signals.
                  </div>
                )}
              </section>
            )}
          </AnalysisPicker>
        </div>
        <BenchmarkPanel />
        <section className="panel padded model-notes">
          <h2>Strengths and limitations</h2>
          {methods.map((m) => (
            <details key={m}>
              <summary className="between">
                {methodInfo[m].name}
                <ChevronDown size={17} />
              </summary>
              <p>{methodInfo[m].description}</p>
              <p>{methodInfo[m].limit}</p>
            </details>
          ))}
        </section>
      </div>
    </>
  )
}
