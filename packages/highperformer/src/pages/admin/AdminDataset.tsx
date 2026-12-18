import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Alert, Button, Space, Tabs, Tag, Typography, message } from 'antd'
import { ExportOutlined } from '@ant-design/icons'
import { Link, useHref, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { formatCount } from '../../utils/formatCount'
import { collectionName, harvestState } from './adminFormat'
import { displayName } from './datasetGroups'
import StoreSelector from './StoreSelector'
import DatasetDetailsCard from './DatasetDetailsCard'
import { listStores, type AdminStore } from './storesApi'
import { datasetForStore } from './storeView'
import { PrivateIcon } from './statusIcons'
import OverviewTab from './tabs/OverviewTab'
import ReadinessStrip from './ReadinessStrip'
import StoresTab from './tabs/StoresTab'
import FieldsTab from './tabs/FieldsTab'
import StrataTab from './tabs/StrataTab'
import DiagnosticsTab, { DIAGNOSTIC_SECTIONS, type DiagnosticSection } from './tabs/DiagnosticsTab'
import { AccessCard, DefaultViewCard } from './tabs/ConfigCards'
import OntologyTab from './tabs/OntologyTab'
import { readiness } from './readiness'
import { useConformance } from './conformanceApi'
import type { AdminDataset as Dataset } from './types'
import { useAdminContext } from './useAdminData'

const { Text, Title } = Typography

const TAB_KEYS = ['overview', 'fields', 'ontology', 'versions', 'strata', 'diagnostics']
// Links from before Info and Config merged into Overview, Tags became Fields and Stores became Versions;
// the API's readiness items still name 'stores'.
const OLD_TABS: Record<string, string> = { info: 'overview', config: 'overview', tags: 'fields', stores: 'versions' }
const isSection = (s: string | null): s is DiagnosticSection => DIAGNOSTIC_SECTIONS.includes(s as DiagnosticSection)

/** The tab and Diagnostics section a `?tab=`/`?section=` pair opens; old Storage and Performance tabs open Diagnostics. */
export function resolveTab(tab: string | null, section: string | null): { tab: string; section: DiagnosticSection } {
  const requested = tab ?? 'overview'
  if (isSection(requested)) return { tab: 'diagnostics', section: requested }
  // Inspect (Strata, Storage and Performance in one tab) never shipped; its links still land.
  if (requested === 'inspect') return isSection(section) ? { tab: 'diagnostics', section } : { tab: 'strata', section: 'storage' }
  const mapped = OLD_TABS[requested] ?? requested
  return { tab: TAB_KEYS.includes(mapped) ? mapped : 'overview', section: isSection(section) ? section : 'storage' }
}

const SEP = <Text type="secondary">·</Text>

/** The active store as the dataset itself describes it, until the stores load. */
function activeFromDataset(d: Dataset): AdminStore {
  return {
    id: '',
    datasource_id: d.datasource_id,
    path: d.path,
    label: null,
    version: 0,
    is_active: true,
    last_live_at: null,
    created_at: '',
    metadata: d.metadata ?? null,
    explorable_problems: [],
    descriptors: null,
    bindings: d.bindings ?? [],
    default_view: d.default_view ?? null,
  }
}

function Header({
  dataset,
  shown,
  collection,
  storeBar,
  status,
  viewStore,
}: {
  dataset: Dataset
  /** The dataset as the selected store describes it: counts, harvest and strata. */
  shown: Dataset
  collection: string | null
  storeBar?: ReactNode
  /** What is done and what is left; each chip opens the tab where it is changed. */
  status: ReactNode
  /** The selected store when it isn't live: Open in viewer opens that version. */
  viewStore?: string
}) {
  const md = shown.metadata
  const { collections } = useAdminContext()
  const navigate = useNavigate()
  const collectionSlug = collections.find((c) => c.id === dataset.collection_id)?.slug
  const viewer = `/view?dataset=${encodeURIComponent(dataset.slug)}${viewStore ? `&store=${encodeURIComponent(viewStore)}` : ''}`
  // Under the app's base path, so a copied or new-tab link works too.
  const viewerHref = useHref(viewer)
  return (
    <div data-testid="dataset-header" style={{ marginBottom: 16 }}>
      <Space size={6} style={{ fontSize: 14 }}>
        <Link to="/admin" style={{ color: 'rgba(0,0,0,0.45)' }}>
          Datasets
        </Link>
        {collection && collectionSlug && (
          <>
            <Text type="secondary">/</Text>
            <Link to={`/admin/collections/${collectionSlug}`} style={{ color: 'rgba(0,0,0,0.45)' }}>
              {collection}
            </Link>
          </>
        )}
      </Space>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginTop: 4 }}>
        <Title level={4} style={{ margin: 0 }}>
          {displayName(dataset.name, collection)}
          {!dataset.is_public && (
            <span style={{ fontSize: 16, marginLeft: 8 }}>
              <PrivateIcon d={dataset} />
            </span>
          )}
        </Title>
        <Button
          type="primary"
          href={viewerHref}
          icon={<ExportOutlined />}
          iconPlacement="end"
          style={{ flex: 'none' }}
          onClick={(e) => {
            // A plain click stays in the app; a modified click opens a new tab as usual.
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
            e.preventDefault()
            navigate(viewer)
          }}
        >
          Open in viewer
        </Button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 6, marginTop: 8 }}>
        {(md?.n_obs != null || md?.n_vars != null || storeBar) && (
          <Space size={8} wrap data-testid="dataset-size">
            {md?.n_obs != null && <Text>{formatCount(md.n_obs)} cells</Text>}
            {md?.n_vars != null && (
              <>
                {SEP}
                <Text>{formatCount(md.n_vars)} genes</Text>
              </>
            )}
            {storeBar && (md?.n_obs != null || md?.n_vars != null) && SEP}
            {storeBar}
          </Space>
        )}
        {status}
      </div>
    </div>
  )
}

/** The store `?store=` names, else the active one, else the first. */
function pickStore(stores: AdminStore[], wanted: string | null): AdminStore | undefined {
  return stores.find((x) => x.id === wanted) ?? stores.find((x) => x.is_active) ?? stores[0]
}

export default function AdminDataset() {
  const { slug } = useParams<{ slug: string }>()
  const { datasets, collections, datasources, fields, reload } = useAdminContext()
  const [params, setParams] = useSearchParams()
  const dataset = datasets.find((d) => d.slug === slug)

  const [stores, setStores] = useState<AdminStore[] | null>(null)
  const [storesError, setStoresError] = useState<string | null>(null)
  const loadStores = useCallback(async () => {
    if (!slug) return
    const r = await listStores(slug)
    if ('error' in r) setStoresError(r.error)
    else {
      setStoresError(null)
      setStores(r.data)
    }
  }, [slug])
  useEffect(() => {
    setStores(null)
    void loadStores()
  }, [loadStores])
  // Conformance follows the selected store (`?store=` or the active one), and is
  // fetched again when the dataset, a store, the tab or the value map changes:
  // the level chip in the header shows on every tab.
  const [conformanceVersion, setConformanceVersion] = useState(0)
  const bumpConformance = useCallback(() => setConformanceVersion((v) => v + 1), [])
  const currentTab = resolveTab(params.get('tab'), params.get('section')).tab
  const firstRun = useRef(true)
  useEffect(() => {
    if (firstRun.current) firstRun.current = false
    else bumpConformance()
  }, [dataset, currentTab, bumpConformance])
  // The selected store once the stores load; until then the dataset stands in for the active one.
  const loaded = stores?.length ? pickStore(stores, params.get('store')) : undefined
  const conformance = useConformance(slug, loaded?.id, conformanceVersion)
  // The dataset as the selected store describes it, kept stable so tabs don't reload on every render.
  const forStore = useMemo(() => (dataset && loaded ? datasetForStore(dataset, loaded) : dataset), [dataset, loaded])
  /**
   * After a store changes: its list, and the dataset (the active store's summary shows in the header).
   * Both reload even if one fails; then it rejects with the first failure, so a caller can warn.
   */
  const refreshAll = useCallback(async () => {
    const results = await Promise.allSettled([loadStores(), reload()])
    bumpConformance()
    const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (failed) throw failed.reason
  }, [loadStores, reload, bumpConformance])
  /** refreshAll for callers that don't report a failure themselves. */
  const refreshOrWarn = useCallback(
    () =>
      refreshAll().catch((e: unknown) => {
        message.warning(`Reloading failed: ${e instanceof Error ? e.message : String(e)}`)
      }),
    [refreshAll],
  )

  /** A descriptor change returns the store: swap it in, and reload the dataset (the header summary). */
  const storeChanged = (updated: AdminStore) => {
    setStores((prev) => prev && prev.map((x) => (x.id === updated.id ? updated : x)))
    bumpConformance()
    void reload()
  }

  if (!dataset) {
    return (
      <div>
        <p>No dataset with slug {slug}</p>
        <Link to="/admin">Back to datasets</Link>
      </div>
    )
  }

  const { tab: active, section } = resolveTab(params.get('tab'), params.get('section'))
  const openTab = (tab: string, next?: DiagnosticSection, field?: string) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', tab)
        if (tab === 'diagnostics' && next) p.set('section', next)
        else p.delete('section')
        // The Ontology mapping tab opens on `?field=`.
        if (field) p.set('field', field)
        return p
      },
      { replace: true },
    )
  const setSection = (next: DiagnosticSection) => openTab('diagnostics', next)

  // `?store=<id>`; absent or unknown means the active store.
  const known = stores?.length ? stores : [activeFromDataset(dataset)]
  const activeStore = known.find((x) => x.is_active)
  const selected = pickStore(known, params.get('store'))!
  const selectStore = (id: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (known.find((x) => x.id === id)?.is_active) next.delete('store')
        else next.set('store', id)
        return next
      },
      { replace: true },
    )
  const activated = async () => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('store')
        return next
      },
      { replace: true },
    )
    await refreshOrWarn()
  }

  const datasource = datasources.find((d) => d.id === selected.datasource_id)
  const collection = collectionName(dataset.collection_id, collections)
  // Every tab and the header describe the selected store. The active store's
  // metadata comes from the dataset, which a metadata refresh updates.
  const shown = forStore ?? dataset
  // A draft's id for the calls that target it; the live store (or the stand-in while stores load) needs none.
  const draftId = selected.is_active ? undefined : selected.id
  // A URL naming a store waits for the stores, so an edit meant for a draft can't reach the live store.
  const storesAlert = storesError && <Alert type="error" showIcon title="Could not load the versions" description={storesError} />
  const forSelected = (tab: ReactNode) =>
    !params.get('store') || stores ? tab : (storesAlert || <Text type="secondary">Loading the version…</Text>)
  const harvest = harvestState(shown.metadata)

  // With more than one version: the picker, and for a version that isn't live its stage and actions.
  // The cards and tabs that follow a picked version that isn't live carry a tag; the live version and a
  // single-version dataset show none.
  const multiVersion = !!stores && stores.length > 1
  const tagVersion = multiVersion && !selected.is_active ? selected.version : undefined
  const storeBar = multiVersion && (
    <span
      data-testid="version-bar"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        ...(selected.is_active ? {} : { background: '#fffbe6', border: '1px solid #ffe58f', borderRadius: 6, padding: '1px 6px' }),
      }}
    >
      <StoreSelector stores={stores} selectedId={selected.id} onSelect={selectStore} />
      {selected.is_active && (
        <Tag color="green" style={{ marginInlineEnd: 0 }}>
          Live
        </Tag>
      )}
      {!selected.is_active && (
        <Button size="small" type="link" style={{ padding: '0 4px' }} onClick={() => openTab('versions')}>
          Compare with live
        </Button>
      )}
    </span>
  )

  const items = [
    { key: 'overview', label: 'Overview', children: <OverviewTab
          dataset={dataset}
          datasource={datasource}
          store={selected}
          onStoreChanged={storeChanged}
          details={<DatasetDetailsCard dataset={dataset} />}
          tagVersion={tagVersion}
          access={<AccessCard dataset={dataset} />}
          defaultView={forSelected(<DefaultViewCard dataset={shown} store={draftId} version={selected.version} tagVersion={tagVersion} onChanged={refreshAll} />)}
        /> },
    { key: 'fields', label: 'Field mapping', children: forSelected(<FieldsTab dataset={shown} store={draftId} version={selected.version} tagVersion={tagVersion} onChanged={refreshAll} />) },
    {
      key: 'ontology',
      label: 'Ontology mapping',
      children: forSelected(
        <OntologyTab dataset={shown} store={draftId} version={selected.version} tagVersion={tagVersion} onChanged={refreshOrWarn} onOpen={(tab) => openTab(tab)} onMapChanged={bumpConformance} />,
      ),
    },
    {
      key: 'versions',
      label: 'Versions',
      children: stores ? (
        <StoresTab
          slug={dataset.slug}
          stores={stores}
          dataset={dataset}
          datasources={datasources}
          onChanged={refreshOrWarn}
          onSelect={selectStore}
          selected={selected}
          fields={fields}
          onActivated={activated}
        />
      ) : (
        storesAlert || null
      ),
    },
    {
      key: 'strata',
      label: 'Strata',
      children: datasource ? (
        // Opens the store afresh when the selection changes.
        <StrataTab key={`${selected.datasource_id}/${selected.path}`} dataset={dataset} datasource={datasource} store={selected} tagVersion={tagVersion} />
      ) : (
        <p>Datasource not found</p>
      ),
    },
    {
      key: 'diagnostics',
      label: 'Diagnostics',
      children: <DiagnosticsTab dataset={dataset} datasource={datasource} store={selected} tagVersion={tagVersion} section={section} onSection={setSection} />,
    },
  ]

  return (
    <div>
      <Header
        key={`header-${dataset.slug}`}
        dataset={dataset}
        shown={shown}
        collection={collection}
        storeBar={storeBar}
        status={<ReadinessStrip readiness={readiness(shown, selected, fields, conformance)} onOpen={openTab} />}
        viewStore={draftId}
      />
      {harvest.kind === 'error' && (
        <Alert
          type="error"
          showIcon
          title="Harvest failed"
          description={harvest.error}
          action={<Link to={`/admin/logs?dataset=${encodeURIComponent(dataset.slug)}`}>See logs</Link>}
          style={{ margin: '12px 0' }}
        />
      )}
      <Tabs
        key={`tabs-${dataset.slug}`}
        activeKey={active}
        onChange={(key) =>
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev)
              next.set('tab', key)
              if (key !== 'diagnostics') next.delete('section')
              return next
            },
            { replace: true },
          )
        }
        items={items}
      />
    </div>
  )
}
