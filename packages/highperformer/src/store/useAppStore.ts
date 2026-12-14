import { create } from 'zustand'
import { AnnDataStore, GENE_SYMBOL_COLUMNS } from '@cbioportal-cell-explorer/zarrstore'
import type { ArrayResult } from '@cbioportal-cell-explorer/zarrstore'
import { WorkerPool } from '../pool/WorkerPool'
import { flushSummaryQueue } from '../hooks/summaryScheduler'
import UniversalWorker from '../workers/universal.worker.ts?worker'
import type { ColorBufferResponse } from '../workers/colorBuffer.schemas'
import type { RGB } from '../utils/colors'
import type { FacetDef } from '../utils/facets'
import { facetValuesFor, facetDefsFrom, type ObsColumn } from '../utils/facetsFromMetadata'
import { OBS_CONTINUOUS_SCALE_NAME } from '../utils/colors'
import { encodeCategories, MAX_CATEGORIES, classifyCardinality, CATEGORY_LEGEND_LIST_CAP } from '../utils/categoryEncoding'

export interface EmbeddingBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

export interface EmbeddingData {
  positions: Float32Array
  numPoints: number
  bounds: EmbeddingBounds
}

import type { components } from '@cbioportal-cell-explorer/api-client'
import type { CollectionAttribution } from '../utils/attribution'
import { classifyHttpFailure, type DatasetLoadError } from './datasetLoadError'
import type { PendingViewport } from '../utils/viewport'

export type BackendInfo = components['schemas']['InfoResponse']
export type User = components['schemas']['User']

export type ColorMode = 'category' | 'gene' | 'obs-continuous'

// Selection types
export type SelectionTool = 'pan' | 'rectangle' | 'lasso'
export type SelectionDisplayMode = 'dim' | 'hide'

export interface SpatialSelectionGroup {
  id: number
  type: 'rectangle' | 'lasso'
  polygon: [number, number][]
  indices: Uint32Array
  color: [number, number, number]
}

export interface CustomSelectionGroup {
  id: number
  type: 'custom'
  column: string
  ids: string[]
  unmatchedIds: string[]
  indices: Uint32Array
  color: [number, number, number]
}

export interface ExpressionSelectionGroup {
  id: number
  type: 'expression'
  gene: string  // canonical var index (Ensembl ID or whatever varNames uses)
  min: number | null
  max: number | null
  indices: Uint32Array
  color: [number, number, number]
}

export type SelectionGroup =
  | SpatialSelectionGroup
  | CustomSelectionGroup
  | ExpressionSelectionGroup

export interface AppState {
  // Dataset
  datasetUrl: string | null
  datasetSlug: string | null
  /** The dataset's name during an admin store preview (from the preview GET). */
  previewDatasetName: string | null
  adata: AnnDataStore | null
  loading: boolean

  // Metadata derived from adata (cached on load)
  nObs: number | null
  nVar: number | null
  obsmKeys: string[]

  // Embedding selection
  selectedEmbedding: string | null

  // Rendering controls
  pointRadius: number
  opacity: number
  antialiasing: boolean
  collisionEnabled: boolean
  collisionRadiusScale: number
  setPointRadius: (v: number) => void
  setOpacity: (v: number) => void
  setAntialiasing: (v: boolean) => void
  setCollisionEnabled: (v: boolean) => void
  setCollisionRadiusScale: (v: number) => void

  // Embedding data — typed arrays for direct GPU upload
  embeddingData: EmbeddingData | null
  embeddingLoading: boolean
  _embeddingAbort: AbortController | null

  // Color buffer — Uint8Array(numPoints * 4), RGBA per point
  colorBuffer: Uint8Array | null
  colorBufferLoading: boolean

  // Color By state
  colorMode: ColorMode
  selectedObsColumn: string | null
  selectedGene: string | null
  colorScaleName: string
  obsColumnNames: string[]
  varNames: string[]
  categoryMap: { label: string; color: RGB }[]
  expressionRange: { min: number; max: number } | null
  categoryWarning: string | null

  // Gene label resolution
  varColumns: string[]
  geneLabelColumn: string | null
  geneLabelMap: Map<string, string> | null

  // Internal — cached data for rebuilds (not for UI consumption)
  _categoryCodes: Uint16Array | null
  _expressionData: Float32Array | null
  _obsContinuousData: Float32Array | null
  obsContinuousRange: { min: number; max: number } | null
  _colorAbort: AbortController | null

  // Legend highlight
  highlightedCategories: Set<number>
  radiusBuffer: Float32Array | null

  // Cluster label overlay (see docs/superpowers/specs/2026-05-13-cluster-label-toggle-redesign-design.md)
  showCategoryLabels: boolean
  // Explicit obs column to label by. null = fall back to selectedObsColumn when
  // in category color mode; explicit string = label independent of color mode.
  categoryLabelsObsColumn: string | null
  categoryCentroids: Map<string, {
    positions: Float32Array
    counts: Uint32Array
  }>
  setShowCategoryLabels: (value: boolean) => void
  setCategoryLabelsObsColumn: (name: string | null) => void
  ensureCategoryCentroids: (embeddingKey: string, obsColumn: string) => Promise<void>

  // Selection
  selectionTool: SelectionTool
  selectionDisplayMode: SelectionDisplayMode
  selectionGroups: SelectionGroup[]
  selectionFilterBuffer: Float32Array | null

  // Custom group (ID-based selection)
  customGroupColumn: string | null
  customGroupIds: string[]
  customGroupUnmatched: string[]
  customGroupWarning: string | null
  customGroupLoading: boolean
  customGroupRecomputing: boolean
  customGroupIndexMap: Record<string, number[]>
  customGroupEnabledIds: Set<string>
  customGroupCommittedCount: number
  customGroupPreviousEnabledIds: Set<string> | null

  // Selection actions
  setSelectionTool: (tool: SelectionTool) => void
  setSelectionDisplayMode: (mode: SelectionDisplayMode) => void
  commitSelection: (polygon: [number, number][], type: 'rectangle' | 'lasso') => void
  _onSelectionResult: (groupId: number, indices: Uint32Array, version: number) => void
  _mergeFilterBuffer: () => void
  clearGroup: (id: number) => void
  clearAllSelections: () => void
  loadCustomGroupColumn: (column: string) => void
  selectByIds: (column: string, ids: string[]) => void
  selectByExpression: (geneVarIndex: string, min: number | null, max: number | null) => Promise<void>
  clearCustomGroup: () => void
  toggleCustomGroupId: (id: string) => void
  setAllCustomGroupIds: (enabled: boolean) => void
  commitCustomGroupToggle: () => void
  cancelCustomGroupToggle: () => void

  // Summary panel
  summaryContext: 'all' | 'selections' | 'compare'
  summaryPanelOpen: boolean
  summaryObsColumns: string[]
  summaryGenes: string[]
  summaryObsData: Map<string, { codes: Uint16Array; categoryMap: { label: string; color: RGB }[] }>
  summaryObsContinuousData: Map<string, Float32Array>
  summaryGeneData: Map<string, Float32Array>
  summaryGeneRanges: Map<string, { min: number; max: number }>

  // Summary cache — store-driven, replaces per-hook caching
  summaryCache: Map<string, Map<number, unknown>>
  _cacheSummaryResult: (variableKey: string, groupId: number, result: unknown) => void

  // Summary panel actions
  setSummaryPanelOpen: (open: boolean) => void
  addSummaryObsColumn: (name: string) => void
  removeSummaryObsColumn: (name: string) => void
  addSummaryGene: (name: string) => void
  removeSummaryGene: (name: string) => void
  reorderSummaryObsColumns: (reordered: string[]) => void
  reorderSummaryGenes: (reordered: string[]) => void

  // Backend info (null = no backend detected)
  backendInfo: BackendInfo | null
  backendProbed: boolean
  probeBackend: () => Promise<void>

  // Auth
  user: User | null
  authChecked: boolean
  accountDisabled: boolean
  checkAuth: () => Promise<void>
  logout: () => Promise<void>

  // Dataset catalog
  catalogDatasets: Array<{
    slug: string
    name: string
    description: string | null
    is_public: boolean
    url: string | null
    chat_enabled: boolean
    default_view?: Record<string, unknown> | null
    collection?: CollectionAttribution | null
    /**
     * Store facts the backend harvested. Null until a harvest has succeeded,
     * so the absence of this object means "we don't know", never "zero".
     */
    metadata?: {
      n_obs: number
      n_vars: number
      obs_columns?: ObsColumn[]
    } | null
    /**
     * Facet values, keyed by facet. Three states: null means ingestion has not
     * run, {} means it ran and found nothing indexable, populated means values
     * were found. The backend does not send this yet — `obs_columns` on
     * `DatasetMetadataResponse` is still `string[]` rather than
     * `ObsColumnInfo[]` — so today only the dev fixture supplies it.
     */
    facets?: Record<string, string[]> | null
  }>
  /** Filterable fields, as declared by the backend. Empty until it declares any. */
  facetDefs: FacetDef[]
  fetchCatalog: () => Promise<void>
  openCatalogDataset: (slug: string, opts?: { store?: string }) => Promise<void>
  /** Stop renewing a private dataset's CloudFront signed cookies. */
  cancelAccessRefresh: () => void

  // Collections
  collections: Array<{
    slug: string
    name: string
    description: string | null
    publication_url: string | null
    publication_citation: string | null
    dataset_count: number
  }>
  fetchCollections: () => Promise<void>

  // UI visibility toggles (for embedded mode)
  showHeader: boolean
  showLeftSidebar: boolean
  showRightSidebar: boolean
  showDatasetDropdown: boolean

  // Error state
  loadingError: DatasetLoadError | null

  // Actions
  openDataset: (url: string, overrides?: RequestInit) => Promise<void>
  setSelectedEmbedding: (key: string) => void
  fetchEmbedding: (key: string) => Promise<void>
  rebuildColorBuffer: () => void
  setColorMode: (mode: ColorMode) => void
  selectObsColumn: (name: string) => void
  clearObsColumn: () => void
  selectGene: (name: string) => void
  clearGene: () => void
  toggleCategoryHighlight: (code: number) => void
  clearCategoryHighlights: () => void
  setColorScaleName: (name: string) => void
  setGeneLabelColumn: (col: string | null) => void
  _resolveGeneLabels: () => Promise<void>

  // Viewport override.
  //
  // `pendingViewport` is the requested target (null = fit-to-view reset).
  // `viewportEpoch` is a monotonic counter that bumps on every setViewport call.
  // View.tsx's effect watches the epoch (not the value) so we can request a
  // viewport change to the same coordinates twice in a row and still trigger
  // an imperative deck.gl update.
  //
  // Runtime updates apply via deckRef.current.setProps({viewState}) — the
  // deck.gl prescribed pattern per the perf rule. Once applied, deck.gl is
  // in controlled mode; an onViewStateChange handler keeps it in sync on pan.
  pendingViewport: PendingViewport | null
  viewportEpoch: number
  // Bumped when a chat action changes what the plot shows (colour, filter,
  // embedding, viewport…). The narrow layout's chat sheet watches it to step
  // aside so the change is visible. Not read by Visualization.
  plotChangeEpoch: number
  notePlotChange: () => void
  // Height (px) of an overlay covering the bottom of the plot — the narrow
  // layout's chat sheet. Fit-to-view and agent viewports centre on the area
  // above it. Read via getState() when a view is computed, never subscribed.
  plotBottomInset: number
  setPlotBottomInset: (px: number) => void
  setViewport: (v: PendingViewport | null) => void
  // Compute target+zoom from the current selectionFilterBuffer bbox and apply.
  // No-op if no selection is active.
  fitViewportToSelection: () => void
}

const DEFAULT_RGB: RGB = [200, 200, 200]

function computeBounds(positions: Float32Array, numPoints: number): EmbeddingBounds {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (let i = 0; i < numPoints; i++) {
    const x = positions[i * 2]
    const y = positions[i * 2 + 1]
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return { minX, maxX, minY, maxY }
}

function computeRange(data: Float32Array): { min: number; max: number } {
  let min = Infinity, max = -Infinity
  for (let i = 0; i < data.length; i++) {
    if (data[i] < min) min = data[i]
    if (data[i] > max) max = data[i]
  }
  return { min, max }
}

// Version counter for stale response detection
let colorBuildVersion = 0
export function getColorBuildVersion(): number { return colorBuildVersion }
export function resetColorBuildVersion(): void { colorBuildVersion = 0 }

const GROUP_COLORS: [number, number, number][] = [
  [255, 59, 48],   // red
  [0, 122, 255],   // blue
  [52, 199, 89],   // green
  [255, 149, 0],   // orange — custom group
  [175, 82, 222],  // purple — expression filter
]

export const selectIsAdmin = (s: AppState) => !!s.user?.roles?.includes('admin')
export const CUSTOM_GROUP_ID = 4
export const EXPRESSION_GROUP_ID = 5

// Built-in render defaults; a dataset's default_view or an explicit config overrides them
export const DEFAULT_POINT_SIZE = 1
export const DEFAULT_OPACITY = 1

let selectionVersion = 0
export function getSelectionVersion(): number { return selectionVersion }
export function resetSelectionVersion(): void { selectionVersion = 0 }

// Singleton pool — created lazily
let pool: WorkerPool | null = null
export function getPool(): WorkerPool {
  if (!pool) pool = new WorkerPool(() => new UniversalWorker())
  return pool
}

// Debounce timer for opacity-driven color buffer rebuilds
let debounceTimer: ReturnType<typeof setTimeout> | null = null
const DEBOUNCE_MS = 150

// CloudFront signed cookies from `/access` expire (30 min by default), and every
// chunk fetched after that is refused. Renew this long before expiry, while the
// same dataset stays open.
const ACCESS_RENEW_MARGIN_MS = 2 * 60_000
let accessRefreshTimer: ReturnType<typeof setTimeout> | null = null

function scheduleAccessRefresh(get: () => AppState, slug: string, expiresAt: string, store?: string) {
  get().cancelAccessRefresh()
  const delay = new Date(expiresAt).getTime() - Date.now() - ACCESS_RENEW_MARGIN_MS
  if (!Number.isFinite(delay)) return
  accessRefreshTimer = setTimeout(async () => {
    accessRefreshTimer = null
    if (get().datasetSlug !== slug) return
    try {
      const { api } = await import('../api')
      const { data } = await api.POST('/api/datasets/{slug}/access', {
        params: { path: { slug }, ...(store ? { query: { store } } : {}) },
      })
      // A refusal (role removed, session ended) stops renewal; the next chunk
      // fetch then fails visibly instead of being retried in the background.
      if (data?.credential_type === 'signed_cookies' && data.expires_at && get().datasetSlug === slug) {
        scheduleAccessRefresh(get, slug, data.expires_at as string, store)
      }
    } catch {
      // Network failure: stop renewing, as above.
    }
  }, Math.max(30_000, delay))
}


const useAppStore = create<AppState>((set, get) => ({
  // Dataset
  datasetUrl: null,
  datasetSlug: null,
  previewDatasetName: null,
  adata: null,
  loading: false,

  // Metadata derived from adata (cached on load)
  nObs: null,
  nVar: null,
  obsmKeys: [],

  // Embedding selection
  selectedEmbedding: null,

  // Rendering controls
  pointRadius: DEFAULT_POINT_SIZE,
  opacity: DEFAULT_OPACITY,
  antialiasing: true,
  collisionEnabled: false,
  collisionRadiusScale: 0,
  setPointRadius: (v) => set({ pointRadius: v }),
  setOpacity: (v) => {
    set({ opacity: v, colorBufferLoading: true })
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => get().rebuildColorBuffer(), DEBOUNCE_MS)
  },
  setAntialiasing: (v) => set({ antialiasing: v }),
  setCollisionEnabled: (v) => set({ collisionEnabled: v }),
  setCollisionRadiusScale: (v) => set({ collisionRadiusScale: v }),

  toggleCategoryHighlight: (code) => {
    const next = new Set(get().highlightedCategories)
    if (next.has(code)) {
      next.delete(code)
    } else {
      next.add(code)
    }
    set({ highlightedCategories: next })
    get().rebuildColorBuffer()
  },

  clearCategoryHighlights: () => {
    if (get().highlightedCategories.size === 0) return
    set({ highlightedCategories: new Set() })
    get().rebuildColorBuffer()
  },

  setShowCategoryLabels: (value) => set({ showCategoryLabels: value }),

  setCategoryLabelsObsColumn: (name) => {
    set({ categoryLabelsObsColumn: name })
    // Loading the codes/categoryMap for the label column happens lazily.
    // If the column isn't already in summaryObsData (because the user picked
    // a column they're not coloring by), addSummaryObsColumn fetches it.
    // This auto-pins to the summary panel — acceptable for v1 (matches
    // selectObsColumn's behavior).
    if (name) get().addSummaryObsColumn(name)
  },

  ensureCategoryCentroids: async (embeddingKey, obsColumn) => {
    const cacheKey = `${embeddingKey}::${obsColumn}`
    const state = get()
    if (state.categoryCentroids.has(cacheKey)) return  // idempotent

    const embeddingData = state.embeddingData
    const obsData = state.summaryObsData.get(obsColumn)
    if (!embeddingData || !obsData) return  // not enough state to compute

    const result = await getPool().dispatch<{
      type: "categoryCentroidsResult"
      positions: Float32Array
      counts: Uint32Array
    }>({
      type: "categoryCentroids",
      positions: embeddingData.positions,
      codes: obsData.codes,
      numCategories: obsData.categoryMap.length,
    })

    // Re-check cache: another concurrent call may have populated it while we awaited.
    const fresh = get().categoryCentroids
    if (fresh.has(cacheKey)) return
    const next = new Map(fresh)
    next.set(cacheKey, { positions: result.positions, counts: result.counts })
    set({ categoryCentroids: next })
  },

  // Embedding data — typed arrays for direct GPU upload
  embeddingData: null,
  embeddingLoading: false,
  _embeddingAbort: null,

  // Color buffer — Uint8Array(numPoints * 4), RGBA per point
  colorBuffer: null,
  colorBufferLoading: false,

  // Legend highlight
  highlightedCategories: new Set(),
  radiusBuffer: null,

  // Cluster label overlay
  showCategoryLabels: false,
  categoryLabelsObsColumn: null,
  categoryCentroids: new Map(),

  // Color By state
  colorMode: 'category',
  selectedObsColumn: null,
  selectedGene: null,
  colorScaleName: 'viridis',
  obsColumnNames: [],
  varNames: [],
  categoryMap: [],
  expressionRange: null,
  categoryWarning: null,

  // Gene label resolution
  varColumns: [],
  geneLabelColumn: null,
  geneLabelMap: null,

  // Internal
  _categoryCodes: null,
  _expressionData: null,
  _obsContinuousData: null,
  obsContinuousRange: null,
  _colorAbort: null,

  // Selection
  selectionTool: 'pan',
  selectionDisplayMode: 'dim',
  selectionGroups: [],
  selectionFilterBuffer: null,

  // Custom group
  customGroupColumn: null,
  customGroupIds: [],
  customGroupUnmatched: [],
  customGroupWarning: null,
  customGroupLoading: false,
  customGroupRecomputing: false,
  customGroupIndexMap: {},
  customGroupEnabledIds: new Set(),
  customGroupCommittedCount: 0,
  customGroupPreviousEnabledIds: null,

  // UI toggles
  backendInfo: null,
  backendProbed: false,
  probeBackend: async () => {
    try {
      const { api } = await import('../api')
      const { data } = await api.GET('/api/info')
      if (data) set({ backendInfo: data })
    } catch {
      // No backend available — frontend-only mode
    }
    set({ backendProbed: true })
  },

  user: null,
  authChecked: false,
  accountDisabled: false,
  checkAuth: async () => {
    try {
      const { api } = await import('../api')
      const { data, error } = await api.GET('/api/auth/me')
      const disabled = (error as { detail?: unknown } | undefined)?.detail === 'account_disabled'
      set({ user: data ?? null, authChecked: true, accountDisabled: disabled })
    } catch {
      set({ user: null, authChecked: true })
    }
  },
  logout: async () => {
    try {
      const { api } = await import('../api')
      await api.POST('/api/auth/logout')
    } catch {
      // Clear local state regardless
    }
    set({ user: null })
  },

  catalogDatasets: [],
  facetDefs: [],
  fetchCatalog: async () => {
    try {
      const { api } = await import('../api')
      // Fetched together; a failed filters request only means the fallback.
      const [{ data }, filters] = await Promise.all([
        api.GET('/api/datasets'),
        Promise.resolve(api.GET('/api/filters'))
          .then((r) => r?.data?.filters ?? null)
          .catch(() => null),
      ])
      if (!data?.datasets) return

      // Facet values ride along with the harvested metadata. `facets` is
      // three-state and the states are not interchangeable: null means the
      // harvest has not run, {} means it ran and found nothing filterable.
      const datasets = data.datasets.map((d) => ({
        ...d,
        facets: d.metadata ? facetValuesFor(d.metadata.obs_columns ?? []) : null,
      }))

      set({
        catalogDatasets: datasets,
        facetDefs: facetDefsFrom(datasets.map((d) => d.facets).filter((f) => f != null), filters),
      })
    } catch {
      // Backend unavailable or request failed — keep existing catalog
    }
  },

  collections: [],
  fetchCollections: async () => {
    try {
      const { api } = await import('../api')
      const { data } = await api.GET('/api/collections')
      if (data?.collections) set({ collections: data.collections })
    } catch {
      // Backend unavailable or request failed — keep existing collections
    }
  },

  cancelAccessRefresh: () => {
    if (accessRefreshTimer) clearTimeout(accessRefreshTimer)
    accessRefreshTimer = null
  },

  openCatalogDataset: async (slug, opts) => {
    const store = opts?.store
    const storeQuery = store ? { query: { store } } : {}
    get().cancelAccessRefresh()
    set({ loadingError: null, previewDatasetName: null })
    // Read before any request: the api client's 401 middleware clears `user`
    // before we see the response, and a 401 for someone who was signed in
    // means their session ended rather than that they never signed in.
    const wasSignedIn = get().user !== null
    // An admin preview of a store never uses (or fills) the catalog cache,
    // which describes the active store.
    let dataset = store ? undefined : get().catalogDatasets.find((d) => d.slug === slug)

    // If not in local catalog yet (e.g., cold start from a shared link),
    // fetch the dataset directly from the API
    if (!dataset) {
      try {
        const { api } = await import('../api')
        const { data, error, response } = await api.GET('/api/datasets/{slug}', {
          params: { path: { slug }, ...storeQuery },
        })
        if (data) {
          dataset = data
          if (store) set({ previewDatasetName: data.name })
        } else {
          set({ loadingError: classifyHttpFailure({ status: response?.status, body: error, slug, name: null, wasSignedIn }) })
          return
        }
      } catch {
        set({ loadingError: { kind: 'unreachable' } })
        return
      }
    }

    // Open the store, then apply the dataset's default view only if it
    // opened: a failed open is reported as this catalog dataset's files
    // failing, not as a bare URL that would not open.
    const openAndFinish = async (url: string, overrides?: RequestInit): Promise<boolean> => {
      await get().openDataset(url, overrides)
      const failure = get().loadingError
      if (failure?.kind === 'store_failed') {
        set({ loadingError: { kind: 'files_failed', slug, name: dataset.name, detail: failure.detail } })
        return false
      }
      set({ datasetSlug: slug })
      const dv = dataset.default_view
      if (dv) {
        const { applyDefaultView } = await import('../config/applyDefaultView')
        await applyDefaultView(dv)
      }
      return true
    }

    // Public dataset — open directly
    if (dataset.url) {
      await openAndFinish(dataset.url)
      return
    }

    // Private dataset — get access credentials
    try {
      const { api } = await import('../api')
      const { data, error, response } = await api.POST('/api/datasets/{slug}/access', {
        params: { path: { slug }, ...storeQuery },
      })

      if (!data) {
        set({ loadingError: classifyHttpFailure({ status: response?.status, body: error, slug, name: dataset.name, wasSignedIn }) })
        return
      }

      if (data.credential_type === 'bearer_token' && data.token) {
        await openAndFinish(data.url, {
          headers: { Authorization: `Bearer ${data.token}` },
        })
        return
      }

      if (data.credential_type === 'signed_cookies') {
        // `/access` set the CloudFront cookies on the CDN's domain; chunk
        // fetches are cross-origin, so they only carry them when told to.
        const opened = await openAndFinish(data.url as string, { credentials: 'include' })
        if (opened && data.expires_at) scheduleAccessRefresh(get, slug, data.expires_at as string, store)
        return
      }

      await openAndFinish(data.url)
    } catch {
      set({ loadingError: { kind: 'unreachable' } })
    }
  },

  showHeader: true,
  showLeftSidebar: true,
  showRightSidebar: true,
  showDatasetDropdown: true,

  // Viewport override
  pendingViewport: null,
  viewportEpoch: 0,
  plotChangeEpoch: 0,
  notePlotChange: () => set((state) => ({ plotChangeEpoch: state.plotChangeEpoch + 1 })),
  plotBottomInset: 0,
  setPlotBottomInset: (px) => set({ plotBottomInset: px }),
  setViewport: (v) =>
    set((state) => ({
      pendingViewport: v,
      viewportEpoch: state.viewportEpoch + 1,
    })),
  fitViewportToSelection: () => {
    const { embeddingData, selectionFilterBuffer } = get()
    if (!embeddingData || !selectionFilterBuffer) return
    const positions = embeddingData.positions
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    let count = 0
    for (let i = 0; i < selectionFilterBuffer.length; i++) {
      if (selectionFilterBuffer[i] !== 1) continue
      const x = positions[i * 2]
      const y = positions[i * 2 + 1]
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
      count++
    }
    if (count === 0) return
    const centerX = (minX + maxX) / 2
    const centerY = (minY + maxY) / 2
    // Zoom: log2 of the ratio between (assumed) container size and the bbox
    // span, with padding. Mirrors the fit-to-view computation in View.tsx but
    // uses the selection bbox instead of the full dataset bounds. The store
    // doesn't know the real container size, so 800x600 is a reasonable
    // default; View.tsx's effect will apply via setProps at runtime.
    const dataWidth = maxX - minX || 1
    const dataHeight = maxY - minY || 1
    const padding = 1.1
    const zoom = Math.log2(Math.min(800 / (dataWidth * padding), 600 / (dataHeight * padding)))
    // `fitBounds` lets View re-fit the zoom to the real canvas (and the area
    // above a phone's chat sheet); `zoom` is the fallback for an 800x600 view.
    get().setViewport({ target: [centerX, centerY], zoom, fitBounds: { minX, maxX, minY, maxY } })
  },

  // Error state
  loadingError: null,

  // Summary panel
  summaryContext: 'all' as const,
  summaryPanelOpen: true,
  summaryObsColumns: [],
  summaryGenes: [],
  summaryObsData: new Map(),
  summaryObsContinuousData: new Map(),
  summaryGeneData: new Map(),
  summaryGeneRanges: new Map(),
  summaryCache: new Map(),

  _cacheSummaryResult: (variableKey, groupId, result) => {
    const cache = new Map(get().summaryCache)
    const inner = new Map(cache.get(variableKey) ?? new Map())
    inner.set(groupId, result)
    cache.set(variableKey, inner)
    set({ summaryCache: cache })
  },

  setSelectionTool: (tool) => set({ selectionTool: tool }),
  setSelectionDisplayMode: (mode) => set({ selectionDisplayMode: mode }),

  commitSelection: (polygon, type) => {
    const { embeddingData, selectionGroups } = get()
    if (!embeddingData) return

    // Auto-assign next available spatial ID (1, 2, or 3)
    const spatialGroups = selectionGroups.filter((g) => g.type !== 'custom')
    if (spatialGroups.length >= 3) return
    const usedIds = new Set(spatialGroups.map((g) => g.id))
    let nextId = 1
    while (usedIds.has(nextId) && nextId <= 3) nextId++
    if (nextId > 3) return

    const group: SpatialSelectionGroup = {
      id: nextId,
      type,
      polygon,
      indices: new Uint32Array(0), // filled by worker result
      color: GROUP_COLORS[nextId - 1],
    }

    set({ selectionGroups: [...selectionGroups, group] })

    if (!get().summaryPanelOpen) set({ summaryPanelOpen: true })

    // Dispatch hit-testing to worker
    selectionVersion++
    const version = selectionVersion

    getPool()
      .dispatch<{ type: string; indices: Uint32Array; version: number }>({
        type: 'pointsInPolygon',
        positions: embeddingData.positions,
        numPoints: embeddingData.numPoints,
        polygon,
        selectionType: type,
        version,
      })
      .then((response) => {
        get()._onSelectionResult(nextId, response.indices, version)
      })
  },

  _onSelectionResult: (groupId, indices, version) => {
    if (version !== selectionVersion || !indices) return // stale or invalid
    const { selectionGroups } = get()
    const updated = selectionGroups.map((g) =>
      g.id === groupId ? { ...g, indices } : g,
    )
    set({ selectionGroups: updated })
    get()._mergeFilterBuffer()
  },

  _mergeFilterBuffer: () => {
    const { embeddingData, selectionGroups, customGroupEnabledIds, customGroupIndexMap } = get()
    if (!embeddingData) return

    // Check if any group has data — custom group uses index map instead of indices
    const hasCustomData = customGroupEnabledIds.size > 0
    const hasSpatialData = selectionGroups.some((g) => g.type !== 'custom' && g.indices.length > 0)
    if (!hasCustomData && !hasSpatialData) {
      set({ selectionFilterBuffer: null })
      return
    }

    const buf = new Float32Array(embeddingData.numPoints)

    // Spatial groups: read from indices as before
    for (const group of selectionGroups) {
      if (group.type === 'custom') continue
      for (let i = 0; i < group.indices.length; i++) {
        buf[group.indices[i]] = 1
      }
    }

    // Custom group: read directly from index map (no Uint32Array copy)
    for (const enabledId of customGroupEnabledIds) {
      const arr = customGroupIndexMap[enabledId]
      if (arr) {
        for (let i = 0; i < arr.length; i++) {
          buf[arr[i]] = 1
        }
      }
    }

    set({ selectionFilterBuffer: buf })
  },

  clearGroup: (id) => {
    flushSummaryQueue()
    getPool().clearQueue()
    const { selectionGroups, embeddingData } = get()
    const remaining = selectionGroups.filter((g) => g.id !== id)

    // If clearing the custom group, also reset custom group state
    const customGroupUpdate = id === CUSTOM_GROUP_ID ? {
      customGroupColumn: null,
      customGroupIds: [] as string[],
      customGroupUnmatched: [] as string[],
      customGroupWarning: null as string | null,
      customGroupLoading: false,
      customGroupRecomputing: false,
      customGroupIndexMap: {} as Record<string, number[]>,
      customGroupEnabledIds: new Set<string>(),
      customGroupCommittedCount: 0,
      selectionDisplayMode: 'dim' as const,
    } : {}

    // Pre-compute the filter buffer for remaining groups so the
    // Visualization never sees a gap (no color dim flash on removal).
    let filterBuffer: Float32Array | null = null
    if (remaining.length > 0 && embeddingData) {
      const { customGroupEnabledIds: enabledIds, customGroupIndexMap: idxMap } = get()
      filterBuffer = new Float32Array(embeddingData.numPoints)
      for (const group of remaining) {
        if (group.type === 'custom') {
          // Read from index map (custom group has empty indices)
          for (const eid of enabledIds) {
            const arr = idxMap[eid]
            if (arr) for (let i = 0; i < arr.length; i++) filterBuffer[arr[i]] = 1
          }
        } else {
          for (let i = 0; i < group.indices.length; i++) {
            filterBuffer[group.indices[i]] = 1
          }
        }
      }
    }

    // Clear all groups — unmounts selection charts instantly, avoiding
    // expensive synchronous re-render of charts with modified group data.
    // The pre-computed filter buffer keeps the scatterplot dimming stable.
    set({ selectionGroups: [], selectionFilterBuffer: filterBuffer, ...customGroupUpdate })

    if (remaining.length > 0) {
      requestAnimationFrame(() => {
        set({ selectionGroups: remaining })
      })
    }
  },

  clearAllSelections: () => {
    flushSummaryQueue()
    getPool().clearQueue()
    set({
      selectionGroups: [],
      selectionFilterBuffer: null,
      selectionTool: 'pan',
      selectionDisplayMode: 'dim',
      customGroupColumn: null,
      customGroupIds: [],
      customGroupUnmatched: [],
      customGroupWarning: null,
      customGroupLoading: false,
      customGroupRecomputing: false,
      customGroupIndexMap: {},
      customGroupEnabledIds: new Set(),
      customGroupCommittedCount: 0,
    })
  },

  loadCustomGroupColumn: (column) => {
    const { adata, embeddingData } = get()
    if (!adata || !embeddingData) return

    set({ customGroupColumn: column, customGroupLoading: true, customGroupWarning: null, customGroupIndexMap: {}, customGroupEnabledIds: new Set(), customGroupCommittedCount: 0, customGroupPreviousEnabledIds: null, customGroupRecomputing: false })

    adata.obsColumn(column).then((values) => {
      const valuesArray = Array.isArray(values) ? values : Array.from(values as Iterable<string | number | null>)

      selectionVersion++
      const version = selectionVersion

      getPool()
        .dispatch<{ type: string; indices: Uint32Array; matchedIds: string[]; unmatchedIds: string[]; indexMap: Record<string, number[]>; isContinuous: boolean; version: number }>({
          type: 'matchByIds',
          values: valuesArray,
          targetIds: [],
          version,
        })
        .then((response) => {
          if (version !== selectionVersion) return

          if (response.isContinuous) {
            set({
              customGroupWarning: `This column appears to be continuous (${Object.keys(response.indexMap).length} unique numeric values). Please choose a categorical column.`,
              customGroupLoading: false,
              customGroupColumn: null,
            })
            return
          }

          set({
            customGroupIndexMap: response.indexMap,
            customGroupEnabledIds: new Set<string>(),
            customGroupLoading: false,
          })
        })
    })
  },

  selectByIds: (column, ids) => {
    const { adata, embeddingData } = get()
    if (!adata || !embeddingData || ids.length === 0) return

    set({ customGroupColumn: column, customGroupIds: ids, customGroupLoading: true, customGroupWarning: null })

    adata.obsColumn(column).then((values) => {
      const valuesArray = Array.isArray(values) ? values : Array.from(values as Iterable<string | number | null>)

      selectionVersion++
      const version = selectionVersion

      getPool()
        .dispatch<{ type: string; indices: Uint32Array; matchedIds: string[]; unmatchedIds: string[]; indexMap: Record<string, number[]>; isContinuous: boolean; version: number }>({
          type: 'matchByIds',
          values: valuesArray,
          targetIds: ids,
          version,
        })
        .then((response) => {
          if (version !== selectionVersion) return // stale

          if (response.isContinuous) {
            set({
              customGroupWarning: `This column appears to be continuous (${Object.keys(response.indexMap).length} unique numeric values). Please choose a categorical column.`,
              customGroupLoading: false,
              customGroupColumn: null,
            })
            return
          }

          const { selectionGroups } = get()
          const withoutCustom = selectionGroups.filter((g) => g.id !== CUSTOM_GROUP_ID)

          const customGroup: CustomSelectionGroup = {
            id: CUSTOM_GROUP_ID,
            type: 'custom',
            column,
            ids,
            unmatchedIds: response.unmatchedIds,
            indices: new Uint32Array(0),
            color: GROUP_COLORS[3],
          }

          // Enable matched pasted IDs; full index map contains all unique column values
          const enabledIds = response.matchedIds.length > 0
            ? new Set(response.matchedIds)
            : new Set(Object.keys(response.indexMap)) // no pasted IDs matched → enable all

          let committedCount = 0
          for (const eid of enabledIds) {
            const arr = response.indexMap[eid]
            if (arr) committedCount += arr.length
          }

          set({
            selectionGroups: [...withoutCustom, customGroup],
            customGroupUnmatched: response.unmatchedIds,
            customGroupWarning: null,
            customGroupLoading: false,
            customGroupIndexMap: response.indexMap,
            customGroupEnabledIds: enabledIds,
            customGroupCommittedCount: committedCount,
            selectionDisplayMode: 'hide',
          })

          if (!get().summaryPanelOpen) set({ summaryPanelOpen: true })
          get()._mergeFilterBuffer()
        })
    })
  },

  selectByExpression: async (geneVarIndex, min, max) => {
    const { adata, embeddingData, selectionGroups } = get()
    if (!adata || !embeddingData) return

    const expression = await adata.geneExpression(geneVarIndex)
    const data = expression instanceof Float32Array
      ? expression
      : new Float32Array(expression as ArrayLike<number>)

    const lo = min ?? -Infinity
    const hi = max ?? Infinity
    const matched: number[] = []
    for (let i = 0; i < data.length; i++) {
      if (data[i] >= lo && data[i] <= hi) matched.push(i)
    }
    const indices = new Uint32Array(matched)

    const withoutExpr = selectionGroups.filter((g) => g.id !== EXPRESSION_GROUP_ID)
    const group: ExpressionSelectionGroup = {
      id: EXPRESSION_GROUP_ID,
      type: 'expression',
      gene: geneVarIndex,
      min,
      max,
      indices,
      color: GROUP_COLORS[4],
    }
    set({
      selectionGroups: [...withoutExpr, group],
      selectionDisplayMode: 'hide',
    })
    if (!get().summaryPanelOpen) set({ summaryPanelOpen: true })
    get()._mergeFilterBuffer()
  },

  clearCustomGroup: () => {
    const { selectionGroups } = get()
    const remaining = selectionGroups.filter((g) => g.id !== CUSTOM_GROUP_ID)
    set({
      selectionGroups: remaining,
      customGroupColumn: null,
      customGroupIds: [],
      customGroupUnmatched: [],
      customGroupWarning: null,
      customGroupLoading: false,
      customGroupRecomputing: false,
      customGroupIndexMap: {},
      customGroupEnabledIds: new Set(),
      customGroupCommittedCount: 0,
      selectionDisplayMode: 'dim',
    })
    get()._mergeFilterBuffer()
  },

  toggleCustomGroupId: (id) => {
    const { customGroupEnabledIds, customGroupPreviousEnabledIds } = get()
    const next = new Set(customGroupEnabledIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)

    // Save previous state on first toggle (for cancel support)
    const prev = customGroupPreviousEnabledIds ?? new Set(customGroupEnabledIds)
    set({ customGroupEnabledIds: next, customGroupRecomputing: true, customGroupPreviousEnabledIds: prev })
  },

  commitCustomGroupToggle: () => {
    // Yield to browser so loading state renders before blocking work
    setTimeout(() => {
      const { customGroupEnabledIds, customGroupIndexMap, selectionGroups } = get()

      // Compute count from index map (no Uint32Array allocation)
      let totalLen = 0
      for (const enabledId of customGroupEnabledIds) {
        const arr = customGroupIndexMap[enabledId]
        if (arr) totalLen += arr.length
      }

      const withoutCustom = selectionGroups.filter((g) => g.id !== CUSTOM_GROUP_ID)
      if (totalLen === 0) {
        set({ selectionGroups: withoutCustom, customGroupRecomputing: false })
        get()._mergeFilterBuffer()
        return
      }

      const existing = selectionGroups.find((g) => g.id === CUSTOM_GROUP_ID) as CustomSelectionGroup | undefined
      const customGroup: CustomSelectionGroup = {
        id: CUSTOM_GROUP_ID,
        type: 'custom',
        column: existing?.column ?? '',
        ids: Array.from(customGroupEnabledIds),
        unmatchedIds: get().customGroupUnmatched,
        indices: new Uint32Array(0), // indices read from customGroupIndexMap instead
        color: GROUP_COLORS[3],
      }
      set({ selectionGroups: [...withoutCustom, customGroup], customGroupRecomputing: false, customGroupPreviousEnabledIds: null, customGroupCommittedCount: totalLen, selectionDisplayMode: 'hide' })
      get()._mergeFilterBuffer()
    }, 0)
  },

  cancelCustomGroupToggle: () => {
    const { customGroupPreviousEnabledIds } = get()
    if (!customGroupPreviousEnabledIds) return
    set({
      customGroupEnabledIds: customGroupPreviousEnabledIds,
      customGroupRecomputing: false,
      customGroupPreviousEnabledIds: null,
    })
  },

  setAllCustomGroupIds: (enabled) => {
    const { customGroupIndexMap, customGroupEnabledIds, customGroupPreviousEnabledIds } = get()
    const matchedIds = Object.keys(customGroupIndexMap)
    const next = enabled ? new Set(matchedIds) : new Set<string>()

    const prev = customGroupPreviousEnabledIds ?? new Set(customGroupEnabledIds)
    set({ customGroupEnabledIds: next, customGroupRecomputing: true, customGroupPreviousEnabledIds: prev })
  },

  setSummaryPanelOpen: (open) => set({ summaryPanelOpen: open }),

  addSummaryObsColumn: (name) => {
    const { adata, summaryObsColumns, summaryObsData, summaryObsContinuousData } = get()
    if (!adata || summaryObsColumns.includes(name) || summaryObsData.has(name) || summaryObsContinuousData.has(name)) return
    set({ summaryObsColumns: [...summaryObsColumns, name] })
    adata.obsColumn(name).then((values) => {
      // Detect continuous: TypedArray from zarr (numeric column)
      const isTypedArray = ArrayBuffer.isView(values) && !(values instanceof DataView)
      if (isTypedArray) {
        const floats = values instanceof Float32Array ? values : new Float32Array(values as ArrayLike<number>)
        const next = new Map(get().summaryObsContinuousData)
        next.set(name, floats)
        set({ summaryObsContinuousData: next })
        return
      }

      // String/mixed array — try categorical encoding
      const valuesArray = Array.isArray(values) ? values : Array.from(values as Iterable<number>)
      const { codes, categoryMap, uniqueCount } = encodeCategories(valuesArray as (string | number | null)[])

      // Too many unique values — treat as continuous
      if (uniqueCount > MAX_CATEGORIES) {
        const floats = new Float32Array(valuesArray.length)
        for (let i = 0; i < valuesArray.length; i++) {
          floats[i] = Number(valuesArray[i]) || 0
        }
        const next = new Map(get().summaryObsContinuousData)
        next.set(name, floats)
        set({ summaryObsContinuousData: next })
        return
      }

      const next = new Map(get().summaryObsData)
      next.set(name, { codes, categoryMap })
      set({ summaryObsData: next })
    })
  },

  removeSummaryObsColumn: (name) => {
    const { summaryObsColumns, summaryObsData, summaryObsContinuousData } = get()
    const nextCat = new Map(summaryObsData)
    nextCat.delete(name)
    const nextCont = new Map(summaryObsContinuousData)
    nextCont.delete(name)
    set({
      summaryObsColumns: summaryObsColumns.filter((c) => c !== name),
      summaryObsData: nextCat,
      summaryObsContinuousData: nextCont,
    })
  },

  addSummaryGene: (name) => {
    const { adata, summaryGenes, summaryGeneData } = get()
    if (!adata || summaryGenes.includes(name) || summaryGeneData.has(name)) return
    set({ summaryGenes: [...summaryGenes, name] })
    adata.geneExpression(name).then((expression) => {
      const data = expression instanceof Float32Array
        ? expression
        : new Float32Array(expression as ArrayLike<number>)
      let min = Infinity, max = -Infinity
      for (let i = 0; i < data.length; i++) {
        if (data[i] < min) min = data[i]
        if (data[i] > max) max = data[i]
      }
      const nextData = new Map(get().summaryGeneData)
      nextData.set(name, data)
      const nextRanges = new Map(get().summaryGeneRanges)
      nextRanges.set(name, { min, max })
      set({ summaryGeneData: nextData, summaryGeneRanges: nextRanges })
    })
  },

  removeSummaryGene: (name) => {
    const { summaryGenes, summaryGeneData, summaryGeneRanges } = get()
    const nextData = new Map(summaryGeneData)
    nextData.delete(name)
    const nextRanges = new Map(summaryGeneRanges)
    nextRanges.delete(name)
    set({
      summaryGenes: summaryGenes.filter((g) => g !== name),
      summaryGeneData: nextData,
      summaryGeneRanges: nextRanges,
    })
  },

  reorderSummaryObsColumns: (reordered) => set({ summaryObsColumns: reordered }),
  reorderSummaryGenes: (reordered) => set({ summaryGenes: reordered }),

  // Actions
  openDataset: async (url, overrides) => {
    if (url === get().datasetUrl && get().adata) {
      // Already open. A failed open of some other dataset may have left its
      // error behind without replacing this one, so the error is stale.
      if (get().loadingError) set({ loadingError: null })
      return
    }
    set({
      datasetUrl: url, datasetSlug: null, loading: true, loadingError: null, adata: null, nObs: null, nVar: null, obsmKeys: [],
      selectedEmbedding: null, embeddingData: null, colorBuffer: null,
      colorMode: 'category', selectedObsColumn: null, selectedGene: null,
      obsColumnNames: [], varNames: [], categoryMap: [], expressionRange: null,
      categoryWarning: null, _categoryCodes: null, _expressionData: null,
      _obsContinuousData: null, obsContinuousRange: null,
      varColumns: [], geneLabelColumn: null, geneLabelMap: null,
      selectionGroups: [], selectionFilterBuffer: null, selectionTool: 'pan', selectionDisplayMode: 'dim',
      customGroupColumn: null, customGroupIds: [], customGroupUnmatched: [], customGroupWarning: null, customGroupLoading: false, customGroupRecomputing: false, customGroupIndexMap: {}, customGroupEnabledIds: new Set(), customGroupCommittedCount: 0,
      summaryContext: 'all' as const, summaryPanelOpen: true,
      summaryObsColumns: [], summaryGenes: [],
      summaryObsData: new Map(), summaryObsContinuousData: new Map(),
      summaryGeneData: new Map(), summaryGeneRanges: new Map(),
      summaryCache: new Map(),
      categoryCentroids: new Map(),
    })
    try {
      const adata = await AnnDataStore.open(url, overrides)
      const obsmKeys = adata.obsmKeys()
      const umap = obsmKeys.find((k) => /umap/i.test(k))
      const defaultKey = umap ?? obsmKeys[0] ?? null
      set({
        adata,
        nObs: adata.nObs,
        nVar: adata.nVar,
        obsmKeys,
        selectedEmbedding: defaultKey,
        loading: false,
        opacity: DEFAULT_OPACITY,
      })
      // Fetched now rather than after the embedding: a view's settings need these
      // names first, and a large embedding can take minutes on slow links.
      Promise.all([adata.obsColumns(), adata.varNames(), adata.varColumns()]).then(([obsColumnNames, varNamesRaw, varCols]) => {
        if (get().adata !== adata) return
        const varNames = varNamesRaw.map((v) => String(v ?? ''))

        // Auto-detect gene label column
        const colsLower = varCols.map((c) => c.toLowerCase())
        let detectedCol: string | null = null
        for (const candidate of GENE_SYMBOL_COLUMNS) {
          // Exact match first
          const exactIdx = varCols.indexOf(candidate)
          if (exactIdx !== -1) { detectedCol = varCols[exactIdx]; break }
          // Case-insensitive fallback
          const lowerIdx = colsLower.indexOf(candidate.toLowerCase())
          if (lowerIdx !== -1) { detectedCol = varCols[lowerIdx]; break }
        }

        set({ obsColumnNames, varNames, varColumns: varCols, geneLabelColumn: detectedCol })
        if (detectedCol) get()._resolveGeneLabels()
      })
      if (defaultKey) get().fetchEmbedding(defaultKey)
    } catch (err) {
      set({ loading: false, loadingError: { kind: 'store_failed', url, detail: err instanceof Error ? err.message : String(err) } })
    }
  },

  setSelectedEmbedding: (key) => {
    set({ selectedEmbedding: key })
    get().fetchEmbedding(key)
  },

  fetchEmbedding: async (key) => {
    const { adata, _embeddingAbort } = get()
    if (!adata || !key) return

    // Abort any in-flight fetch
    if (_embeddingAbort) _embeddingAbort.abort()
    const abortController = new AbortController()
    set({ embeddingLoading: true, _embeddingAbort: abortController })

    try {
      const result = await adata.obsm(key, abortController.signal, 2) as ArrayResult
      // Ensure Float32Array — deck.gl doesn't support Float16Array as a vertex attribute
      const positions = result.data instanceof Float32Array
        ? result.data
        : new Float32Array(result.data as ArrayLike<number>)
      const numPoints = result.shape[0]
      const bounds = computeBounds(positions, numPoints)
      set({
        embeddingData: { positions, numPoints, bounds },
        embeddingLoading: false,
        _embeddingAbort: null,
      })
      // Build default color buffer for the new embedding
      get().rebuildColorBuffer()

    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') {
        set({ embeddingLoading: false, _embeddingAbort: null })
      }
    }
  },

  rebuildColorBuffer: () => {
    const { embeddingData, opacity, colorMode, _categoryCodes, _expressionData, expressionRange, colorScaleName, _obsContinuousData, obsContinuousRange } = get()
    if (!embeddingData) return

    colorBuildVersion++
    const version = colorBuildVersion

    let message: Record<string, unknown>

    if (colorMode === 'category' && _categoryCodes) {
      const { highlightedCategories } = get()
      message = {
        type: 'buildFromCategories',
        numPoints: embeddingData.numPoints,
        categories: _categoryCodes,
        alpha: opacity,
        highlightedCodes: highlightedCategories.size > 0 ? Array.from(highlightedCategories) : null,
        version,
      }
    } else if (colorMode === 'gene' && _expressionData && expressionRange) {
      message = {
        type: 'buildFromExpression',
        numPoints: embeddingData.numPoints,
        expression: _expressionData,
        min: expressionRange.min,
        max: expressionRange.max,
        alpha: opacity,
        scaleName: colorScaleName,
        version,
      }
    } else if (colorMode === 'obs-continuous' && _obsContinuousData && obsContinuousRange) {
      message = {
        type: 'buildFromExpression',
        numPoints: embeddingData.numPoints,
        expression: _obsContinuousData,
        min: obsContinuousRange.min,
        max: obsContinuousRange.max,
        alpha: opacity,
        scaleName: OBS_CONTINUOUS_SCALE_NAME,
        version,
      }
    } else {
      message = {
        type: 'buildDefault',
        numPoints: embeddingData.numPoints,
        rgb: DEFAULT_RGB,
        alpha: opacity,
        version,
      }
    }

    getPool()
      .dispatch<ColorBufferResponse>(message)
      .then((response) => {
        if (version !== colorBuildVersion) return // stale
        set({
          colorBuffer: response.buffer,
          radiusBuffer: response.radiusBuffer ?? null,
          colorBufferLoading: false,
        })
      })
  },

  setColorMode: (mode) => {
    set({
      colorMode: mode,
      categoryWarning: null,
      highlightedCategories: new Set(),
      radiusBuffer: null,
    })
    // When switching modes, rebuild if cached data exists for the new mode
    if (mode === 'category' && get()._categoryCodes) {
      get().rebuildColorBuffer()
    } else if (mode === 'gene' && get()._expressionData) {
      get().rebuildColorBuffer()
    } else if (mode === 'obs-continuous' && get()._obsContinuousData) {
      get().rebuildColorBuffer()
    }
  },

  selectObsColumn: (name) => {
    const { adata, _colorAbort } = get()
    if (!adata) return

    if (_colorAbort) _colorAbort.abort()
    const abortController = new AbortController()
    set({
      selectedObsColumn: name,
      colorBufferLoading: true,
      categoryWarning: null,
      highlightedCategories: new Set(),
      _colorAbort: abortController,
    })

    adata.obsColumn(name, abortController.signal).then((values) => {
      const isTypedArray = ArrayBuffer.isView(values) && !(values instanceof DataView)
      if (isTypedArray) {
        const floats = values instanceof Float32Array ? values : new Float32Array(values as ArrayLike<number>)
        const range = computeRange(floats)
        set({
          colorMode: 'obs-continuous',
          _obsContinuousData: floats,
          obsContinuousRange: range,
          _categoryCodes: null,
          categoryMap: [],
          categoryWarning: null,
          colorBufferLoading: false,
          _colorAbort: null,
        })
        get().rebuildColorBuffer()
        return
      }

      const valuesArray = Array.isArray(values) ? values : Array.from(values as Iterable<number>)
      const { codes, categoryMap, uniqueCount } = encodeCategories(valuesArray as (string | number | null)[])

      const { colorable, note } = classifyCardinality(uniqueCount)

      if (!colorable) {
        set({
          colorMode: 'category',
          categoryWarning: note,
          colorBufferLoading: false,
          _categoryCodes: null,
          categoryMap: [],
          _obsContinuousData: null,
          obsContinuousRange: null,
          _colorAbort: null,
        })
        // Reset the plot to the default (uncolored) render so the view matches
        // the warning instead of lingering on the previous coloring.
        get().rebuildColorBuffer()
        return
      }

      set({
        colorMode: 'category',
        _categoryCodes: codes,
        categoryMap,
        categoryWarning: note,
        _obsContinuousData: null,
        obsContinuousRange: null,
        _colorAbort: null,
      })
      get().rebuildColorBuffer()

      // Auto-pin to summary panel — but skip for very high cardinality, where the
      // summary CategoryDotPlot would choke on a huge categoryMap.
      if (uniqueCount <= CATEGORY_LEGEND_LIST_CAP) {
        const { summaryObsColumns, summaryObsData } = get()
        if (!summaryObsColumns.includes(name)) {
          const nextPinned = [...summaryObsColumns, name]
          const nextData = new Map(summaryObsData)
          nextData.set(name, { codes, categoryMap })
          set({ summaryObsColumns: nextPinned, summaryObsData: nextData })
        }
      }
    })
  },

  clearObsColumn: () => {
    const { _colorAbort } = get()
    if (_colorAbort) _colorAbort.abort()
    set({
      selectedObsColumn: null,
      colorMode: 'category',
      _categoryCodes: null,
      _obsContinuousData: null,
      obsContinuousRange: null,
      categoryMap: [],
      categoryWarning: null,
      highlightedCategories: new Set(),
      radiusBuffer: null,
      _colorAbort: null,
    })
    get().rebuildColorBuffer()
  },

  selectGene: (name) => {
    const { adata, _colorAbort } = get()
    if (!adata) return

    if (_colorAbort) _colorAbort.abort()
    const abortController = new AbortController()
    set({
      selectedGene: name,
      colorBufferLoading: true,
      _colorAbort: abortController,
    })

    adata.geneExpression(name, abortController.signal).then((expression) => {
      const data = expression instanceof Float32Array
        ? expression
        : new Float32Array(expression as ArrayLike<number>)
      const range = computeRange(data)
      set({
        _expressionData: data,
        expressionRange: range,
        _colorAbort: null,
      })
      get().rebuildColorBuffer()

      // Auto-pin to summary panel
      const { summaryGenes, summaryGeneData } = get()
      if (!summaryGenes.includes(name)) {
        const nextPinned = [...summaryGenes, name]
        const nextData = new Map(summaryGeneData)
        nextData.set(name, data)
        set({ summaryGenes: nextPinned, summaryGeneData: nextData })
      }
    })
  },

  clearGene: () => {
    const { _colorAbort } = get()
    if (_colorAbort) _colorAbort.abort()
    set({
      selectedGene: null,
      _expressionData: null,
      expressionRange: null,
      _colorAbort: null,
    })
    get().rebuildColorBuffer()
  },

  setColorScaleName: (name) => {
    set({ colorScaleName: name })
    if (get().colorMode === 'gene' && get()._expressionData) {
      get().rebuildColorBuffer()
    }
  },

  setGeneLabelColumn: (col) => {
    set({ geneLabelColumn: col, geneLabelMap: null })
    if (col) {
      get()._resolveGeneLabels()
    }
  },

  _resolveGeneLabels: async () => {
    const { adata, geneLabelColumn, varNames } = get()
    if (!adata || !geneLabelColumn) return

    try {
      const [symbols, varNamesRaw] = await Promise.all([
        adata.varColumn(geneLabelColumn),
        varNames.length > 0 ? Promise.resolve(varNames) : adata.varNames().then((raw) => raw.map((v) => String(v ?? ''))),
      ])
      const symbolsArr = Array.isArray(symbols) ? symbols : Array.from(symbols as Iterable<unknown>)
      const map = new Map<string, string>()
      for (let i = 0; i < varNamesRaw.length; i++) {
        const varIndex = String(varNamesRaw[i])
        const label = String(symbolsArr[i] ?? '')
        if (label && label !== varIndex) {
          map.set(varIndex, label)
        }
      }
      // Only update if the column hasn't changed while we were fetching
      if (get().geneLabelColumn === geneLabelColumn) {
        set({ geneLabelMap: map })
      }
    } catch {
      // Silently fail — labels are a nicety, not critical
    }
  },
}))

// Attach the summary reconciliation subscriber — runs after store creation
import { attachSummarySubscriber } from './summarySubscriber'
attachSummarySubscriber(useAppStore)

export default useAppStore
