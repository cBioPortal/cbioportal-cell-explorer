import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Button, Card, Collapse, Space, Tag, Typography } from 'antd'
import { openDatasetStores, type DatasetStores } from '../openDatasetStores'
import type { AdminStore } from '../storesApi'
import StrataExplorer, { type GeneSums } from './StrataExplorer'
import StrataGuide from './StrataGuide'
import StrataPlanner from './StrataPlanner'
import { geneNames, loadRawSample } from '../rawSample'
import GeneSearch, { type PickedGene } from './GeneSearch'
import { geneReadSize, loadGeneByGroup } from '../geneByGroup'
import type { AdminDataset, AdminDatasource } from '../types'

const { Text } = Typography

interface Props {
  dataset: AdminDataset
  /** The datasource of `store`. */
  datasource: AdminDatasource
  store: AdminStore
  /** After the planner adds the new store: open it. */
  onStoreAdded?: (id: string) => void
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const sameColumns = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/**
 * Strata tables: the diagram (from harvested metadata), the grouping table's
 * rows summed by the chosen column(s), then chat speeds. Only the grouping table is read (its
 * labels and cell counts, one small read); every tree and every shortcut
 * table's groups are sums of its rows. A looked-up gene is read from the raw
 * data (its column plus the grouping columns) and summed into the same rows.
 */
export default function StrataTab({ dataset: activeDataset, datasource, store, onStoreAdded = () => {} }: Props) {
  // The dataset as the selected store describes it (summary, strata).
  const dataset = useMemo(() => ({ ...activeDataset, metadata: store.metadata, path: store.path }), [activeDataset, store])
  // The selected store's gene symbol column (null: the var index).
  const symbolColumn = store.descriptors?.effective.gene_symbol_column ?? null
  const strata = dataset.metadata?.strata ?? null
  const atomic = strata?.atomic ?? null

  const storesRef = useRef<Promise<DatasetStores> | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [openError, setOpenError] = useState<string | null>(null)
  const [counts, setCounts] = useState<{ stratumKeys: string[][]; nCells: ArrayLike<number> } | null>(null)
  const [countsError, setCountsError] = useState<string | null>(null)
  /** Columns the Groups table sums by; defaults to the grouping table's first column. */
  const [groupBy, setGroupBy] = useState<string[]>(() => atomic?.axes.slice(0, 1) ?? [])

  const [gene, setGene] = useState<PickedGene | null>(null)
  const [geneData, setGeneData] = useState<GeneSums | null>(null)
  const [geneError, setGeneError] = useState<string | null>(null)
  const [geneBusy, setGeneBusy] = useState(false)
  const geneAbort = useRef<AbortController | null>(null)

  const getStores = (): Promise<DatasetStores> => {
    if (!storesRef.current) {
      const p = openDatasetStores(dataset.slug, dataset, datasource, store, symbolColumn)
      storesRef.current = p
      p.catch(() => {
        if (storesRef.current === p) storesRef.current = null
      })
    }
    return storesRef.current
  }

  // The grouping table's labels and cell counts. A fresh controller per run,
  // so StrictMode's mount-cleanup-mount aborts only the first run.
  useEffect(() => {
    if (!atomic) return
    const ctrl = new AbortController()
    setCountsError(null)
    ;(async () => {
      let stores: DatasetStores
      try {
        stores = await getStores()
      } catch (e) {
        if (!ctrl.signal.aborted) setOpenError(message(e))
        return
      }
      try {
        const c = await stores.strata.readStrataCounts('atomic', ctrl.signal)
        if (!ctrl.signal.aborted) setCounts({ stratumKeys: c.stratumKeys, nCells: c.nCells })
      } catch (e) {
        if (!ctrl.signal.aborted) setCountsError(message(e))
      }
    })()
    return () => ctrl.abort()
    // getStores reads the dataset props, which are fixed for this tab (keyed by slug).
  }, [atomic, attempt])

  useEffect(() => () => geneAbort.current?.abort(), [])

  /** Pick (or clear) a gene and sum it into the groups, like choosing a gene in the viewer. */
  const pickGene = async (picked: PickedGene | null) => {
    geneAbort.current?.abort()
    setGene(picked)
    setGeneError(null)
    // Drop the previous gene's columns now, so they never sit under the new gene's name.
    setGeneData(null)
    if (!picked || !atomic) {
      setGeneBusy(false)
      return
    }
    const { index: idx, label } = picked
    const ctrl = new AbortController()
    geneAbort.current = ctrl
    setGeneBusy(true)
    try {
      let stores: DatasetStores
      try {
        stores = await getStores()
      } catch (e) {
        if (!ctrl.signal.aborted) setOpenError(message(e))
        return
      }
      // From the raw data, not the grouping table: each grouping-table chunk
      // holds every gene for a few rows, so one gene would mean reading it all.
      const sums = await loadGeneByGroup(stores.adata, atomic.axes, idx, label, ctrl.signal)
      if (ctrl.signal.aborted) return
      setGeneData(sums)
      if (Array.from(sums.nnz).every((n) => n === 0) && Array.from(sums.sumX).every((v) => v === 0)) {
        setGeneError(`${label} is 0 in every cell of this dataset; it may be marked as filtered out.`)
      }
    } catch (e) {
      if (!ctrl.signal.aborted) setGeneError(message(e))
    } finally {
      if (!ctrl.signal.aborted) setGeneBusy(false)
    }
  }

  const retry = () => {
    storesRef.current = null
    setOpenError(null)
    setAttempt((a) => a + 1)
    // A lookup that failed on the same open error runs again too.
    if (gene && !geneData) void pickGene(gene)
  }

  if (strata == null) {
    return (
      <>
        <p>Unknown: not harvested yet, or the strata read failed. Use Refresh metadata on the Overview tab, then check the server logs.</p>
      </>
    )
  }
  if (!atomic && strata.coarse.length === 0) {
    return (
      <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
        <StrataGuide dataset={dataset} />
        <Card size="small" title="Plan strata tables">
          <StrataPlanner dataset={dataset} store={store} mode="new" openStores={getStores} onStoreAdded={onStoreAdded} />
        </Card>
      </Space>
    )
  }

  // Diagram ↔ Groups: a box selects its columns; the box whose columns match
  // the current grouping is highlighted.
  const selectedTable =
    atomic && sameColumns(atomic.axes, groupBy) ? 'atomic' : strata.coarse.find((c) => sameColumns(c.axes, groupBy))?.slug
  const selectTable = (name: string) => {
    const cols = name === 'atomic' ? atomic?.axes : strata.coarse.find((c) => c.slug === name)?.axes
    if (cols?.length) setGroupBy(cols)
  }

  const geneTools = (
    <GeneSearch
      loadGenes={() => getStores().then((st) => geneNames(st.adata, symbolColumn))}
      value={gene}
      onChange={pickGene}
      loading={geneBusy}
    />
  )

  const notice = openError ? (
    <Alert
      type="error"
      showIcon
      title="Could not open dataset"
      description={openError}
      action={<Button size="small" onClick={retry}>Retry</Button>}
    />
  ) : countsError ? (
    <Alert type="error" showIcon title="Could not load the grouping table" description={countsError} />
  ) : geneError ? (
    <Alert type="warning" showIcon title={geneError} />
  ) : null

  const groups = atomic ? (
    <StrataExplorer
      axes={atomic.axes}
      counts={counts}
      columns={groupBy}
      onColumnsChange={setGroupBy}
      source={
        <Tag
          data-testid="groups-source"
          color={selectedTable === 'atomic' ? 'blue' : selectedTable ? 'cyan' : undefined}
          style={{ fontWeight: 'normal' }}
        >
          {selectedTable === 'atomic'
            ? 'Grouping table'
            : selectedTable
              ? `Shortcut table · ${groupBy.join(' · ')}`
              : 'Custom grouping'}
        </Tag>
      }
      gene={geneData}
      toolbar={geneTools}
      notice={notice}
      hint={`Pick a gene to add its mean and % of cells above 0. It reads that gene for every cell${
        dataset.metadata?.n_obs != null ? ` (${geneReadSize(dataset.metadata.n_obs, atomic.axes.length)})` : ''
      }.`}
    />
  ) : (
    <Card size="small" title="Groups">
      <Text type="secondary">Exploring groups and looking up genes needs the grouping table</Text>
    </Card>
  )

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <StrataGuide
        dataset={dataset}
        counts={counts}
        countsError={openError ?? countsError}
        loadSample={atomic ? () => getStores().then((st) => loadRawSample(st.adata, atomic.axes, symbolColumn)) : undefined}
        selectedTable={selectedTable}
        onSelectTable={atomic ? selectTable : undefined}
        afterDiagram={groups}
      />
      {atomic && (
        <Collapse
          items={[
            {
              key: 'shortcut',
              label: 'Add a shortcut table',
              children: (
                <StrataPlanner dataset={dataset} store={store} mode="shortcut" counts={counts} openStores={getStores} onStoreAdded={onStoreAdded} />
              ),
            },
          ]}
        />
      )}
    </Space>
  )
}
