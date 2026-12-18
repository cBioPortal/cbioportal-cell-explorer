import { useEffect, useRef, useState } from 'react'
import { Alert, Button, InputNumber, Space, Spin, Table, Typography } from 'antd'
import { LeftOutlined, RightOutlined } from '@ant-design/icons'
import { readRows, readScalar, type CellValue, type RowsOpener, type RowsPage } from '@cbioportal-cell-explorer/zarrstore'
import { fetchShardIndex, formatBytes, type ShardIndex } from '../../../utils/shardIndex'
import { PAGE_LIMIT_BYTES, pageCost, partsFor, type GetShardIndex } from '../pageCost'
import { valueKind } from '../storeValueKind'
import { formatCell } from '../valueFormat'
import type { NodeMeta } from '../storeNodes'

const { Text, Title } = Typography

const PAGE_ROWS = 100
const MAX_COLUMNS = 50

interface Props {
  /** The store Storage opened (with the admin's access); reads show up in Performance. */
  store: RowsOpener
  /** Store URL and credentials, for reading shard indexes. */
  url: string
  init?: RequestInit
  path: string
  meta: NodeMeta
  attrs: Record<string, unknown>
  childNames: string[]
  nodeMetaMap: Map<string, NodeMeta>
  /** Shard indexes already read, shared with Storage; key `${path}|${coords.join(',')}`. */
  shardIndexes: Map<string, ShardIndex>
}

type CostKind = 'array' | 'categorical' | 'nullable'

function costKind(attrs: Record<string, unknown>, childNames: string[]): CostKind {
  const encoding = attrs['encoding-type']
  if (encoding === 'categorical' || (encoding == null && childNames.includes('codes') && childNames.includes('categories'))) return 'categorical'
  if (typeof encoding === 'string' && encoding.startsWith('nullable-')) return 'nullable'
  return 'array'
}

function Cell({ value }: { value: CellValue }) {
  const f = formatCell(value)
  return (
    <span title={f.title}>
      {f.muted ? <Text type="secondary">{f.text}</Text> : f.text}
    </span>
  )
}

/** The header line: what the values are and how many there are. */
function headline(result: RowsPage, meta: NodeMeta): string {
  const n = result.totalRows.toLocaleString('en-US')
  if (result.kind === 'categorical') return `categorical · ${n} values · ${(result.categories?.length ?? 0).toLocaleString('en-US')} categories`
  const what = result.kind === 'array' ? (meta.dtype ?? 'array') : result.kind
  return result.totalColumns > 1 && meta.shape?.length === 2
    ? `${what} · ${n} values × ${result.totalColumns.toLocaleString('en-US')} columns`
    : `${what} · ${n} values`
}

/**
 * The Values section of Storage's details panel: the selected key's decoded values, a page of
 * rows at a time, read the way the viewer decodes them. A page that would read more than 20 MB
 * asks first. Expression matrices and sparse matrices are not shown.
 */
export default function StoreValues({ store, url, init, path, meta, attrs, childNames, nodeMetaMap, shardIndexes }: Props) {
  const kind = valueKind(path, meta, attrs, childNames)
  // The page shown, per key: a new key starts at row 0
  const [view, setView] = useState<{ path: string; start: number }>({ path, start: 0 })
  const start = view.path === path ? view.start : 0
  const [approved, setApproved] = useState<string | null>(null)
  const [result, setResult] = useState<{ key: string; page: RowsPage } | null>(null)
  const [scalar, setScalar] = useState<{ path: string; value: CellValue } | null>(null)
  const [error, setError] = useState<{ key: string; message: string } | null>(null)
  const [ask, setAsk] = useState<{ key: string; bytes: number; exact: boolean } | null>(null)
  const [jump, setJump] = useState<number | null>(null)
  const categories = useRef<{ path: string; values: string[] } | null>(null)
  const pageKey = `${path}|${start}`

  useEffect(() => {
    if (kind !== 'rows' && kind !== 'scalar') return
    const controller = new AbortController()
    let live = true
    const fail = (e: unknown) => {
      if (live && !controller.signal.aborted) setError({ key: pageKey, message: e instanceof Error ? e.message : String(e) })
    }
    if (kind === 'scalar') {
      readScalar(store, path, controller.signal).then((value) => live && setScalar({ path, value }), fail)
      return () => {
        live = false
        controller.abort()
      }
    }
    const cats = categories.current?.path === path ? categories.current.values : undefined
    const getShardIndex: GetShardIndex = async (p, m, coords) => {
      const key = `${p}|${coords.join(',')}`
      const hit = shardIndexes.get(key)
      if (hit) return hit
      const index = await fetchShardIndex(url, p, m.chunks!, m.innerChunks!, coords, init)
      shardIndexes.set(key, index)
      return index
    }
    ;(async () => {
      const ck = costKind(attrs, childNames)
      const parts = partsFor(path, meta, ck, start, start + PAGE_ROWS, nodeMetaMap, { categoriesLoaded: !!cats, maxColumns: MAX_COLUMNS })
      const cost = await pageCost(parts, getShardIndex)
      if (!live) return
      if (cost.bytes > PAGE_LIMIT_BYTES && approved !== pageKey) {
        setAsk({ key: pageKey, ...cost })
        return
      }
      const page = await readRows(store, path, start, start + PAGE_ROWS, { signal: controller.signal, categories: cats, maxColumns: MAX_COLUMNS })
      if (!live) return
      if (page.categories) categories.current = { path, values: page.categories }
      setResult({ key: pageKey, page })
    })().catch(fail)
    return () => {
      live = false
      controller.abort()
    }
    // Reads depend on the key and page; the rest describe the same key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, path, start, approved, store])

  if (kind === 'group') return null

  const heading = <Title level={5} style={{ marginTop: 16, marginBottom: 8 }}>Values</Title>
  if (kind === 'expression' || kind === 'sparse') {
    return (
      <div>
        {heading}
        <Text type="secondary">
          {kind === 'expression' ? "Values aren't shown for the expression matrix." : "Values aren't shown for sparse matrices."}
        </Text>
      </div>
    )
  }

  const err = error?.key === pageKey ? error : null
  if (kind === 'scalar') {
    return (
      <div>
        {heading}
        {err ? <Alert type="error" showIcon title={err.message} /> : scalar?.path === path ? <Cell value={scalar.value} /> : <Spin size="small" />}
      </div>
    )
  }

  const shown = result?.key === pageKey ? result.page : null
  const asking = ask?.key === pageKey && approved !== pageKey ? ask : null
  const go = (row: number) => {
    const total = shown?.totalRows ?? 0
    const last = Math.max(0, Math.floor((total - 1) / PAGE_ROWS) * PAGE_ROWS)
    setView({ path, start: Math.min(Math.max(0, Math.floor(row / PAGE_ROWS) * PAGE_ROWS), last) })
  }

  let body
  if (err) body = <Alert type="error" showIcon title={err.message} />
  else if (asking)
    body = (
      <Space>
        <Text>{`This page reads ${formatBytes(asking.bytes)}${asking.exact ? '' : ' (estimate)'}. Load?`}</Text>
        <Button size="small" onClick={() => setApproved(pageKey)}>Load</Button>
      </Space>
    )
  else if (!shown) body = <Spin size="small" />
  else if (shown.totalRows === 0) body = <Text type="secondary">No values</Text>
  else {
    const width = shown.rows[0]?.length ?? 1
    const valueColumns =
      meta.shape?.length === 2
        ? Array.from({ length: width }, (_, j) => ({
            key: String(j),
            title: String(j),
            render: (_: unknown, r: { values: CellValue[] }) => <Cell value={r.values[j]} />,
          }))
        : [{ key: 'value', title: 'Value', render: (_: unknown, r: { values: CellValue[] }) => <Cell value={r.values[0]} /> }]
    const first = shown.start + 1
    const lastRow = shown.start + shown.rows.length
    body = (
      <>
        <Text type="secondary" style={{ display: 'block', fontSize: 12, marginBottom: 8 }}>{headline(shown, meta)}</Text>
        {shown.totalColumns > width && (
          <Text type="secondary" style={{ display: 'block', fontSize: 12, marginBottom: 8 }}>
            {`Showing the first ${width} of ${shown.totalColumns.toLocaleString('en-US')} columns.`}
          </Text>
        )}
        <Table
          size="small"
          pagination={false}
          scroll={{ x: 'max-content' }}
          rowKey="row"
          dataSource={shown.rows.map((values, i) => ({ row: shown.start + i, values }))}
          columns={[{ key: 'row', title: 'Row', dataIndex: 'row', render: (r: number) => <Text type="secondary">{r}</Text> }, ...valueColumns]}
        />
        <Space style={{ marginTop: 8 }} wrap>
          <Button size="small" icon={<LeftOutlined />} aria-label="Previous page" disabled={shown.start === 0} onClick={() => go(shown.start - PAGE_ROWS)} />
          <Text>{`rows ${first.toLocaleString('en-US')}–${lastRow.toLocaleString('en-US')} of ${shown.totalRows.toLocaleString('en-US')}`}</Text>
          <Button size="small" icon={<RightOutlined />} aria-label="Next page" disabled={lastRow >= shown.totalRows} onClick={() => go(shown.start + PAGE_ROWS)} />
          <InputNumber
            size="small"
            min={0}
            placeholder="Jump to row"
            aria-label="Jump to row"
            value={jump}
            onChange={(v) => setJump(v == null ? null : Number(v))}
            onPressEnter={() => jump != null && go(jump)}
            style={{ width: 130 }}
          />
        </Space>
      </>
    )
  }

  return (
    <div>
      {heading}
      {body}
    </div>
  )
}
