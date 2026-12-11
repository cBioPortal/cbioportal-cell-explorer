import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Button, Card, Input, Space, Table, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import type { AtomicStrataTable } from '@cbioportal-cell-explorer/zarrstore'
import { openDatasetStores, resolveGeneIndex, type DatasetStores } from '../openDatasetStores'
import { plural } from '../statusIcons'
import StrataExplorer from './StrataExplorer'
import StrataGuide from './StrataGuide'
import { rollUp } from '../strataRollup'
import type { AdminDataset, AdminDatasource } from '../types'

const { Text } = Typography

const SMALL_GROUP = 10
const SEP = '\u0000'

interface Props {
  dataset: AdminDataset
  datasource: AdminDatasource
}

interface TableInfo { name: string; axes: string[]; n: number }

interface GroupRow {
  key: string
  label: string
  nCells: number
  mean?: number
  frac?: number
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const fixed = (v: number | undefined) => (v == null ? '—' : v.toFixed(3))

/**
 * Strata tables: pick one to see its groups (one small read of n_cells), and
 * look up a gene to add its mean and fraction expressing to the same rows.
 * The gene is read once from the atomic table and rolled up locally, so
 * switching tables keeps it without another read.
 */
export default function StrataTab({ dataset, datasource }: Props) {
  const strata = dataset.metadata?.strata ?? null
  const tables: TableInfo[] = useMemo(
    () =>
      strata
        ? [
            ...(strata.atomic ? [{ name: 'atomic', axes: strata.atomic.axes, n: strata.atomic.n_strata }] : []),
            ...strata.coarse.map((c) => ({ name: c.slug, axes: c.axes, n: c.n_strata })),
          ]
        : [],
    [strata],
  )
  const hasAtomic = !!strata?.atomic

  const storesRef = useRef<Promise<DatasetStores> | null>(null)
  const [selected, setSelected] = useState<string | undefined>(tables[0]?.name)
  const [attempt, setAttempt] = useState(0)
  const [openError, setOpenError] = useState<string | null>(null)
  const [sizes, setSizes] = useState<{ table: string; rows: GroupRow[] } | null>(null)
  const [sizeError, setSizeError] = useState<string | null>(null)
  const [atomicCounts, setAtomicCounts] = useState<{ stratumKeys: string[][]; nCells: ArrayLike<number> } | null>(null)
  const [atomicError, setAtomicError] = useState<string | null>(null)

  const [gene, setGene] = useState('')
  const [geneData, setGeneData] = useState<{ label: string; atomic: AtomicStrataTable } | null>(null)
  const [geneError, setGeneError] = useState<string | null>(null)
  const [geneBusy, setGeneBusy] = useState(false)
  const geneAbort = useRef<AbortController | null>(null)

  const getStores = (): Promise<DatasetStores> => {
    if (!storesRef.current) {
      const p = openDatasetStores(dataset.slug, dataset, datasource)
      storesRef.current = p
      p.catch(() => {
        if (storesRef.current === p) storesRef.current = null
      })
    }
    return storesRef.current
  }

  // Load the chosen table's group sizes. A fresh controller per run, so
  // StrictMode's mount-cleanup-mount aborts only the first run.
  useEffect(() => {
    if (!selected) return
    const ctrl = new AbortController()
    setSizeError(null)
    ;(async () => {
      let stores: DatasetStores
      try {
        stores = await getStores()
      } catch (e) {
        if (!ctrl.signal.aborted) setOpenError(message(e))
        return
      }
      try {
        const c = await stores.strata.readStrataCounts(selected, ctrl.signal)
        if (ctrl.signal.aborted) return
        setSizes({
          table: selected,
          rows: c.stratumKeys.map((k, i) => ({ key: k.join(SEP), label: k.join(' · '), nCells: c.nCells[i] })),
        })
      } catch (e) {
        if (!ctrl.signal.aborted) setSizeError(message(e))
      }
    })()
    return () => ctrl.abort()
    // getStores reads the dataset props, which are fixed for this tab (keyed by slug).
  }, [selected, attempt])

  // The grouping table's labels and cell counts, for the explorer (no gene data).
  useEffect(() => {
    if (!hasAtomic) return
    const ctrl = new AbortController()
    setAtomicError(null)
    ;(async () => {
      let stores: DatasetStores
      try {
        stores = await getStores()
      } catch {
        return // the groups panel reports "could not open" and offers Retry
      }
      try {
        const c = await stores.strata.readStrataCounts('atomic', ctrl.signal)
        if (!ctrl.signal.aborted) setAtomicCounts({ stratumKeys: c.stratumKeys, nCells: c.nCells })
      } catch (e) {
        if (!ctrl.signal.aborted) setAtomicError(message(e))
      }
    })()
    return () => ctrl.abort()
    // getStores reads the dataset props, which are fixed for this tab (keyed by slug).
  }, [hasAtomic, attempt])

  useEffect(() => () => geneAbort.current?.abort(), [])

  const lookUp = async () => {
    const label = gene.trim()
    if (!label || !hasAtomic) return
    geneAbort.current?.abort()
    const ctrl = new AbortController()
    geneAbort.current = ctrl
    setGeneBusy(true)
    setGeneError(null)
    try {
      let stores: DatasetStores
      try {
        stores = await getStores()
      } catch (e) {
        if (!ctrl.signal.aborted) setOpenError(message(e))
        return
      }
      const idx = await resolveGeneIndex(stores.adata, label)
      if (ctrl.signal.aborted) return
      if (idx == null) {
        setGeneError(`Gene ${label} not found`)
        return
      }
      const atomic = await stores.strata.readAtomicGenes([idx], ctrl.signal)
      if (!ctrl.signal.aborted) setGeneData({ label, atomic })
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
  }

  const table = tables.find((t) => t.name === selected)
  const rows: GroupRow[] | null = useMemo(() => {
    if (!sizes || sizes.table !== selected || !table) return null
    if (!geneData) return sizes.rows
    const stats = new Map(rollUp(geneData.atomic, table.axes).map((r) => [r.key.join(SEP), r]))
    return sizes.rows.map((r) => {
      const s = stats.get(r.key)
      return { ...r, mean: s?.mean, frac: s?.fracExpressing }
    })
  }, [sizes, selected, table, geneData])

  if (strata == null) {
    return <p>Unknown: not harvested yet, or the strata read failed. Run a metadata refresh, then check the server logs.</p>
  }
  if (tables.length === 0) return <StrataGuide dataset={dataset} />

  const summary = [strata.atomic ? 'atomic' : null, strata.coarse.length ? plural(strata.coarse.length, 'coarse table') : null]
    .filter(Boolean)
    .join(' + ')

  const groupColumns: ColumnsType<GroupRow> = [
    { title: 'Group', dataIndex: 'label', sorter: (a, b) => a.label.localeCompare(b.label) },
    { title: 'Cells', dataIndex: 'nCells', width: 110, align: 'right', sorter: (a, b) => a.nCells - b.nCells, defaultSortOrder: 'descend' },
    ...(geneData
      ? ([
          { title: `${geneData.label} mean`, dataIndex: 'mean', width: 130, align: 'right', render: fixed, sorter: (a, b) => (a.mean ?? -1) - (b.mean ?? -1) },
          { title: `${geneData.label} fraction`, dataIndex: 'frac', width: 150, align: 'right', render: fixed, sorter: (a, b) => (a.frac ?? -1) - (b.frac ?? -1) },
        ] as ColumnsType<GroupRow>)
      : []),
  ]

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <StrataGuide dataset={dataset} />
      {strata.atomic &&
        (atomicError ? (
          <Alert type="error" showIcon title="Could not load the grouping table" description={atomicError} />
        ) : (
          <StrataExplorer axes={strata.atomic.axes} counts={atomicCounts} />
        ))}
      <Card size="small" title={`Schema ${strata.schema_version ?? '—'} · ${summary}`} styles={{ body: { padding: 0 } }}>
        <div data-testid="strata-tables">
          <Table<TableInfo>
            size="small"
            rowKey="name"
            pagination={false}
            dataSource={tables}
            onRow={(t) => ({
              onClick: () => setSelected(t.name),
              style: { cursor: 'pointer', background: t.name === selected ? '#e6f4ff' : undefined },
            })}
            columns={[
              { title: 'Table', dataIndex: 'name', width: 220, render: (n: string) => <Text strong={n === selected}>{n}</Text> },
              { title: 'Axes', dataIndex: 'axes', render: (a: string[]) => a.join(', ') },
              { title: 'Groups', dataIndex: 'n', width: 120, align: 'right', render: (n: number) => plural(n, 'group') },
            ]}
          />
        </div>
      </Card>

      <Card
        size="small"
        title={table ? `${table.name} · groups` : 'Groups'}
        extra={
          <Space size={4} wrap>
            <Input
              size="small"
              style={{ width: 140 }}
              placeholder="Gene"
              value={gene}
              disabled={!hasAtomic}
              onChange={(e) => setGene(e.target.value)}
              onPressEnter={lookUp}
            />
            <Button size="small" onClick={lookUp} loading={geneBusy} disabled={!hasAtomic}>
              Look up
            </Button>
            {geneData && (
              <Button size="small" type="link" onClick={() => setGeneData(null)}>
                Clear {geneData.label}
              </Button>
            )}
          </Space>
        }
        styles={{ body: { padding: openError || sizeError ? 12 : 0 } }}
      >
        {!hasAtomic && (
          <div style={{ padding: '8px 12px' }}>
            <Text type="secondary">Gene lookup needs the atomic table</Text>
          </div>
        )}
        {geneError && <Alert type="warning" showIcon title={geneError} style={{ margin: 12 }} />}
        {openError ? (
          <Alert
            type="error"
            showIcon
            title="Could not open dataset"
            description={openError}
            action={<Button size="small" onClick={retry}>Retry</Button>}
          />
        ) : sizeError ? (
          <Alert type="error" showIcon title={sizeError} />
        ) : (
          <div data-testid="strata-groups">
            <Table<GroupRow>
              size="small"
              rowKey="key"
              loading={rows == null}
              dataSource={rows ?? []}
              columns={groupColumns}
              pagination={{ pageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
              onRow={(r) => (r.nCells < SMALL_GROUP ? { style: { background: 'rgba(250, 173, 20, 0.18)' } } : {})}
            />
          </div>
        )}
      </Card>
    </Space>
  )
}
