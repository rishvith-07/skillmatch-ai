import { Link } from 'react-router-dom'
import { Check, ChevronDown, Minus } from 'lucide-react'
import { selectForSave } from '../services/guest'
import '../styles/benefits.css'

const features = [
  'Interactive demo',
  'Resume upload',
  'AI matching',
  'Skill-gap analysis',
  'Recommendations',
  'Current PDF export',
  'Job comparison',
  'Saved history',
  'Favorite opportunities',
  'Skill progress tracking',
  'Saved roadmap',
  'Cross-device access',
  'Personalized analytics',
]
export function Benefits({
  compact = false,
  auth = false,
  report,
}: {
  compact?: boolean
  auth?: boolean
  report?: string
}) {
  const table = (
    <div className="benefit-matrix">
      <table aria-label="Guest and free account features">
        <thead>
          <tr>
            <th scope="col">Feature</th>
            <th scope="col">Guest</th>
            <th scope="col">Account</th>
          </tr>
        </thead>
        <tbody>
          {features.map((feature, i) => (
            <tr key={feature}>
              <th scope="row">{feature}</th>
              <td>
                {i === 6 ? (
                  '3 jobs'
                ) : i < 6 ? (
                  <Check aria-label="Yes" role="img" />
                ) : (
                  <Minus role="img" aria-label="No" />
                )}
              </td>
              <td>{i === 6 ? '10 jobs' : <Check aria-label="Yes" role="img" />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
  return compact ? (
    <details className="benefits-compact">
      <summary>
        Guest vs Account <ChevronDown size={16} />
      </summary>
      <p>
        Analyze your resume without creating an account. Sign in to save your results, track progress and
        compare more opportunities.
      </p>
      {table}
      {!auth && (
        <div className="benefit-actions">
          {['/register', '/login'].map((target, i) => (
            <Link
              key={target}
              to={target}
              className={i ? 'link' : 'btn secondary'}
              state={report ? { from: '/save-guest' } : null}
              onClick={() => {
                if (report) selectForSave(report)
              }}
            >
              {i ? 'Sign in' : 'Create free account'}
            </Link>
          ))}
        </div>
      )}
    </details>
  ) : (
    table
  )
}
