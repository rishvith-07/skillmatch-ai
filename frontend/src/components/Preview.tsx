import { useState, useSyncExternalStore } from 'react'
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
        Demo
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
          color="#8d75f5"
        />
      </div>
    </div>
  )
}

const narrow = '(max-width: 480px), (min-width: 801px) and (max-width: 990px)'
function listen(callback: () => void) {
  const media = matchMedia(narrow)
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}
function PreviewTags({
  example,
  matched,
  expand,
}: {
  example: Example
  matched: boolean
  expand?: () => void
}) {
  const list = example.result.skills.filter((skill) => skill.matched === matched)
  const compact = useSyncExternalStore(listen, () => matchMedia(narrow).matches)
  const shown = expand ? list.slice(0, matched ? (compact ? 3 : 4) : compact ? 2 : 3) : list
  return (
    <div className="preview-tags">
      <div>
        {matched ? 'Matched skills' : 'Skill gaps'} <span>{list.length}</span>
      </div>
      <div className="tag-list">
        {shown.map((item) => (
          <Tag key={item.name} name={item.name} matched={matched} />
        ))}
        {list.length === 0 && (
          <span className="muted text-sm">
            {matched ? 'No skills in common' : 'All listed skills matched'}
          </span>
        )}
        {shown.length < list.length && (
          <button
            className="tag more-tag"
            type="button"
            onClick={expand}
            aria-label={'Show all ' + (matched ? 'matched skills' : 'skill gaps')}
          >
            +{list.length - shown.length}
          </button>
        )}
      </div>
    </div>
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
  const picker = <JobPicker index={index} demo={demo.data} onSelect={onSelect} />
  const score = <ScorePreview example={example} />
  return (
    <>
      <div className={'preview-card' + (condensed ? ' condensed' : '')}>
        {picker}
        {score}
        <div className="preview-details">
          <PreviewTags example={example} expand={expand} matched />
          <PreviewTags example={example} expand={expand} matched={false} />
        </div>
        {example.result.semantic_model === null && (
          <p className="baseline-note">Semantic model offline · Baseline estimate</p>
        )}
        <button type="button" className="preview-link" onClick={expand}>
          View full analysis <ArrowRight size={16} />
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
          <Link className="btn primary" to={user ? '/analyze' : '/register'}>
            <CircleCheck size={17} /> Analyze my resume
          </Link>
        </div>
      </Modal>
    </>
  )
}
