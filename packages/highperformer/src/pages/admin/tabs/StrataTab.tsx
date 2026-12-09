import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Input, Select, Table } from 'antd'
import { openDatasetStores, resolveGeneIndex, type DatasetStores } from '../openDatasetStores'
import { rollUp, type RolledRow } from '../strataRollup'
import type { AdminDataset, AdminDatasource } from '../types'

const SMALL_GROUP = 10

interface Props {
  dataset: AdminDataset
  datasource: AdminDatasource
}

interface CountRow { key: string; label: string; nCells: number }

const smallStyle = (nCells: number) =>
  nCells < SMALL_GROUP ? { style: { background: 'rgba(250, 173, 20, 0.18)' } } : {}

export default function StrataTab({ dataset, datasource }: Props) {
  const strata = dataset.metadata?.strata ?? null
  const tables = strata
    ? [
        ...(strata.atomic ? [{ name: 'atomic', axes: strata.atomic.axes, n: strata.atomic.n_strata }] : []),
        ...strata.coarse.map((c) => ({ name: c.slug, axes: c.axes, n: c.n_strata })),
      ]
    : []
  const hasAtomic = !!strata?.atomic

  const [openError, setOpenError] = useState<string | null>(null)
  const storesRef = useRef<Promise<DatasetStores> | null>(null)
  const abortRef = useRef<AbortController>(new AbortController())

  const [sizeTable, setSizeTable] = useState(tables[0]?.name)
  const [sizeRows, setSizeRows] = useState<CountRow[] | null>(null)
  const [sizeError, setSizeError] = useState<string | null>(null)
  const [sizeBusy, setSizeBusy] = useState(false)

  const [gene, setGene] = useState('')
  const [geneTable, setGeneTable] = useState(tables[0]?.name)
  const [geneRows, setGeneRows] = useState<RolledRow[] | null>(null)
  const [geneError, setGeneError] = useState<string | null>(null)
  const [geneBusy, setGeneBusy] = useState(false)

  useEffect(() => {
    const ctrl = new AbortController()
    abortRef.current = ctrl
    return () => ctrl.abort()
  }, [])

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

  const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

  const loadSizes = async () => {
    if (!sizeTable) return
    setSizeBusy(true)
    setSizeError(null)
    let stores: DatasetStores
    try {
      stores = await getStores()
    } catch (e) {
      if (!abortRef.current.signal.aborted) setOpenError(message(e))
      setSizeBusy(false)
      return
    }
    try {
      const c = await stores.strata.readStrataCounts(sizeTable, abortRef.current.signal)
      if (abortRef.current.signal.aborted) { setSizeBusy(false); return }
      setSizeRows(c.stratumKeys.map((k, i) => ({ key: String(i), label: k.join(' · '), nCells: c.nCells[i] })))
    } catch (e) {
      if (!abortRef.current.signal.aborted) setSizeError(message(e))
    }
    setSizeBusy(false)
  }

  const lookupGene = async () => {
    const label = gene.trim()
    const table = tables.find((t) => t.name === geneTable)
    if (!label || !table) return
    setGeneBusy(true)
    setGeneError(null)
    setGeneRows(null)
    let stores: DatasetStores
    try {
      stores = await getStores()
    } catch (e) {
      if (!abortRef.current.signal.aborted) setOpenError(message(e))
      setGeneBusy(false)
      return
    }
    try {
      const idx = await resolveGeneIndex(stores.adata, label)
      if (idx == null) {
        setGeneError(`Gene ${label} not found`)
      } else {
        const atomic = await stores.strata.readAtomicGenes([idx], abortRef.current.signal)
        if (abortRef.current.signal.aborted) { setGeneBusy(false); return }
        setGeneRows(rollUp(atomic, table.axes))
      }
    } catch (e) {
      if (!abortRef.current.signal.aborted) setGeneError(message(e))
    }
    setGeneBusy(false)
  }

  const tableOptions = tables.map((t) => ({ value: t.name, label: t.name }))

  let summary
  if (strata == null) {
    summary = <p>Unknown: not harvested yet, or the strata read failed. Run a metadata refresh, then check the server logs.</p>
  } else if (tables.length === 0) {
    summary = <p>This dataset has no strata tables</p>
  } else {
    summary = (
      <>
        <p>Schema version {strata.schema_version ?? '—'}</p>
        <Table
          size="small"
          pagination={false}
          rowKey="name"
          dataSource={tables}
          columns={[
            { title: 'Table', dataIndex: 'name' },
            { title: 'Axes', dataIndex: 'axes', render: (a: string[]) => a.join(', ') },
            { title: 'Groups', dataIndex: 'n' },
          ]}
        />
      </>
    )
  }

  let panels = null
  if (tables.length > 0) {
    panels = openError ? (
      <Alert
        type="error"
        showIcon
        title="Could not open dataset"
        description={openError}
        action={<Button size="small" onClick={() => { storesRef.current = null; setOpenError(null) }}>Retry</Button>}
      />
    ) : (
      <>
        <h3>Group sizes</h3>
        <Select style={{ width: 240 }} value={sizeTable} onChange={(v) => { setSizeTable(v); setSizeRows(null); setSizeError(null) }} options={tableOptions} aria-label="Group sizes table" />{' '}
        <Button onClick={loadSizes} loading={sizeBusy}>Load group sizes</Button>
        {sizeError && <Alert type="error" title={sizeError} />}
        {sizeRows && (
          <Table
            size="small"
            dataSource={sizeRows}
            onRow={(r) => smallStyle(r.nCells)}
            columns={[
              { title: 'Stratum', dataIndex: 'label', sorter: (a, b) => a.label.localeCompare(b.label) },
              { title: 'Cells', dataIndex: 'nCells', sorter: (a, b) => a.nCells - b.nCells, defaultSortOrder: 'descend' },
            ]}
          />
        )}
        <h3>Gene lookup</h3>
        {!hasAtomic && <p>Gene lookup needs the atomic table</p>}
        <Input
          style={{ width: 200 }}
          placeholder="Gene"
          value={gene}
          disabled={!hasAtomic}
          onChange={(e) => setGene(e.target.value)}
          onPressEnter={lookupGene}
        />{' '}
        <Select style={{ width: 240 }} value={geneTable} onChange={setGeneTable} options={tableOptions} disabled={!hasAtomic} aria-label="Gene lookup table" />{' '}
        <Button onClick={lookupGene} loading={geneBusy} disabled={!hasAtomic}>Look up gene</Button>
        {geneError && <Alert type="warning" title={geneError} />}
        {geneRows && (
          <Table
            size="small"
            rowKey={(r) => r.key.join('\u0000')}
            dataSource={geneRows}
            onRow={(r) => smallStyle(r.nCells)}
            columns={[
              { title: 'Stratum', render: (_, r) => r.key.join(' · ') },
              { title: 'Cells', dataIndex: 'nCells', sorter: (a, b) => a.nCells - b.nCells },
              { title: 'Mean', dataIndex: 'mean', render: (v: number) => v.toFixed(3), sorter: (a, b) => a.mean - b.mean },
              { title: 'Fraction expressing', dataIndex: 'fracExpressing', render: (v: number) => v.toFixed(3), sorter: (a, b) => a.fracExpressing - b.fracExpressing },
            ]}
          />
        )}
      </>
    )
  }

  return (
    <div>
      {summary}
      {panels}
    </div>
  )
}
