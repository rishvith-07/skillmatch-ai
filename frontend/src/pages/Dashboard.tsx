import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesColumn,
  ChartSpline,
  FileCheck2,
  FileSearch,
  ScanText,
  Trophy,
} from 'lucide-react'
import { Alert, Empty, Loader, Meter } from '../components/Common'
import { AnalyzeLink, EntryList, PageHeading } from '../components/WorkUI'
import { Waves } from '../components/Waves'
import { api, displayDate, percent } from '../services/api'
import { useWorkspace } from '../services/workspace'
import type { DashboardData, Entry } from '../types'
import '../styles/dashboard.css'

function Trend({ items }: { items: Entry[] }) {
  const [limit, setLimit] = useState(12)
  const points = items.slice(-limit).map((item, i) => ({ ...item, number: i + 1 }))
  return (
    <section className="panel padded trend">
      <div className="between flex-wrap">
        <h2>Match trend</h2>
        {items.length > 6 && (
          <div className="switcher mini">
            {[6, 12].map((n) => (
              <button key={n} aria-pressed={limit === n} onClick={() => setLimit(n)}>
                Last {n}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="subtext">Estimated compatibility by analysis, oldest first</p>
      {items.length < 2 ? (
        <Empty icon={ChartSpline} title="One more to see a trend">
          Your next analysis will add a second point.
        </Empty>
      ) : (
        <div className="trend-chart">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart
              data={points.map(({ number, score }) => ({ number, score }))}
              margin={{ right: 14, left: -7, top: 14, bottom: 0 }}
              accessibilityLayer
            >
              <defs>
                <linearGradient id="chartFade" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart)" stopOpacity=".24" />
                  <stop offset="100%" stopColor="var(--chart)" stopOpacity=".01" />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 5" />
              <XAxis
                axisLine={false}
                tickLine={false}
                tickMargin={10}
                tick={{ fontSize: 12, fill: 'var(--muted)' }}
                dataKey="number"
                tickFormatter={(i) => '#' + i}
              />
              <YAxis
                width={50}
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickFormatter={(n) => n + '%'}
                tick={{ fontSize: 12, fill: 'var(--muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ stroke: 'var(--line)' }}
                content={({ active, payload }) => {
                  const point = points[Number(payload?.[0]?.payload?.number) - 1]
                  if (!active || !point) return null
                  return (
                    <div className="chart-tip panel">
                      <strong>{point.role}</strong>
                      <p>{displayDate(point.created_at)}</p>
                      <b>{percent(point.score, 1)}</b>
                    </div>
                  )
                }}
              />
              <Area
                dataKey="score"
                type="monotone"
                stroke="var(--chart)"
                strokeWidth={2.7}
                fill="url(#chartFade)"
                dot={{ r: 4, strokeWidth: 2.5, stroke: 'var(--chart)', fill: 'var(--paper)' }}
                activeDot={{ r: 6 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
          <ol className="sr-only">
            {points.map((p) => (
              <li key={p.id}>
                {p.role}, {displayDate(p.created_at)}, {percent(p.score, 1)}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}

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

export default function Dashboard() {
  const { account } = useWorkspace()
  const query = useQuery({
    queryKey: ['account', 'dashboard'],
    queryFn: () => api<DashboardData>('/dashboard'),
  })
  if (query.error) return <Alert error={query.error} retry={() => query.refetch()} />
  if (!query.data) return <Loader />
  const data = query.data
  const stats = [
    [FileCheck2, 'Total analyses', data.total],
    [ChartNoAxesColumn, 'Average match', percent(data.average, 1)],
    [Trophy, 'Best match', percent(data.best, 1)],
  ] as const
  const first = account.name.split(/\s+/)[0]
  return (
    <>
      <PageHeading
        title={(data.total ? 'Welcome back, ' : 'Welcome, ') + first}
        subtitle={
          data.total
            ? 'Here’s how your resume lines up with the roles you’ve explored.'
            : 'Your personal resume analysis workspace.'
        }
      >
        {!!data.total && <AnalyzeLink />}
      </PageHeading>
      {data.total === 0 ? (
        <section className="start-panel panel">
          <Waves />
          <div className="icon-tile">
            <ScanText size={26} />
          </div>
          <h2>Start with one job you’re excited about.</h2>
          <p>
            Add your resume and a job description to see your estimated match, skill gaps and a personal
            action plan.
          </p>
          <AnalyzeLink title="Analyze my resume" />
          <Link to="/compare" className="link">
            Compare multiple jobs <ArrowRight size={16} />
          </Link>
        </section>
      ) : (
        <div className="stack">
          <div className="stat-row">
            {stats.map(([Icon, label, value]) => (
              <section key={label} className="panel">
                <span className="icon-tile">
                  <Icon size={22} />
                </span>
                <div>
                  <h2>{label}</h2>
                  <strong>{value}</strong>
                </div>
              </section>
            ))}
          </div>
          <div className="chart-row">
            <Trend items={data.trend} />
            <FrequentSkills data={data} />
          </div>
          <section className="panel">
            <div className="panel-title">
              <h2>Recent analyses</h2>
              <Link className="link" to="/history">
                View history <ArrowRight size={15} />
              </Link>
            </div>
            {data.recent.length ? (
              <EntryList items={data.recent} />
            ) : (
              <Empty icon={FileSearch} title="Nothing saved yet">
                New analyses appear here.
              </Empty>
            )}
          </section>
        </div>
      )}
    </>
  )
}
