import { EvidenceMap } from './EvidenceMap'
import { percent } from '../services/api'
import { useState } from 'react'
import {
  ArrowRight,
  BriefcaseBusiness,
  ChevronDown,
  CircleCheck,
  FileText,
  Sparkles,
  Target,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDemo, useSession } from '../services/api'
import type { Demo, Example } from '../types'
import { Alert, Loader, Meter, Modal, ScoreRing, Tag } from './Common'

function JobPicker({
  demo,
  index,
  onSelect,
}: {
  demo: Demo
  index: number
  onSelect: (index: number) => void
}) {
  return (
    <div className="job-picker">
      <div className="icon-tile">
        <BriefcaseBusiness size={22} />
      </div>
      <div>
        <label className="role-picker">
          <select value={index} aria-label="Demo job" onChange={(e) => onSelect(Number(e.target.value))}>
            {demo.examples.map(({ job }, i) => (
              <option key={job.role} value={i}>
                {job.role}
              </option>
            ))}
          </select>
          <span>{demo.examples[index].job.role}</span>
          <ChevronDown size={16} />
        </label>
        <span className="resume-label">Maya Chen’s resume</span>
      </div>
      <span className="demo-label">
        <span />
        Live demo
      </span>
    </div>
  )
}

function ScorePreview({ example }: { example: Example }) {
  const { components, score } = example.result
  return (
    <div className="preview-main">
      <ScoreRing score={score} diameter={168} />
      <div className="preview-bars">
        <Meter name="Required skills" score={components.required.score} />
        <Meter name="Preferred skills" score={components.preferred.score} color="var(--chart-2)" />
        <Meter
          name={components.semantic.score == null ? 'Text similarity' : 'Semantic match'}
          score={components.semantic.score ?? components.tfidf.score}
          color="var(--violet)"
        />
      </div>
    </div>
  )
}

function PreviewTags({ example, matched }: { example: Example; matched: boolean }) {
  const list = example.result.skills.filter((s) => s.matched === matched)
  return (
    <div className="preview-tags">
      <h3>
        {matched ? 'Matched skills' : 'Skill gaps'} · {list.length}
      </h3>
      <div className="tag-list">
        {list.map((item) => (
          <Tag key={item.name} name={item.name} matched={matched} />
        ))}
        {!list.length && <p>{matched ? 'No skills in common' : 'All listed skills matched'}</p>}
      </div>
    </div>
  )
}

function SnapshotView({ example }: { example: Example }) {
  const { result } = example
  const count = result.skills.filter((skill) => skill.matched).length
  const semantic = result.components.semantic.score
  return (
    <>
      <div className="preview-stats">
        <div role="img" aria-label={'Match score ' + percent(result.score, 1)} className="preview-score">
          <span>Match score</span>
          <strong>
            {Number(result.score.toFixed(1))}
            <small>%</small>
          </strong>
          <div className="segments" aria-hidden>
            <i style={{ width: result.score + '%' }} />
          </div>
        </div>
        <div className="preview-metrics">
          <div>
            <i />
            {count} matched
          </div>
          <div>
            <i />
            {result.skills.length - count} missing
          </div>
          <div>
            <i />
            {semantic == null
              ? percent(result.components.tfidf.score) + ' TF-IDF'
              : percent(semantic) + ' semantic'}
          </div>
        </div>
      </div>
      <EvidenceMap skills={result.skills} />
    </>
  )
}

export function Preview({
  index,
  onSelect,
  open,
  onOpenChange,
  condensed = false,
}: {
  index: number
  onSelect: (index: number) => void
  open: boolean
  onOpenChange: (open: boolean) => void
  condensed?: boolean
}) {
  const demo = useDemo()
  const [view, setView] = useState<'report' | 'inputs'>('report')
  const { data: user } = useSession()
  const expand = () => {
    setView('report')
    onOpenChange(true)
  }
  if (!demo.data) {
    const state = demo.error ? (
      <Alert error={demo.error} retry={() => demo.refetch()} />
    ) : (
      <Loader text="Matching the sample resume…" compact />
    )
    return (
      <div className="preview-card waiting">
        {state}
        <Modal
          open={open}
          onClose={() => onOpenChange(false)}
          title="Interactive demo"
          description="Fictional resume and job descriptions."
        >
          {state}
        </Modal>
      </div>
    )
  }
  const example = demo.data.examples[index]
  if (!example) return null
  const picker = <JobPicker index={index} demo={demo.data} onSelect={onSelect} />
  const score = <ScorePreview example={example} />
  return (
    <>
      <div className={'preview-card' + (condensed ? ' condensed' : '')}>
        {picker}
        <SnapshotView key={index} example={example} />
        {example.result.semantic_model === null && (
          <p className="baseline-note">Semantic model offline · Baseline estimate</p>
        )}
        <button type="button" className="preview-link" onClick={expand}>
          Explore this report <ArrowRight size={16} />
        </button>
      </div>
      <Modal
        open={open}
        wide
        onClose={() => onOpenChange(false)}
        title="Interactive demo"
        description="Switch roles to compare a fictional resume against three jobs. These examples are never saved."
      >
        <div className="demo-body">
          {picker}
          <div className="switcher">
            <button aria-pressed={view === 'report'} onClick={() => setView('report')}>
              <Target size={16} /> Analysis
            </button>
            <button aria-pressed={view === 'inputs'} onClick={() => setView('inputs')}>
              <FileText size={16} /> Source texts
            </button>
          </div>
          {view === 'inputs' ? (
            <div className="demo-inputs">
              <div>
                <h3>Resume</h3>
                <p>{demo.data.resume}</p>
              </div>
              <div>
                <h3>Job description</h3>
                <p>{example.job.description}</p>
              </div>
            </div>
          ) : (
            <>
              {score}
              {example.result.warnings.map((w) => (
                <p className="note" key={w}>
                  {w}
                </p>
              ))}
              <PreviewTags example={example} matched />
              <PreviewTags example={example} matched={false} />
              <div className="demo-advice">
                <Sparkles size={18} />
                <div>
                  <h3>{example.result.recommendations[0].title}</h3>
                  <p>
                    {example.result.recommendations[0].project ?? example.result.recommendations[0].text}
                  </p>
                </div>
              </div>
              <p className="muted text-sm">
                This is an estimate of compatibility.{' '}
                <Link className="link" to="/methodology">
                  How scoring works <ArrowRight size={14} />
                </Link>
              </p>
            </>
          )}
          <Link className="btn primary" to={user ? '/analyze' : '/guest/analyze'}>
            <CircleCheck size={17} /> Analyze my resume
          </Link>
        </div>
      </Modal>
    </>
  )
}
