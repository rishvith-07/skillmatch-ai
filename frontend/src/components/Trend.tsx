import { useState } from 'react'
import { ChartSpline } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Empty } from './Common'
import { displayDate, percent } from '../services/api'
import type { Summary } from '../types'
export default function Trend({ items }: { items: Summary[] }) {
  const [gaps, toggle] = useState(false)
  const [limit, setLimit] = useState(12)
  const points = items.slice(-limit).map((item, i) => ({ ...item, number: i + 1 }))
  return (
    <section className="panel padded trend">
      <div className="between flex-wrap">
        <h2>{gaps ? 'Skill-gap trend' : 'Match trend'}</h2>
        <div className="switcher mini">
          <button aria-pressed={!gaps} onClick={() => toggle(false)}>
            Score
          </button>
          <button aria-pressed={gaps} onClick={() => toggle(true)}>
            Gaps
          </button>
        </div>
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
      <p className="subtext">
        {gaps
          ? 'Missing skills per role, oldest first. Requirements vary.'
          : 'Estimated compatibility by analysis, oldest first.'}
      </p>
      {items.length < 2 ? (
        <Empty icon={ChartSpline} title="One more to see a trend">
          Your next analysis will add a second point.
        </Empty>
      ) : (
        <div className="trend-chart">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart
              data={points.map(({ number, score, missing }) => ({
                number,
                score: gaps ? missing : score,
              }))}
              margin={{ right: 14, left: -7, top: 14, bottom: 0 }}
              accessibilityLayer
            >
              <defs>
                <linearGradient id="chartFade" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={gaps ? 'var(--chart-3)' : 'var(--chart)'}
                    stopOpacity=".24"
                  />
                  <stop
                    offset="100%"
                    stopColor={gaps ? 'var(--chart-3)' : 'var(--chart)'}
                    stopOpacity=".01"
                  />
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
                domain={gaps ? [0, 'auto'] : [0, 100]}
                allowDecimals={false}
                ticks={gaps ? undefined : [0, 25, 50, 75, 100]}
                tickFormatter={(n) => (gaps ? String(n) : n + '%')}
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
                      <b>{gaps ? point.missing + ' missing' : percent(point.score, 1)}</b>
                    </div>
                  )
                }}
              />
              <Area
                dataKey="score"
                type="linear"
                stroke={gaps ? 'var(--chart-3)' : 'var(--chart)'}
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
                {p.role}, {displayDate(p.created_at)},{' '}
                {gaps ? p.missing + ' missing' : percent(p.score, 1)}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}
