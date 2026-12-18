import { useEffect } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { Clock3, Eraser, Files, ScanText } from 'lucide-react'
import { Brand, ThemeButton } from '../components/Brand'
import { Benefits } from '../components/Benefits'
import { Alert, Loader } from '../components/Common'
import { useSession } from '../services/api'
import { clearGuest, guestDraft, startGuest, useGuest } from '../services/guest'
import '../styles/workspace.css'
import '../styles/guest.css'

export default function GuestWorkspace() {
  const session = useSession()
  const memory = useGuest()
  const location = useLocation()
  const result = memory.reports.find((row) => location.pathname.endsWith('/' + row.analysis.id))
  useEffect(() => {
    if (!session.data) startGuest()
  }, [memory.generation, session.data])
  if (session.isPending) return <Loader />
  if (session.error)
    return (
      <main className="guest-width">
        <Alert error={session.error} retry={() => session.refetch()} />
      </main>
    )
  if (session.data)
    return <Navigate replace to={location.pathname.endsWith('/compare') ? '/compare' : '/analyze'} />
  return (
    <div className="guest-space">
      <header>
        <div className="guest-width between">
          <Brand />
          <div className="row">
            <ThemeButton />
            <Link className="btn secondary" to="/login">
              Sign in
            </Link>
          </div>
        </div>
      </header>
      <div className="guest-width">
        <nav aria-label="Guest workspace" className="guest-nav">
          <NavLink to="/guest/analyze">
            <ScanText size={16} />
            Analyzer
          </NavLink>
          <NavLink to={'/guest/compare' + (memory.reports.length > 1 ? '?ranked=1' : '')}>
            <Files size={16} />
            Compare jobs
          </NavLink>
          {memory.reports.length === 1 && (
            <NavLink to={'/guest/results/' + memory.reports[0].analysis.id}>Results</NavLink>
          )}
        </nav>
        <div className="guest-limits between">
          <p>
            <Clock3 size={16} />
            <strong>Guest mode</strong> · Private to this tab for up to one hour. Refreshing clears your
            work.
          </p>
          <button className="link" onClick={clearGuest}>
            <Eraser size={15} />
            Clear session
          </button>
        </div>
        <main className="stack" key={memory.generation}>
          <Outlet context={{ account: null, draft: memory.draft, setDraft: guestDraft }} />
        </main>
        <div className="guest-benefits">
          <Benefits compact report={result?.analysis.id} />
        </div>
        <p className="guest-disclosure">
          No account history is created. A temporary browser cookie verifies guest reports.{' '}
          <Link className="link" to="/methodology#privacy">
            How your data is handled
          </Link>
        </p>
      </div>
    </div>
  )
}
