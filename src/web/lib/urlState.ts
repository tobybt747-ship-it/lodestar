import { useCallback, useEffect, useRef, useState } from 'react'

export type SortMode = 'original' | 'az' | 'domain'
export type Density = 'comfortable' | 'compact' | 'list'
export type ViewMode = 'all' | 'unsafe' | 'start'

export interface ViewState {
  q: string
  cat: string[] | null
  tags: string[]
  domains: string[]
  tlds: string[]
  sort: SortMode
  density: Density
  view: ViewMode
}

const CAT_SEP = '\u001f'

export const DEFAULT_VIEW: ViewState = {
  q: '',
  cat: null,
  tags: [],
  domains: [],
  tlds: [],
  sort: 'original',
  density: 'comfortable',
  view: 'all',
}

export function categoryKey(path: string[] | null): string | null {
  return path && path.length > 0 ? path.join(CAT_SEP) : null
}

export function pathMatches(itemPath: string[], selected: string[] | null): boolean {
  if (!selected || selected.length === 0) return true
  if (itemPath.length < selected.length) return false
  for (let i = 0; i < selected.length; i += 1) {
    if (itemPath[i] !== selected[i]) return false
  }
  return true
}

function isSort(value: string | null): value is SortMode {
  return value === 'original' || value === 'az' || value === 'domain'
}

function isDensity(value: string | null): value is Density {
  return value === 'comfortable' || value === 'compact' || value === 'list'
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).sort()
}

export function normalizeView(state: ViewState): ViewState {
  const view: ViewMode =
    state.view === 'unsafe' ? 'unsafe' : state.view === 'start' ? 'start' : 'all'
  const clearFilters = view !== 'all'
  return {
    q: state.q,
    cat: clearFilters ? null : state.cat && state.cat.length > 0 ? state.cat : null,
    tags: clearFilters ? [] : unique(state.tags),
    domains: clearFilters ? [] : unique(state.domains),
    tlds: clearFilters ? [] : unique(state.tlds),
    sort: isSort(state.sort) ? state.sort : 'original',
    density: isDensity(state.density) ? state.density : 'comfortable',
    view,
  }
}

export function readUrlState(): ViewState {
  const params = new URLSearchParams(window.location.search)
  const catRaw = params.get('cat')
  const cat = catRaw ? catRaw.split('~').filter(Boolean) : null
  const tags = params.get('tags')?.split(',').filter(Boolean) ?? []
  const domains = params.get('domains')?.split(',').filter(Boolean) ?? []
  const tlds = params.get('tlds')?.split(',').filter(Boolean) ?? []
  return normalizeView({
    q: params.get('q') ?? '',
    cat,
    tags,
    domains,
    tlds,
    sort: isSort(params.get('sort')) ? (params.get('sort') as SortMode) : 'original',
    density: isDensity(params.get('density'))
      ? (params.get('density') as Density)
      : 'comfortable',
    view:
      params.get('view') === 'unsafe'
        ? 'unsafe'
        : params.get('view') === 'start'
          ? 'start'
          : 'all',
  })
}

function toSearch(state: ViewState): string {
  const params = new URLSearchParams()
  if (state.q) params.set('q', state.q)
  if (state.cat && state.cat.length > 0) params.set('cat', state.cat.join('~'))
  if (state.tags.length > 0) params.set('tags', state.tags.join(','))
  if (state.domains.length > 0) params.set('domains', state.domains.join(','))
  if (state.tlds.length > 0) params.set('tlds', state.tlds.join(','))
  if (state.sort !== 'original') params.set('sort', state.sort)
  if (state.density !== 'comfortable') params.set('density', state.density)
  if (state.view !== 'all') params.set('view', state.view)
  const query = params.toString()
  return query ? `?${query}` : ''
}

export function writeUrlState(state: ViewState, replace: boolean): void {
  const next = `${window.location.pathname}${toSearch(state)}`
  const current = `${window.location.pathname}${window.location.search}`
  if (next === current) return
  const method = replace ? 'replaceState' : 'pushState'
  window.history[method]({ ...window.history.state, fmhy: state }, '', next)
}

export function useViewState(): {
  view: ViewState
  update: (patch: Partial<ViewState>, options?: { replace?: boolean }) => void
} {
  const [view, setView] = useState<ViewState>(() => readUrlState())
  const viewRef = useRef(view)

  useEffect(() => {
    viewRef.current = view
  }, [view])

  useEffect(() => {
    const onPop = (): void => {
      const next = readUrlState()
      viewRef.current = next
      setView(next)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const update = useCallback(
    (patch: Partial<ViewState>, options: { replace?: boolean } = {}) => {
      const next = normalizeView({ ...viewRef.current, ...patch })
      viewRef.current = next
      writeUrlState(next, options.replace ?? false)
      setView(next)
    },
    [],
  )

  return { view, update }
}
