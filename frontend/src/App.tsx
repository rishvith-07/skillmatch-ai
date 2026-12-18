import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Loader, NotFound } from './components/Common'
import { sessionChannel } from './services/api'
import { checkExpiry, clearGuest } from './services/guest'
import Landing from './pages/Landing'
const Methodology = lazy(() => import('./pages/Methodology'))
const GuestWorkspace = lazy(() => import('./layouts/GuestWorkspace'))
const SaveGuest = lazy(() => import('./pages/SaveGuest'))
import './styles/common.css'
import './styles/public.css'

const Auth = lazy(() => import('./pages/Auth'))
const Workspace = lazy(() => import('./layouts/Workspace'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const History = lazy(() => import('./pages/History'))
const Analyze = lazy(() => import('./pages/Analyze'))
const Results = lazy(() => import('./pages/Results'))
const Roadmap = lazy(() => import('./pages/Roadmap'))
const Skills = lazy(() => import('./pages/Skills'))
const Models = lazy(() => import('./pages/Models'))
const Compare = lazy(() => import('./pages/Compare'))
const Settings = lazy(() => import('./pages/Settings'))

class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <main className="not-found">
        <h1>This page couldn’t load.</h1>
        <p>Reload to try again. Your saved analyses are still available.</p>
        <button className="btn primary" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </main>
    ) : (
      this.props.children
    )
  }
}

function NavigationEvents() {
  const { pathname, hash } = useLocation()
  const client = useQueryClient()
  useEffect(() => {
    const expire = () => {
      clearGuest()
      void client.cancelQueries({ queryKey: ['session'] })
      client.removeQueries({ queryKey: ['account'] })
      client.setQueryData(['session'], null)
    }
    const sync = (event: MessageEvent) => {
      if (event.data === 'logout') expire()
      else if (event.data === 'refresh') {
        clearGuest()
        void client.invalidateQueries({ queryKey: ['session'] })
      }
    }
    sessionChannel?.addEventListener('message', sync)
    window.addEventListener('session-expired', expire)
    window.addEventListener('pageshow', checkExpiry)
    window.addEventListener('pagehide', clearGuest)
    document.addEventListener('visibilitychange', checkExpiry)
    return () => {
      sessionChannel?.removeEventListener('message', sync)
      window.removeEventListener('session-expired', expire)
      window.removeEventListener('pageshow', checkExpiry)
      window.removeEventListener('pagehide', clearGuest)
      document.removeEventListener('visibilitychange', checkExpiry)
    }
  }, [client])
  useEffect(() => {
    const label =
      pathname === '/'
        ? 'Resume & job analysis'
        : pathname.split('/')[1].replace(/^./, (s) => s.toUpperCase())
    document.title = label + ' · SkillMatch AI'
    if (hash)
      requestAnimationFrame(() =>
        document.getElementById(hash.slice(1))?.scrollIntoView({
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        }),
      )
    else window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}
export default function App() {
  return (
    <PageBoundary>
      <NavigationEvents />
      <Suspense fallback={<Loader />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/methodology" element={<Methodology />} />
          <Route path="/login" element={<Auth key="login" />} />
          <Route path="/register" element={<Auth key="register" signup />} />
          <Route path="/save-guest" element={<SaveGuest />} />
          <Route path="/guest" element={<GuestWorkspace />}>
            <Route index element={<Analyze />} />
            <Route path="analyze" element={<Analyze />} />
            <Route path="results/:id" element={<Results />} />
            <Route path="compare" element={<Compare />} />
            <Route path="skills" element={<Skills />} />
            <Route path="models" element={<Models />} />
          </Route>
          <Route element={<Workspace />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/history" element={<History key="all" />} />
            <Route path="/favorites" element={<History key="favorites" favorites />} />
            <Route path="/roadmap" element={<Roadmap />} />
            <Route path="/analyze" element={<Analyze />} />
            <Route path="/results/:id" element={<Results />} />
            <Route path="/skills" element={<Skills />} />
            <Route path="/models" element={<Models />} />
            <Route path="/compare" element={<Compare />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </PageBoundary>
  )
}
