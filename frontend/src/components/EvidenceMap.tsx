import { BriefcaseBusiness, Check, CodeXml, FileText, FolderOpen, Minus } from 'lucide-react'
import { useId, useState } from 'react'
import type { Skill } from '../types'
import '../styles/evidence-map.css'

const icons: Record<string, typeof FileText> = {
  Experience: BriefcaseBusiness,
  Skills: CodeXml,
  Projects: FolderOpen,
}

function examples(skills: Skill[]) {
  const matched = skills.filter((s) => s.matched)
  const missing = skills.filter((s) => !s.matched)
  const distinct = matched.filter((s, i) => i === matched.findIndex((t) => t.section === s.section))
  const links = [...distinct, ...matched.filter((s) => !distinct.includes(s))].slice(
    0,
    missing.length ? 3 : 4,
  )
  return [...links, ...missing.slice(0, 4 - links.length)]
}

export function EvidenceMap({
  skills,
  chosen,
  onSelect,
}: {
  skills: Skill[]
  chosen?: Skill
  onSelect?: (skill: Skill) => void
}) {
  const [current, select] = useState<string>()
  const gradient = useId().replaceAll(':', '')
  const shown = examples(skills)
  if (chosen && !shown.includes(chosen)) shown[chosen.matched ? 0 : shown.length - 1] = chosen
  const active = chosen ?? shown.find((s) => s.name === current) ?? shown[0]
  if (!active) return null
  const section = (skill: Skill) => skill.section || 'Resume'
  const sections = [...new Set(shown.filter((s) => s.matched).map(section))].sort((a, b) =>
    a.localeCompare(b),
  )
  const pos = (n: number, count: number) => ((n + 0.5) / count) * 160
  return (
    <div className="link-map">
      <div className="map-key">
        <span>Resume evidence</span>
        <span>Job requirements</span>
      </div>
      <div className="map-data">
        <div className="map-sources">
          {sections.length ? (
            sections.map((label) => {
              const Icon = icons[label] || FileText
              return (
                <span key={label} data-active={active.matched && section(active) === label}>
                  <Icon size={16} />
                  {label}
                </span>
              )
            })
          ) : (
            <span>
              <FileText size={16} />
              No direct matches
            </span>
          )}
        </div>
        <svg viewBox="0 0 150 160" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id={gradient}>
              <stop stopColor="var(--chart)" />
              <stop offset=".5" stopColor="#5a96fd" />
              <stop offset="1" stopColor="var(--chart-2)" />
            </linearGradient>
          </defs>
          {shown.map((skill, i) => {
            const from = pos(sections.indexOf(section(skill)), Math.max(1, sections.length))
            const to = pos(i, shown.length)
            const d = skill.matched
              ? 'M0 ' + from + ' C69 ' + from + ' 79 ' + to + ' 150 ' + to
              : 'M101 ' + to + ' H150'
            return (
              <g key={skill.name} className={skill === active ? 'active-line' : ''}>
                {skill.matched && (
                  <path className="map-halo" d={d} stroke="var(--paper)" strokeWidth={8} />
                )}
                <path
                  className="map-line"
                  d={d}
                  stroke={skill.matched ? 'url(#' + gradient + ')' : 'var(--chart-3)'}
                  strokeDasharray={skill.matched ? undefined : '4 5'}
                  strokeLinecap="round"
                />
                {skill.matched && <circle cx="0" cy={from} r="3.6" fill="var(--chart)" />}
                <circle
                  cx="150"
                  cy={to}
                  r="3.6"
                  fill={skill.matched ? 'var(--chart-2)' : 'var(--chart-3)'}
                />
              </g>
            )
          })}
        </svg>
        <div className="map-targets">
          {shown.map((skill) => (
            <button
              key={skill.name}
              type="button"
              aria-label={'Inspect ' + skill.name + (skill.matched ? ' match' : ' gap')}
              aria-pressed={active === skill}
              className={skill.matched ? 'linked' : 'absent'}
              onClick={() => {
                select(skill.name)
                onSelect?.(skill)
              }}
            >
              {skill.matched ? <Check size={15} /> : <Minus size={15} />}
              <span>{skill.name}</span>
            </button>
          ))}
        </div>
      </div>
      {!onSelect && (
        <div className="map-proof" aria-live="polite">
          <strong>
            {active.matched ? section(active) : 'Missing'} · {active.name}
          </strong>
          <span>
            {active.matched
              ? active.evidence || 'Skill mentioned in resume.'
              : (active.importance === 'required' ? 'Required' : 'Preferred') +
                ' by the role. No mention found in the resume.'}
          </span>
        </div>
      )}
    </div>
  )
}
