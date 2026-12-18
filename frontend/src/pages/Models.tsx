import { useState } from 'react'
import { FlaskConical, Info } from 'lucide-react'
import { BenchmarkPanel } from '../components/BenchmarkPanel'
import { Meter } from '../components/Common'
import { AnalysisPicker, PageHeading } from '../components/WorkUI'
import { methods, methodInfo } from '../services/methods'
import '../styles/method.css'
import '../styles/results.css'

export default function Models() {
  const [active, select] = useState<(typeof methods)[number]>('hybrid')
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
                  Select a score to see what the method measures and where it can mislead.
                </p>
                <div className="personal-scores">
                  {methods.map((key) => {
                    const value = key === 'hybrid' ? item.score : item.components[key].score
                    return (
                      <button
                        type="button"
                        key={key}
                        aria-pressed={active === key}
                        onClick={() => select(key)}
                      >
                        <Meter
                          name={methodInfo[key].name}
                          score={value}
                          color={key === 'hybrid' ? 'var(--chart-2)' : undefined}
                        />
                      </button>
                    )
                  })}
                </div>
                <div className="interpretation" aria-live="polite">
                  <h3>{methodInfo[active].name}</h3>
                  <p>
                    {methodInfo[active].description} {methodInfo[active].limit}
                  </p>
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
      </div>
    </>
  )
}
