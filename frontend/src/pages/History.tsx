import { Link, useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  History as HistoryIcon,
  Search,
  SearchX,
} from 'lucide-react'
import { Alert, Empty, Loader, RoleSelect } from '../components/Common'
import { ConfirmDelete, EntryList, PageHeading } from '../components/WorkUI'
import { api } from '../services/api'
import { useWorkspace } from '../services/workspace'
import type { HistoryData, Summary } from '../types'
import '../styles/dashboard.css'

const sortOptions = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'highest', label: 'Highest match' },
  { value: 'lowest', label: 'Lowest match' },
]
const bands = [
  { value: 'all', label: 'All scores' },
  { value: 'strong', label: 'Strong · 75–100%' },
  { value: 'partial', label: 'Partial · 45–74.9%' },
  { value: 'limited', label: 'Limited · <45%' },
]
const pageSize = 10
export default function History({ favorites = false }: { favorites?: boolean }) {
  const [paramsFromRoute] = useSearchParams()
  const [search, setSearch] = useState(''),
    [sort, setSort] = useState(paramsFromRoute.get('sort') === 'highest' ? 'highest' : 'newest'),
    [band, setBand] = useState('all'),
    [page, setPage] = useState(1)
  const [target, confirm] = useState<Summary | null>(null)
  const { draft, setDraft } = useWorkspace()
  const client = useQueryClient()
  const params = new URLSearchParams({
    q: search,
    favorites_only: String(favorites),
    sort,
    band,
    page: String(page),
    limit: String(pageSize),
  })
  const query = useQuery({
    queryKey: ['account', 'history', favorites, search, sort, band, page],
    queryFn: () => api<HistoryData>('/analyses?' + params),
  })
  const data = query.data
  function change(fn: (value: string) => void, value: string) {
    fn(value)
    setPage(1)
  }
  async function remove() {
    if (!target) return
    await api('/analyses/' + target.id, 'DELETE')
    if (draft?.analysisId === target.id) setDraft(null)
    client.removeQueries({ queryKey: ['account', 'analysis', target.id] })
    if (data?.items.length === 1 && page > 1) setPage(page - 1)
    await client.invalidateQueries({ queryKey: ['account'] })
  }
  return (
    <>
      <PageHeading
        title={favorites ? 'Favorite opportunities' : 'Analysis history'}
        subtitle={
          favorites
            ? 'Your shortlist of bookmarked roles. Removing a bookmark keeps the original report.'
            : 'Find a saved report by role, company or compatibility.'
        }
      >
        <Link className="btn secondary" to={favorites ? '/history' : '/favorites'}>
          {favorites ? <HistoryIcon size={17} /> : <Bookmark size={17} />}
          {favorites ? 'View all reports' : 'View favorites'}
        </Link>
      </PageHeading>
      <div className="panel library-panel">
        <div className="history-controls">
          <label className="search-input">
            <Search size={17} />
            <input
              aria-label="Search by role or company"
              type="search"
              maxLength={100}
              className="control"
              value={search}
              placeholder="Search role or company"
              onChange={(e) => change(setSearch, e.target.value)}
            />
          </label>
          <RoleSelect
            label="Filter scores"
            value={band}
            onChange={(v) => change(setBand, v)}
            options={bands}
          />
          <RoleSelect
            label="Sort analyses"
            value={sort}
            onChange={(v) => change(setSort, v)}
            options={sortOptions}
          />
        </div>
        {data && (search || band !== 'all') && data.total > 0 && (
          <div className="between filtered-count">
            <span role="status">
              {data.total} {data.total === 1 ? 'report matches' : 'reports match'} your filters
            </span>
            <button
              className="link"
              type="button"
              onClick={() => {
                setSearch('')
                change(setBand, 'all')
              }}
            >
              Clear filters
            </button>
          </div>
        )}
        {query.error ? (
          <div className="padded">
            <Alert error={query.error} retry={() => query.refetch()} />
          </div>
        ) : !data ? (
          <Loader compact />
        ) : data.items.length ? (
          <>
            <EntryList items={data.items} remove={confirm} />
            <div className="history-foot between">
              <span>
                {(page - 1) * pageSize + 1}–{(page - 1) * pageSize + data.items.length} of {data.total}
              </span>
              {data.total > pageSize && (
                <div className="row">
                  <button
                    className="icon-btn"
                    disabled={page <= 1}
                    aria-label="Previous page"
                    onClick={() => setPage(page - 1)}
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <span>Page {page}</span>
                  <button
                    className="icon-btn"
                    disabled={data.total <= page * pageSize}
                    aria-label="Next page"
                    onClick={() => setPage(page + 1)}
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
              )}
            </div>
          </>
        ) : page > 1 ? (
          <Empty icon={HistoryIcon} title="You’ve reached the end">
            <button type="button" className="link" onClick={() => setPage(page - 1)}>
              Return to the previous page
            </button>
          </Empty>
        ) : search || band !== 'all' ? (
          <Empty icon={SearchX} title="No matches for these filters">
            Try a different search or{' '}
            <button
              type="button"
              className="link"
              onClick={() => {
                setSearch('')
                setBand('all')
                setPage(1)
              }}
            >
              reset filters
            </button>
            .
          </Empty>
        ) : favorites ? (
          <Empty icon={Bookmark} title="Your shortlist is empty" action="Browse history" to="/history">
            Bookmark the opportunities you want to revisit.
          </Empty>
        ) : (
          <Empty icon={HistoryIcon} title="No saved reports" action="Analyze a resume">
            Your completed analyses will be available here.
          </Empty>
        )}
      </div>
      {target && (
        <ConfirmDelete
          title="Delete analysis?"
          description={
            'This removes the report, favorite and related roadmap steps for ' +
            target.role +
            (target.company ? ' at ' + target.company : '') +
            '.'
          }
          action={remove}
          close={() => confirm(null)}
        />
      )}
    </>
  )
}
