import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  ChartNoAxesColumn,
  FileCheck2,
  ListChecks,
  Trophy,
  Upload,
  X,
  CircleCheck,
  FileText,
  Circle,
} from 'lucide-react'
import { Alert, Loader, Meter } from '../components/Common'
import { AnalyzeLink, EntryList, PageHeading } from '../components/WorkUI'
import { Waves } from '../components/Waves'
import { api, percent } from '../services/api'
import { usePreferences, useSteps } from '../services/saved'
import { useWorkspace } from '../services/workspace'
import type { DashboardData } from '../types'
import '../styles/dashboard.css'
const Trend = lazy(() => import('../components/Trend'))

function FrequentSkills({ data }: { data: DashboardData }) {
  const [gaps, setGaps] = useState(true)
  const skills = gaps ? data.missing : data.matched
  return (
    <section className="panel padded frequent">
      <div className="between flex-wrap">
        <h2>Skill overview</h2>
        <Link to="/skills" aria-label="Open skills" className="link">
          <ArrowUpRight size={19} />
        </Link>
      </div>
      <p className="subtext">
        {data.sample_size === 1
          ? 'Skills from your latest analysis'
          : 'Frequency across ' +
            (data.sample_size === data.total ? 'all ' : 'your last ') +
            data.sample_size +
            ' analyses'}
      </p>
      <div className="switcher mini">
        <button aria-pressed={gaps} onClick={() => setGaps(true)}>
          Missing
        </button>
        <button aria-pressed={!gaps} onClick={() => setGaps(false)}>
          Matched
        </button>
      </div>
      {skills.length ? (
        <div className="frequency-meters">
          {skills.slice(0, 4).map((s) => (
            <Meter
              key={s.name}
              name={s.name}
              score={(100 * s.count) / data.sample_size}
              color={gaps ? 'var(--chart-3)' : 'var(--chart-2)'}
              extra={s.count + ' / ' + data.sample_size}
            />
          ))}
        </div>
      ) : (
        <p className="muted text-sm">No {gaps ? 'missing' : 'matched'} skills in these analyses.</p>
      )}
    </section>
  )
}

function Welcome() {
  const { query, update } = usePreferences()
  const hidden = query.data?.onboarding_dismissed
  return (
    <div className="stack">
      <section className="start-panel panel">
        <Waves />
        <div className="start-content">
          <div className="kicker">Your first report</div>
          <h2>Bring a job description. See where you stand.</h2>
          <p>Get a breakdown of your skill coverage and a list of projects to practice next.</p>
          <div className="row flex-wrap">
            <Link className="btn primary" to="/analyze">
              <Upload size={16} />
              Upload resume
            </Link>
            <Link className="btn secondary" to="/analyze?sample=1">
              <FileText size={16} />
              Use sample resume
            </Link>
          </div>
          <Link className="link" to="/?demo=1">
            Explore interactive demo <ArrowRight size={15} />
          </Link>
        </div>
        {!hidden && (
          <div className="onboarding panel padded">
            <div className="between">
              <h2>Getting started</h2>
              <button
                aria-label="Dismiss onboarding"
                className="icon-btn"
                disabled={update.isPending}
                onClick={() => update.mutate({ onboarding_dismissed: true })}
              >
                <X size={17} />
              </button>
            </div>
            <p>
              <CircleCheck size={19} color="var(--good)" />
              Set up your account
            </p>
            <Link to="/analyze">
              <Circle size={19} />
              Add your resume and a role
            </Link>
            <p>
              <Circle size={19} />
              Review your first match
            </p>
            <p>
              <Circle size={19} />
              Save a project to your roadmap
            </p>
          </div>
        )}
      </section>
      {hidden && (
        <button
          className="link self-start"
          onClick={() => update.mutate({ onboarding_dismissed: false })}
        >
          Show onboarding checklist
        </button>
      )}
    </div>
  )
}

function NextStep({ data }: { data: DashboardData }) {
  const roadmap = useSteps()
  const steps = roadmap.data ?? []
  const done = steps.filter((t) => t.completed).length
  const next = steps.find((t) => !t.completed)
  const gap = data.missing[0]
  const path = next ? '/roadmap' : gap ? '/skills' : '/compare'
  return (
    <section className="panel padded next-action">
      <div className="next-label">
        <ListChecks size={19} /> Next step
      </div>
      <div className="next-copy">
        <h2>
          {next
            ? 'Continue practicing ' + next.skill
            : gap
              ? 'Build evidence for ' + gap.name
              : 'Compare a new role'}
        </h2>
        <p>
          {next
            ? next.project
            : gap
              ? gap.name +
                ' was missing in ' +
                gap.count +
                ' of your last ' +
                data.sample_size +
                ' ' +
                (data.sample_size === 1 ? 'report.' : 'reports.')
              : 'See which job makes the most of your skills.'}
        </p>
      </div>
      <div className="next-bar">
        {steps.length > 0 ? (
          <Meter
            name="Roadmap"
            score={(done * 100) / steps.length}
            color="var(--chart-2)"
            extra={done + ' / ' + steps.length}
          />
        ) : (
          <p>No saved steps yet</p>
        )}
        <Link to={path} className="link">
          {next ? 'Open roadmap' : gap ? 'Review skill gaps' : 'Compare roles'} <ArrowRight size={16} />
        </Link>
      </div>
    </section>
  )
}

export default function Dashboard() {
  const { account } = useWorkspace()
  const query = useQuery({
    queryKey: ['account', 'dashboard'],
    queryFn: () => api<DashboardData>('/dashboard'),
  })
  if (query.error) return <Alert error={query.error} retry={() => query.refetch()} />
  if (!query.data) return <Loader text="Loading your dashboard…" />
  const data = query.data
  const stats = [
    [FileCheck2, 'Total analyses', data.total, '/history'],
    [ChartNoAxesColumn, 'Average match', percent(data.average, 1), '/history'],
    [Trophy, 'Best match', percent(data.best, 1), '/history?sort=highest'],
    [Bookmark, 'Favorites', data.favorites, '/favorites'],
  ] as const
  return (
    <>
      <PageHeading
        title={(data.total ? 'Welcome back, ' : 'Welcome, ') + account.name.split(/\s+/)[0]}
        subtitle={
          data.total
            ? 'Your saved roles, skill gaps and practice progress.'
            : 'Your personal resume analysis workspace.'
        }
      >
        {!!data.total && <AnalyzeLink title="Analyze resume" />}
      </PageHeading>
      {!data.total ? (
        <Welcome />
      ) : (
        <div className="stack dashboard-v2">
          <div className="stat-line panel">
            {stats.map(([Icon, label, value, path]) => (
              <Link key={label} to={path}>
                <span>
                  <Icon size={17} />
                  {label}
                </span>
                <strong>{value}</strong>
              </Link>
            ))}
          </div>
          <div className="chart-row">
            <Suspense
              fallback={
                <div className="panel">
                  <Loader compact text="Loading your chart…" />
                </div>
              }
            >
              <Trend items={data.trend} />
            </Suspense>
            <FrequentSkills data={data} />
          </div>
          <NextStep data={data} />
          <section className="panel">
            <div className="panel-title">
              <h2>Recent analyses</h2>
              <Link className="link" to="/history">
                View history <ArrowRight size={15} />
              </Link>
            </div>
            <EntryList items={data.recent} />
          </section>
        </div>
      )}
    </>
  )
}
