import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Alert, Button, Space, Tabs, Typography } from 'antd'
import { ExportOutlined } from '@ant-design/icons'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { formatCount } from '../../utils/formatCount'
import BackLink from './BackLink'
import { collectionName, harvestState, relativeTime, strataState } from './adminFormat'
import { displayName } from './datasetGroups'
import StoreSelector, { storeShortName } from './StoreSelector'
import StoreRefreshButton from './StoreRefreshButton'
import DatasetDetailsModal from './DatasetDetailsModal'
import { listStores, type AdminStore } from './storesApi'
import InactiveStoreActions from './InactiveStoreActions'
import { Features, Harvest, PrivateIcon, Strata, plural, rolesText } from './statusIcons'
import OverviewTab from './tabs/OverviewTab'
import StoresTab from './tabs/StoresTab'
import FieldsTab from './tabs/FieldsTab'
import StrataTab from './tabs/StrataTab'
import DiagnosticsTab, { DIAGNOSTIC_SECTIONS, type DiagnosticSection } from './tabs/DiagnosticsTab'
import ConfigTab from './tabs/ConfigTab'
import OntologyTab from './tabs/OntologyTab'
import { readiness } from './readiness'
import { useConformance } from './conformanceApi'
import type { AdminDataset as Dataset } from './types'
import { useAdminContext } from './useAdminData'

const { Paragraph, Text, Title } = Typography

const TAB_KEYS = ['overview', 'fields', 'ontology', 'config', 'stores', 'strata', 'diagnostics']
// Links from before Info merged into Overview and before Tags became Fields.
const OLD_TABS: Record<string, string> = { info: 'overview', tags: 'fields' }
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

function HarvestText({ d }: { d: Dataset }) {
  const h = harvestState(d.metadata)
  if (h.kind === 'unknown') return <Text type="warning">Never harvested</Text>
  if (h.kind === 'error') return <Text type="danger">Harvest failed {relativeTime(h.at)}</Text>
  return <Text type="secondary">harvested {relativeTime(h.at)}</Text>
}

function StrataText({ d }: { d: Dataset }) {
  if (harvestState(d.metadata).kind !== 'ok') return null
  const state = strataState(d.metadata)
  if (state === 'none') return <Text type="secondary">no strata</Text>
  if (state === 'unknown') return <Text type="warning">strata unknown</Text>
  const s = d.metadata!.strata!
  return <Text type="secondary">{plural((s.atomic ? 1 : 0) + s.coarse.length, 'strata table')}</Text>
}

/** The active store as the dataset itself describes it, until the stores load. */
function activeFromDataset(d: Dataset): AdminStore {
  return {
    id: '',
    datasource_id: d.datasource_id,
    path: d.path,
    label: null,
    is_active: true,
    created_at: '',
    metadata: d.metadata ?? null,
    explorable_problems: [],
    descriptors: null,
  }
}

function Header({
  dataset,
  shown,
  collection,
  storeBar,
  actions,
}: {
  dataset: Dataset
  /** The dataset as the selected store describes it: counts, harvest and strata. */
  shown: Dataset
  collection: string | null
  storeBar?: ReactNode
  /** Buttons beside the viewer link, e.g. the store refresh. */
  actions?: ReactNode
}) {
  const md = shown.metadata
  const harvested = harvestState(md).kind === 'ok'
  const { collections } = useAdminContext()
  const collectionSlug = collections.find((c) => c.id === dataset.collection_id)?.slug
  const [editing, setEditing] = useState(false)
  return (
    <div data-testid="dataset-header" style={{ marginBottom: 8 }}>
      <BackLink to="/admin" label="Datasets" />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
        <Title level={4} style={{ margin: 0 }}>
          {displayName(dataset.name, collection)}
          {!dataset.is_public && (
            <span style={{ fontSize: 16, marginLeft: 8 }}>
              <PrivateIcon d={dataset} />
            </span>
          )}
        </Title>
        <Space size={12}>
          <Button onClick={() => setEditing(true)}>Edit</Button>
          {actions}
          <Link to={`/view?dataset=${encodeURIComponent(dataset.slug)}`}>
            <span>Open in viewer</span> <ExportOutlined />
          </Link>
        </Space>
      </div>
      <Space size={8} wrap style={{ marginTop: 4, display: 'flex' }}>
        {collection && collectionSlug ? (
          <Link to={`/admin/collections/${collectionSlug}`}>{collection}</Link>
        ) : (
          <Text type="secondary">{collection ?? 'No collection'}</Text>
        )}
        {SEP}
        <Text type="secondary" code copyable style={{ fontSize: 12 }}>
          {dataset.slug}
        </Text>
        {storeBar}
      </Space>
      {dataset.description && (
        <Paragraph type="secondary" ellipsis={{ rows: 2, expandable: true }} style={{ margin: '8px 0 0' }}>
          {dataset.description}
        </Paragraph>
      )}
      <DatasetDetailsModal dataset={dataset} open={editing} onClose={() => setEditing(false)} />
      <Space size={8} wrap style={{ marginTop: 8, display: 'flex' }}>
        {md?.n_obs != null && <Text>{formatCount(md.n_obs)} cells</Text>}
        {md?.n_vars != null && (
          <>
            {SEP}
            <Text>{formatCount(md.n_vars)} genes</Text>
          </>
        )}
        {md && SEP}
        <Space size={4}>
          <Harvest d={shown} />
          <HarvestText d={shown} />
        </Space>
        {harvested && (
          <>
            {SEP}
            <Space size={4}>
              {/* The list's strata indicator reads "none" when there are none; the text below already says so. */}
              {strataState(md) !== 'none' && <Strata d={shown} />}
              <StrataText d={shown} />
            </Space>
          </>
        )}
        {!dataset.is_public && (
          <>
            {SEP}
            <Text type="warning">Private · {rolesText(dataset)}</Text>
          </>
        )}
        {(dataset.chat_enabled || dataset.anonymous_chat || dataset.mcp_enabled) && (
          <>
            {SEP}
            <Features d={dataset} />
          </>
        )}
      </Space>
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
  // fetched again when the dataset or a store changes, and when Overview is shown.
  const [conformanceVersion, setConformanceVersion] = useState(0)
  const bumpConformance = useCallback(() => setConformanceVersion((v) => v + 1), [])
  const onOverview = resolveTab(params.get('tab'), params.get('section')).tab === 'overview'
  const firstRun = useRef(true)
  useEffect(() => {
    if (firstRun.current) firstRun.current = false
    else bumpConformance()
  }, [dataset, onOverview, bumpConformance])
  const conformance = useConformance(slug, stores ? pickStore(stores, params.get('store'))?.id : undefined, conformanceVersion)
  /** After a store changes: its list, and the dataset (the active store's summary shows in the header). */
  const refreshAll = useCallback(async () => {
    await Promise.allSettled([loadStores(), reload()])
    bumpConformance()
  }, [loadStores, reload, bumpConformance])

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
  const openTab = (tab: string, next?: DiagnosticSection) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('tab', tab)
        if (tab === 'diagnostics' && next) p.set('section', next)
        else p.delete('section')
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
  /** The strata planner added a store: list it, then show it on the Stores tab beside the active one. */
  const storeAdded = async (id: string) => {
    await loadStores()
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('tab', 'stores')
        next.set('store', id)
        next.delete('section')
        return next
      },
      { replace: true },
    )
  }
  const activated = async () => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('store')
        return next
      },
      { replace: true },
    )
    await refreshAll()
  }

  const datasource = datasources.find((d) => d.id === selected.datasource_id)
  const collection = collectionName(dataset.collection_id, collections)
  // The header summary describes the selected store. The active store's
  // metadata comes from the dataset, which a metadata refresh updates.
  const shown = selected.is_active ? dataset : { ...dataset, metadata: selected.metadata }
  const harvest = harvestState(shown.metadata)

  const storeBar = stores && stores.length > 1 && (
    <>
      {SEP}
      <StoreSelector stores={stores} selectedId={selected.id} onSelect={selectStore} />
      {!selected.is_active && <InactiveStoreActions slug={dataset.slug} store={selected} onActivated={activated} />}
    </>
  )

  const items = [
    { key: 'overview', label: 'Overview', children: <OverviewTab dataset={dataset} datasource={datasource} store={selected} onStoreChanged={storeChanged} readiness={readiness(shown, selected, fields, conformance)} onOpen={openTab} /> },
    { key: 'fields', label: 'Fields', children: <FieldsTab dataset={dataset} /> },
    { key: 'ontology', label: 'Ontology mapping', children: <OntologyTab dataset={dataset} onOpen={(tab) => openTab(tab)} /> },
    { key: 'config', label: 'Config', children: <ConfigTab dataset={dataset} /> },
    {
      key: 'stores',
      label: 'Stores',
      children: stores ? (
        <StoresTab
          slug={dataset.slug}
          stores={stores}
          datasources={datasources}
          onChanged={refreshAll}
          onSelect={selectStore}
          selected={selected}
          dataset={dataset}
          fields={fields}
          onActivated={activated}
        />
      ) : storesError ? (
        <Alert type="error" showIcon title="Could not load stores" description={storesError} />
      ) : null,
    },
    {
      key: 'strata',
      label: 'Strata',
      children: datasource ? (
        // Opens the store afresh when the selection changes.
        <StrataTab key={`${selected.datasource_id}/${selected.path}`} dataset={dataset} datasource={datasource} store={selected} onStoreAdded={storeAdded} />
      ) : (
        <p>Datasource not found</p>
      ),
    },
    {
      key: 'diagnostics',
      label: 'Diagnostics',
      children: <DiagnosticsTab dataset={dataset} datasource={datasource} store={selected} section={section} onSection={setSection} />,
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
        actions={<StoreRefreshButton dataset={dataset} store={selected} onRefreshed={() => void loadStores()} />}
      />
      {!selected.is_active && (
        <Alert
          type="warning"
          showIcon
          title={`Previewing ${storeShortName(selected)}: not live`}
          description={`Visitors see ${activeStore ? storeShortName(activeStore) : 'the active store'}. Every tab shows this store.`}
          action={
            <Space size={8}>
              <Button size="small" onClick={() => openTab('stores')}>
                Compare
              </Button>
              <Button size="small" onClick={() => activeStore && selectStore(activeStore.id)}>
                Back to active
              </Button>
            </Space>
          }
          style={{ margin: '12px 0' }}
        />
      )}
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
