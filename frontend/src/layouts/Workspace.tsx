import { AppearancePicker, Feedback } from '../components/AccountControls'
import { Commands } from '../components/Commands'
import { Bookmark, Route as RoadmapIcon } from 'lucide-react'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import * as Dialog from '@radix-ui/react-dialog'
import * as Menu from '@radix-ui/react-dropdown-menu'
import {
  ArrowLeftRight,
  BookOpen,
  Boxes,
  ChevronDown,
  ChevronRight,
  CircleUserRound,
  History,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings2,
  Target,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { Alert, Loader } from '../components/Common'
import { useLogout, useSession } from '../services/api'
import type { Draft, WorkspaceContext } from '../services/workspace'
import type { Account } from '../types'
import '../styles/workspace.css'

const navigation = [
  ['Dashboard', '/dashboard', LayoutDashboard],
  ['Compare jobs', '/compare', ArrowLeftRight],
  ['Skill gaps', '/skills', Target],
  ['Model comparison', '/models', Boxes],
  ['History', '/history', History],
  ['Favorites', '/favorites', Bookmark],
  ['Roadmap', '/roadmap', RoadmapIcon],
] as const
const extra = [
  ['Methodology', '/methodology', BookOpen],
  ['Settings', '/settings', Settings2],
] as const
const titles: Record<string, string> = {
  ...Object.fromEntries([...navigation, ...extra].map(([label, path]) => [path, label])),
  '/analyze': 'New analysis',
}

const actions = [['New analysis', '/analyze', Plus], ...navigation, ...extra] as const

function Side({
  close,
  compact = false,
  collapse,
}: {
  close?: () => void
  compact?: boolean
  collapse?: () => void
}) {
  const renderLink = ([name, path, Icon]: (typeof navigation)[number] | (typeof extra)[number]) => (
    <NavLink
      to={path}
      onClick={close}
      className="side-link"
      key={path}
      title={compact ? name : undefined}
      aria-label={name}
    >
      <Icon size={19} />
      <span>{name}</span>
    </NavLink>
  )
  return (
    <div className="side-body">
      <div className="side-brand">
        {compact ? (
          <Link to="/dashboard" aria-label="Dashboard">
            <img src="/mark.svg" width={37} alt="" />
          </Link>
        ) : (
          <Brand to="/dashboard" onClick={close} />
        )}
        {close && (
          <button className="icon-btn" aria-label="Close navigation" onClick={close}>
            <X size={20} />
          </button>
        )}
      </div>
      <div className="side-content">
        <Link
          to="/analyze"
          className="btn primary side-primary"
          aria-label="New analysis"
          title="New analysis"
          onClick={close}
        >
          <Plus size={19} />
          <span>New analysis</span>
        </Link>
        <nav aria-label="Workspace">
          {!compact && <span className="nav-heading">Workspace</span>}
          {navigation.slice(0, 4).map(renderLink)}
          {!compact && <span className="nav-heading">Library</span>}
          {navigation.slice(4).map(renderLink)}
        </nav>
        <nav aria-label="More" className="side-bottom">
          {extra.map(renderLink)}
          {collapse && (
            <button
              className="side-link"
              onClick={collapse}
              title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {compact ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
              <span>Collapse sidebar</span>
            </button>
          )}
        </nav>
      </div>
    </div>
  )
}

function UserMenu({ account, onLogout }: { account: Account; onLogout: () => void }) {
  const initials = account.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
  return (
    <Menu.Root>
      <Menu.Trigger aria-label="Profile menu" className="user-menu">
        <span className="avatar">{initials}</span>
        <span>{account.name}</span>
        <ChevronDown size={15} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="menu-panel" sideOffset={10} align="end">
          <Menu.Label>
            <strong>{account.name}</strong>
            <span>{account.email}</span>
          </Menu.Label>
          <Menu.Separator />
          <Menu.Item asChild>
            <Link to="/settings">
              <CircleUserRound size={17} />
              Profile & settings
            </Link>
          </Menu.Item>
          <Menu.Item asChild>
            <Link to="/history">
              <History size={17} />
              Saved analyses
            </Link>
          </Menu.Item>
          <Menu.Separator />
          <Menu.Item onSelect={onLogout}>
            <LogOut size={17} />
            Log out
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}

function AccountSpace({ account }: { account: Account }) {
  const { pathname } = useLocation()
  const [mobile, showMobile] = useState(false)
  const [compact, setCompact] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<unknown>()
  const sessionClient = useQueryClient()
  const logout = useLogout()
  // Changing account unmounts this whole tree, including its cache and any in-memory resume.
  const [privateClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 20_000 } } }),
  )
  const value: WorkspaceContext = {
    account,
    draft,
    setDraft,
    logout,
    updateAccount: (user) => sessionClient.setQueryData(['session'], user),
  }
  return (
    <QueryClientProvider client={privateClient}>
      <div className={'workspace' + (compact ? ' compact-side' : '')}>
        <a href="#work" className="skip-link">
          Skip to content
        </a>
        <aside className="desktop-side">
          <Side compact={compact} collapse={() => setCompact(!compact)} />
        </aside>
        <div className="work-area">
          <header className="work-header">
            <div className="work-breadcrumb">
              <Dialog.Root open={mobile} onOpenChange={showMobile}>
                <Dialog.Trigger aria-label="Open navigation" className="icon-btn mobile-side-trigger">
                  <MenuIcon size={21} />
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="overlay" />
                  <Dialog.Content className="mobile-drawer" aria-describedby={undefined}>
                    <Dialog.Title className="sr-only">Navigation</Dialog.Title>
                    <Side close={() => showMobile(false)} />
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
              <Link to="/dashboard">Workspace</Link>
              <ChevronRight size={14} />
              <span>{titles[pathname] ?? 'Match results'}</span>
            </div>
            <div className="work-tools">
              <Commands items={actions} />
              <AppearancePicker />
              <UserMenu account={account} onLogout={() => void logout().catch(setError)} />
            </div>
          </header>
          <main id="work" className="work-content">
            {!!error && <Alert error={error} />}
            <Outlet context={value} />
            <Feedback />
          </main>
        </div>
      </div>
    </QueryClientProvider>
  )
}

export default function Workspace() {
  const session = useSession()
  const location = useLocation()
  if (session.isPending) return <Loader text="Opening your workspace…" />
  if (session.error)
    return (
      <div className="empty">
        <Alert error={session.error} retry={() => session.refetch()} />
      </div>
    )
  if (!session.data)
    return <Navigate replace to="/login" state={{ from: location.pathname + location.search }} />
  return <AccountSpace key={session.data.id} account={session.data} />
}
