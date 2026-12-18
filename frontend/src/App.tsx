import { Component, Suspense, useEffect, type ReactNode } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Loader, NotFound } from './components/Common'
import Landing from './pages/Landing'
import Auth from './pages/Auth'
import Methodology from './pages/Methodology'
import './styles/common.css'
import './styles/public.css'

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
      client.removeQueries({ queryKey: ['account'] })
      client.setQueryData(['session'], null)
    }
    window.addEventListener('session-expired', expire)
    return () => window.removeEventListener('session-expired', expire)
  }, [client])
  useEffect(() => {
    const label =
      pathname === '/'
        ? 'Resume & job analysis'
        : pathname.split('/')[1].replace(/^./, (s) => s.toUpperCase())
    document.title = label + ' · SkillMatch AI'
    if (hash)
      requestAnimationFrame(() =>
        document
          .getElementById(hash.slice(1))
          ?.scrollIntoView({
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
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </PageBoundary>
  )
}
