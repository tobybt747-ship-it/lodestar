import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  ApiItem,
  ApiUnsafeSite,
  Bootstrap,
  SyncStatus,
} from '../shared/types'
import { domainOf, tldOf } from '../shared/url'
import {
  ApiError,
  fetchBootstrap,
  fetchStatus,
  fetchUnsafe,
  isStaticMode,
  requestSync,
} from './lib/api'
import { formatNumber, relativeTime } from './lib/format'
import {
  buildSearchIndex,
  searchIndex,
  searchTerms,
  simpleSearch,
  type SearchIndex,
} from './lib/search'
import {
  DEFAULT_VIEW,
  useViewState,
  type Density,
  type SortMode,
} from './lib/urlState'
import { useAppearance } from './lib/appearance'
import { Header } from './components/Header'
import { SettingsPanel } from './components/SettingsPanel'
import { Results, type ResultsHandle } from './components/Results'
import { Shortcuts } from './components/Shortcuts'
import { Sidebar } from './components/Sidebar'
import { StartHereView } from './components/StartHereView'
import { SyncScreen, ErrorScreen } from './components/SyncScreen'
import { WebsiteDetail } from './components/WebsiteDetail'
import { Toast, type ToastState, type ToastTone } from './components/Toast'
import { Toolbar } from './components/Toolbar'
import { UnsafeView } from './components/UnsafeView'
import { Icon } from './components/Icon'

export function App() {
  const { view, update } = useViewState()
  const {
    appearance,
    effectiveTheme,
    setTheme,
    setFont,
    setAccent,
    setReduceMotion,
    toggleTheme,
    reset: resetAppearance,
  } = useAppearance()

  const [bootstrap, setBootstrap] = useState<Bootstrap | null>(null)
  const [status, setStatus] = useState<SyncStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [fatal, setFatal] = useState<string | null>(null)
  const [firstError, setFirstError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [manualSyncing, setManualSyncing] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [unsafeSites, setUnsafeSites] = useState<ApiUnsafeSite[]>([])
  const [unsafeLoading, setUnsafeLoading] = useState(false)
  const [unsafeError, setUnsafeError] = useState<string | null>(null)
  const [unsafeVersion, setUnsafeVersion] = useState<string | null>(null)
  const [queryInput, setQueryInput] = useState(view.q)
  const [query, setQuery] = useState(view.q)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [fuseReady, setFuseReady] = useState(false)
  const staticMode = isStaticMode

  const fuseRef = useRef<SearchIndex | null>(null)
  const resultsRef = useRef<ResultsHandle>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const toastId = useRef(0)

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    toastId.current += 1
    setToast({ id: toastId.current, message, tone })
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (window.history.scrollRestoration) window.history.scrollRestoration = 'manual'
  }, [])

  // Initial load, including the first-run polling state.
  useEffect(() => {
    let cancelled = false
    let timer = 0

    const attempt = async (): Promise<void> => {
      try {
        const data = await fetchBootstrap()
        if (cancelled) return
        setBootstrap(data)
        setStatus(data.status)
        setLoading(false)
        setFatal(null)
        setFirstError(null)
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 503) {
          setStatus(error.syncStatus)
          setLoading(false)
          setFatal(null)
          setFirstError(error.syncStatus?.status === 'error' ? error.message : null)
          const delay = error.syncStatus?.status === 'error' ? 4_000 : 1_200
          timer = window.setTimeout(() => void attempt(), delay)
        } else {
          setFatal(error instanceof Error ? error.message : 'The local index could not be loaded.')
          setLoading(false)
        }
      }
    }

    void attempt()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [reloadKey])

  // Poll status while the app is open so a background sync is reflected.
  useEffect(() => {
    if (!bootstrap || staticMode) return
    let cancelled = false
    const interval = window.setInterval(async () => {
      try {
        const next = await fetchStatus()
        if (cancelled) return
        setStatus(next)
        if (next.datasetVersion !== bootstrap.status.datasetVersion) {
          const data = await fetchBootstrap()
          if (cancelled) return
          setBootstrap(data)
          setStatus(data.status)
        }
      } catch {
        // A transient status failure must not disturb the working index.
      }
    }, 30_000)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [bootstrap, staticMode])

  // Keep the search field in sync with browser back/forward.
  useEffect(() => {
    setQueryInput(view.q)
    setQuery(view.q)
  }, [view.q])

  // Wait until typing pauses before filtering. Fuzzy search over 15k links is
  // intentionally deferred; the input itself stays instant.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(queryInput)
      if (view.q !== queryInput) update({ q: queryInput }, { replace: true })
    }, 600)
    return () => window.clearTimeout(timer)
  }, [queryInput, update])

  useEffect(() => {
    const section = view.view === 'start' ? 'Start Here' : view.cat?.[view.cat.length - 1]
    document.title = section ? `${section} · Lodestar` : 'Lodestar — a local FMHY directory'
  }, [view.cat, view.view])

  // Reset the fuzzy index when the dataset changes.
  useEffect(() => {
    fuseRef.current = null
    setFuseReady(false)
  }, [bootstrap])

  // Build Fuse lazily only after the user has actually paused on a query. This
  // avoids a background index build stealing frames while they are typing.
  useEffect(() => {
    if (!bootstrap || !query.trim() || fuseRef.current) return
    let cancelled = false
    const handle = window.setTimeout(() => {
      if (cancelled) return
      fuseRef.current = buildSearchIndex(bootstrap.items)
      setFuseReady(true)
    }, 0)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [query, bootstrap])

  useEffect(() => {
    if (view.view !== 'unsafe') return
    const version = status?.datasetVersion ?? 'unknown'
    if (unsafeVersion === version) return
    let cancelled = false
    setUnsafeLoading(true)
    setUnsafeError(null)
    fetchUnsafe()
      .then((payload) => {
        if (cancelled) return
        setUnsafeSites(payload.sites)
        setUnsafeVersion(version)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setUnsafeError(error instanceof Error ? error.message : 'The blocklist could not be loaded.')
        setUnsafeVersion(version)
      })
      .finally(() => {
        if (!cancelled) setUnsafeLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [view.view, status?.datasetVersion, unsafeVersion])

  const items = bootstrap?.items ?? []
  const tagDefs = bootstrap?.tags ?? []

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of items) {
      for (const tag of item.tags) {
        if (tag.confidence >= 0.55) counts.set(tag.id, (counts.get(tag.id) ?? 0) + 1)
      }
    }
    return counts
  }, [items])

  const domainCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of items) {
      const domain = domainOf(item.url)
      if (!domain) continue
      counts.set(domain, (counts.get(domain) ?? 0) + 1)
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [items])

  const tldCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of items) {
      const tld = tldOf(domainOf(item.url))
      if (!tld) continue
      counts.set(tld, (counts.get(tld) ?? 0) + 1)
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [items])

  const hasFilters = Boolean(
    view.cat || view.tags.length > 0 || view.domains.length > 0 || view.tlds.length > 0,
  )

  const facetFiltered = useMemo(() => {
    if (!hasFilters) return items
    const tagSet = new Set(view.tags)
    const domainSet = new Set(view.domains)
    const tldSet = new Set(view.tlds)
    return items.filter((item) => {
      if (view.cat && !item.sections.some((section) => {
        if (section.length < view.cat!.length) return false
        for (let i = 0; i < view.cat!.length; i += 1) {
          if (section[i] !== view.cat![i]) return false
        }
        return true
      })) return false
      if (tagSet.size > 0) {
        const itemTags = new Set(
          item.tags.filter((tag) => tag.confidence >= 0.55).map((tag) => tag.id),
        )
        for (const tag of tagSet) if (!itemTags.has(tag)) return false
      }
      const domain = domainOf(item.url)
      if (domainSet.size > 0 && !domainSet.has(domain)) return false
      if (tldSet.size > 0 && !tldSet.has(tldOf(domain))) return false
      return true
    })
  }, [items, hasFilters, view.cat, view.tags, view.domains, view.tlds])

  const allowedIds = useMemo(() => new Set(facetFiltered.map((item) => item.id)), [facetFiltered])

  const searched = useMemo(() => {
    if (!query.trim()) return facetFiltered
    if (fuseRef.current) return searchIndex(fuseRef.current, query, allowedIds)
    return simpleSearch(facetFiltered, query)
  }, [query, facetFiltered, allowedIds, fuseReady])

  const sorted = useMemo(() => {
    const copy = [...searched]
    if (view.sort === 'az') {
      copy.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }))
    } else if (view.sort === 'domain') {
      copy.sort(
        (a, b) =>
          domainOf(a.url).localeCompare(domainOf(b.url)) || a.title.localeCompare(b.title),
      )
    } else {
      copy.sort((a, b) => a.order - b.order)
    }
    return copy
  }, [searched, view.sort])

  const terms = useMemo(() => searchTerms(query), [query])

  const unsafeTerms = terms
  const unsafeFilteredCount = useMemo(() => {
    if (view.view !== 'unsafe') return 0
    return unsafeSites.filter((site) => {
      if (unsafeTerms.length === 0) return true
      const text = [site.name, ...site.aliases, site.description, site.section.join(' ')]
        .join(' ')
        .toLowerCase()
      return unsafeTerms.every((term) => text.includes(term))
    }).length
  }, [unsafeSites, unsafeTerms, view.view])

  useEffect(() => {
    setSelectedId(null)
  }, [query, view.cat, view.tags, view.domains, view.tlds, view.view])

  const copyItem = useCallback(
    async (item: ApiItem) => {
      try {
        await navigator.clipboard.writeText(item.url)
        showToast(`Copied ${item.title}`, 'success')
      } catch {
        try {
          const area = document.createElement('textarea')
          area.value = item.url
          area.style.position = 'fixed'
          area.style.opacity = '0'
          document.body.appendChild(area)
          area.select()
          document.execCommand('copy')
          area.remove()
          showToast(`Copied ${item.title}`, 'success')
        } catch {
          showToast('Could not copy the link. Your browser blocked clipboard access.', 'error')
        }
      }
    },
    [showToast],
  )

  const selected = sorted.find((item) => item.id === selectedId) ?? null
  const detailItem = items.find((item) => item.id === detailId) ?? null

  const openSelected = useCallback(() => {
    if (!selected) return
    window.open(selected.url, '_blank', 'noopener,noreferrer')
  }, [selected])

  const moveSelection = useCallback(
    (delta: number) => {
      if (sorted.length === 0) return
      const current = selectedId === null ? -1 : sorted.findIndex((item) => item.id === selectedId)
      const nextIndex =
        current === -1
          ? delta > 0
            ? 0
            : sorted.length - 1
          : Math.max(0, Math.min(sorted.length - 1, current + delta))
      const next = sorted[nextIndex]
      if (next) setSelectedId(next.id)
    },
    [sorted, selectedId],
  )

  const clearAll = useCallback(() => {
    setQueryInput('')
    setQuery('')
    setSelectedId(null)
    setDetailId(null)
    update(DEFAULT_VIEW)
    searchRef.current?.focus()
  }, [update])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable === true

      if (detailItem || settingsOpen) return

      if (event.key === 'Escape') {
        if (shortcutsOpen) {
          setShortcutsOpen(false)
          event.preventDefault()
          return
        }
        if (drawerOpen) {
          setDrawerOpen(false)
          event.preventDefault()
          return
        }
        if (typing) {
          setQueryInput('')
          setQuery('')
          update({ q: '' }, { replace: true })
          target?.blur()
          event.preventDefault()
          return
        }
        if (selectedId !== null) {
          setSelectedId(null)
          event.preventDefault()
          return
        }
        if (queryInput) {
          setQueryInput('')
          setQuery('')
          update({ q: '' }, { replace: true })
          event.preventDefault()
        }
        return
      }

      if (shortcutsOpen) return
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return

      if (event.key === '/') {
        event.preventDefault()
        if (view.view === 'start') update({ view: 'all' })
        window.setTimeout(() => searchRef.current?.focus(), 30)
        return
      }
      if (event.key === '?') {
        event.preventDefault()
        setShortcutsOpen(true)
        return
      }
      if (event.key === 't') {
        event.preventDefault()
        toggleTheme()
        return
      }
      if (view.view === 'start') return
      if (event.key === 'j' || event.key === 'ArrowDown') {
        event.preventDefault()
        moveSelection(1)
        return
      }
      if (event.key === 'k' || event.key === 'ArrowUp') {
        event.preventDefault()
        moveSelection(-1)
        return
      }
      if (event.key === 'Enter' && selected) {
        event.preventDefault()
        setDetailId(selected.id)
        return
      }
      if (event.key === 'o' && selected) {
        event.preventDefault()
        openSelected()
        return
      }
      if (event.key === 'c' && selected) {
        event.preventDefault()
        void copyItem(selected)
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    shortcutsOpen,
    drawerOpen,
    selectedId,
    queryInput,
    selected,
    moveSelection,
    openSelected,
    copyItem,
    toggleTheme,
    update,
    view.view,
    detailItem,
    settingsOpen,
  ])

  const syncing = manualSyncing || status?.status === 'syncing'

  const handleRefresh = useCallback(async () => {
    if (syncing) return
    setManualSyncing(true)
    try {
      const result = await requestSync()
      setStatus(result.status)
      if (result.ok) {
        if (result.added > 0 || result.removed > 0 || result.changedFiles > 0) {
          const data = await fetchBootstrap()
          setBootstrap(data)
          setStatus(data.status)
          setUnsafeSites([])
          setUnsafeVersion(null)
        }
        if (result.upToDate) {
          showToast('Up to date — no changes upstream.', 'success')
        } else {
          const parts: string[] = []
          if (result.added) parts.push(`${formatNumber(result.added)} added`)
          if (result.removed) parts.push(`${formatNumber(result.removed)} removed`)
          showToast(parts.length > 0 ? parts.join(', ') : 'Index refreshed.', 'success')
        }
      } else {
        showToast(`Sync failed — still serving the last good snapshot. ${result.message}`, 'error')
      }
    } catch (error) {
      showToast(
        error instanceof Error
          ? `Sync failed — ${error.message}`
          : 'Sync failed — still serving the last good snapshot.',
        'error',
      )
    } finally {
      setManualSyncing(false)
    }
  }, [syncing, showToast])

  const handleFirstRetry = useCallback(async () => {
    setRetrying(true)
    setFirstError(null)
    try {
      const result = await requestSync()
      setStatus(result.status)
      if (!result.ok) {
        setFirstError(result.message)
      } else {
        setReloadKey((value) => value + 1)
      }
    } catch (error) {
      setFirstError(error instanceof Error ? error.message : 'The sync could not be started.')
    } finally {
      setRetrying(false)
    }
  }, [])

  const selectCat = useCallback(
    (path: string[] | null) => {
      setDetailId(null)
      update({ cat: path, view: 'all' })
    },
    [update],
  )

  const openUnsafe = useCallback(() => {
    setDetailId(null)
    update({ view: 'unsafe', cat: null, tags: [], domains: [], tlds: [] })
  }, [update])

  const openStart = useCallback(() => {
    setDetailId(null)
    update({ view: 'start', cat: null, tags: [], domains: [], tlds: [] })
  }, [update])

  const searchFromStart = useCallback(
    (value: string) => {
      setQueryInput(value)
      setQuery(value)
      update({ view: 'all', q: value, cat: null, tags: [], domains: [], tlds: [] })
      window.setTimeout(() => searchRef.current?.focus(), 40)
    },
    [update],
  )

  const applyQueryNow = useCallback(() => {
    setQuery(queryInput)
    update({ q: queryInput }, { replace: true })
  }, [queryInput, update])

  const toggleTag = useCallback(
    (id: string) => {
      const next = view.tags.includes(id)
        ? view.tags.filter((tag) => tag !== id)
        : [...view.tags, id]
      update({ tags: next })
    },
    [view.tags, update],
  )

  const toggleDomain = useCallback(
    (domain: string) => {
      const next = view.domains.includes(domain)
        ? view.domains.filter((value) => value !== domain)
        : [...view.domains, domain]
      update({ domains: next })
    },
    [view.domains, update],
  )

  const toggleTld = useCallback(
    (tld: string) => {
      const next = view.tlds.includes(tld)
        ? view.tlds.filter((value) => value !== tld)
        : [...view.tlds, tld]
      update({ tlds: next })
    },
    [view.tlds, update],
  )

  const setSort = useCallback((sort: SortMode) => update({ sort }), [update])
  const setDensity = useCallback((density: Density) => update({ density }), [update])

  const onQueryChange = (value: string): void => {
    setQueryInput(value)
    if (value === '') {
      setQuery('')
      update({ q: '' }, { replace: true })
    }
  }

  if (loading) {
    return (
      <>
        <h1 className="sr-only">Lodestar</h1>
        <SyncScreen status={status} error={null} retrying={false} onRetry={handleFirstRetry} />
      </>
    )
  }

  if (!bootstrap) {
    if (fatal) return <ErrorScreen message={fatal} onRetry={() => setReloadKey((value) => value + 1)} />
    if (status?.status === 'error' || firstError) {
      return (
        <SyncScreen
          status={status}
          error={status?.status === 'error' ? firstError : null}
          retrying={retrying}
          onRetry={handleFirstRetry}
        />
      )
    }
    return (
      <SyncScreen
        status={status}
        error={null}
        retrying={false}
        onRetry={handleFirstRetry}
      />
    )
  }

  const liveStatus = status ?? bootstrap.status
  const resetKey = `${query}|${view.cat?.join('|') ?? ''}|${view.tags.join(',')}|${view.domains.join(
    ',',
  )}|${view.tlds.join(',')}|${view.sort}|${view.density}|${view.view}`

  return (
    <div className={`app-shell${drawerOpen ? ' drawer-open' : ''}`}>
      <h1 className="sr-only">Lodestar — a local FMHY directory browser</h1>
      <Header
        status={liveStatus}
        syncing={Boolean(syncing)}
        staticMode={staticMode}
        theme={effectiveTheme}
        now={now}
        onToggleTheme={toggleTheme}
        onRefresh={handleRefresh}
        onShortcuts={() => setShortcutsOpen(true)}
        onSettings={() => setSettingsOpen(true)}
        onOpenDrawer={() => setDrawerOpen(true)}
        onHome={clearAll}
      />

      <div className="app-body">
        <Sidebar
          categories={bootstrap.categories}
          total={items.length}
          unsafeCount={liveStatus.unsafeCount}
          activeCat={view.cat}
          unsafeActive={view.view === 'unsafe'}
          startActive={view.view === 'start'}
          onSelectCat={selectCat}
          onUnsafe={openUnsafe}
          onStart={openStart}
          onClose={() => setDrawerOpen(false)}
        />

        <main className="workspace">
          {view.view === 'start' ? (
            <StartHereView
              categories={bootstrap.categories}
              total={items.length}
              unsafeCount={liveStatus.unsafeCount}
              onSelectCat={selectCat}
              onAllLinks={() => update({ view: 'all' })}
              onSearch={searchFromStart}
              onUnsafe={openUnsafe}
            />
          ) : (
            <>
          <Toolbar
            queryInput={queryInput}
            searchRef={searchRef}
            total={items.length}
            resultCount={view.view === 'unsafe' ? unsafeFilteredCount : sorted.length}
            onQueryChange={onQueryChange}
            searchPending={queryInput !== query}
            onSubmitQuery={applyQueryNow}
            onClearQuery={() => {
              setQueryInput('')
              setQuery('')
              update({ q: '' }, { replace: true })
              searchRef.current?.focus()
            }}
            sort={view.sort}
            onSort={setSort}
            density={view.density}
            onDensity={setDensity}
            activeCat={view.cat}
            onClearCat={() => update({ cat: null })}
            tags={view.tags}
            tagDefs={tagDefs}
            tagCounts={tagCounts}
            onToggleTag={toggleTag}
            domains={view.domains}
            domainCounts={domainCounts}
            onToggleDomain={toggleDomain}
            tlds={view.tlds}
            tldCounts={tldCounts}
            onToggleTld={toggleTld}
            onClearFilters={clearAll}
            hasFilters={hasFilters}
            unsafeView={view.view === 'unsafe'}
          />

          {view.view === 'unsafe' ? (
            <UnsafeView
              sites={unsafeSites}
              query={query}
              terms={terms}
              loading={unsafeLoading}
              error={unsafeError}
              onClear={() => {
                setQueryInput('')
                setQuery('')
                update({ q: '' }, { replace: true })
              }}
              onRetry={() => {
                setUnsafeVersion(null)
                setUnsafeSites([])
              }}
            />
          ) : (
            <Results
              ref={resultsRef}
              items={sorted}
              notes={bootstrap.notes}
              density={view.density}
              sort={view.sort}
              activeCat={view.cat}
              query={query}
              terms={terms}
              tagDefs={tagDefs}
              selectedId={selectedId}
              resetKey={resetKey}
              onSelect={(item) => setSelectedId(item.id)}
              onOpenDetail={(item) => {
                setSelectedId(item.id)
                setDetailId(item.id)
              }}
              onCopy={(item) => void copyItem(item)}
              onTag={toggleTag}
              onDomain={toggleDomain}
              onUnsafeView={openUnsafe}
              onClearFilters={clearAll}
              hasFilters={hasFilters}
            />
          )}
            </>
          )}
        </main>
      </div>

      <footer className="app-footer">
        <div className="footer-left">
          <span className="footer-mark">
            <Icon name="database" size={12} />
          </span>
          <span>
            Local mirror of{' '}
            <a href="https://fmhy.net" target="_blank" rel="noreferrer">
              FMHY
            </a>
            <span className="footer-license">
              . Content © FMHY contributors; site code{' '}
              <a
                href="https://github.com/fmhy/edit/blob/main/docs/.vitepress/LICENSE"
                target="_blank"
                rel="noreferrer"
              >
                Apache-2.0
              </a>
              .
            </span>
          </span>
        </div>
        <div className="footer-right">
          <span title={liveStatus.lastSyncAt ?? undefined}>
            Synced {relativeTime(liveStatus.lastSyncAt, now)}
          </span>
          <span className="footer-dot" aria-hidden="true" />
          <span>{formatNumber(liveStatus.itemCount)} links</span>
          <span className="footer-dot" aria-hidden="true" />
          <a href="https://github.com/fmhy/edit" target="_blank" rel="noreferrer">
            Source <Icon name="external" size={10} />
          </a>
        </div>
      </footer>

      {drawerOpen ? (
        <button
          type="button"
          className="drawer-scrim"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close categories"
        />
      ) : null}

      {detailItem ? (
        <WebsiteDetail
          item={detailItem}
          tagDefs={tagDefs}
          onClose={() => setDetailId(null)}
          onCopy={(item) => void copyItem(item)}
          onSelectCat={selectCat}
          onToggleTag={toggleTag}
          onToggleDomain={toggleDomain}
          onToggleTld={toggleTld}
          onUnsafeView={openUnsafe}
        />
      ) : null}

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        appearance={appearance}
        effectiveTheme={effectiveTheme}
        density={view.density}
        onTheme={setTheme}
        onFont={setFont}
        onAccent={setAccent}
        onDensity={setDensity}
        onReduceMotion={setReduceMotion}
        onReset={resetAppearance}
      />
      <Shortcuts open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}
