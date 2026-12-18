import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Alert, Button, Grid, Input, Segmented, Spin, Splitter, Table, Tag, Tree, Typography, theme } from 'antd'
import { CaretDownOutlined, CaretRightOutlined, FolderOutlined, FileOutlined, InfoCircleOutlined, CopyOutlined } from '@ant-design/icons'
import { ZarrStore } from '@cbioportal-cell-explorer/zarrstore'
import ChunkShapeViz from '../../../components/ChunkShapeViz'
import { fetchShardIndex, type ShardIndex } from '../../../utils/shardIndex'
import { datasetAccess, type DatasetAccess } from '../openDatasetStores'
import type { AdminStore } from '../storesApi'
import type { AdminDataset, AdminDatasource } from '../types'
import { parseConsolidated, type NodeMeta } from '../storeNodes'
import { outlineStore, type OutlineEntry } from '../storeOutline'
import StoreValues from './StoreValues'
import type { ColumnsType } from 'antd/es/table'

const { Text } = Typography

/** Dimensions as "927,205 × 31,815". */
const dims = (a: number[]) => a.map((n) => n.toLocaleString()).join(' × ')

interface TreeNode {
  title: React.ReactNode
  key: string
  icon?: React.ReactNode
  children?: TreeNode[]
  isLeaf?: boolean
  /** Raw metadata for this node (e.g. .zarray or .zattrs contents) */
  metadata?: Record<string, unknown>
}

/** Build an antd Tree hierarchy from a parsed node map. */
function buildTree(nodeMap: Map<string, NodeMeta>): TreeNode[] {
  const rootChildren: TreeNode[] = []
  const treeNodeLookup = new Map<string, TreeNode>()

  const sortedPaths = [...nodeMap.keys()].sort()

  for (const path of sortedPaths) {
    const meta = nodeMap.get(path)!
    const isArray = meta.type === 'array'
    const parts = path.split('/')
    const name = parts[parts.length - 1]

    const treeNode: TreeNode = {
      title: name,
      key: path,
      icon: isArray ? <FileOutlined /> : <FolderOutlined />,
      children: [],
      isLeaf: isArray,
      metadata: meta.metadata,
    }

    treeNodeLookup.set(path, treeNode)

    // Find parent
    const parentPath = parts.slice(0, -1).join('/')
    if (parentPath && treeNodeLookup.has(parentPath)) {
      treeNodeLookup.get(parentPath)!.children!.push(treeNode)
    } else {
      rootChildren.push(treeNode)
    }
  }

  // Clean up empty children arrays (for leaf display)
  for (const node of treeNodeLookup.values()) {
    if (node.children && node.children.length === 0) {
      delete node.children
    }
  }

  return rootChildren
}

/** Flatten tree to build a key→metadata lookup for the detail panel. */
function buildMetadataMap(nodes: TreeNode[]): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>()
  function walk(list: TreeNode[]) {
    for (const node of list) {
      if (node.metadata) {
        map.set(node.key, node.metadata)
      }
      if (node.children) {
        walk(node.children)
      }
    }
  }
  walk(nodes)
  return map
}

interface Props {
  dataset: AdminDataset
  /** The datasource of `store`. */
  datasource: AdminDatasource
  store: AdminStore
}

/**
 * The dataset's zarr store: groups and arrays, each array's chunk and shard
 * layout, and each shard's byte index. Started as a copy of the standalone
 * Zarr Inspector (/zarr_view), opened with the admin's access to the dataset
 * so private datasets work too.
 */
export default function StorageTab({ dataset, datasource, store: dsStore }: Props) {
  const [access, setAccess] = useState<DatasetAccess | null>(null)
  const url = access?.url ?? null
  const init = access?.overrides

  const [store, setStore] = useState<ZarrStore | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [metadataKey, setMetadataKey] = useState<string | null>(null)
  const [view, setView] = useState<'outline' | 'tree'>('outline')
  const [query, setQuery] = useState('')
  /** Outline sections the user has unfolded; all start folded, so the whole store fits at a glance. */
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const toggleSection = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const { token } = theme.useToken()
  const narrow = !Grid.useBreakpoint().lg
  const jsonStyle: React.CSSProperties = {
    background: token.colorFillQuaternary,
    border: `1px solid ${token.colorBorderSecondary}`,
    borderRadius: token.borderRadius,
    padding: 12,
    fontSize: 12,
    overflow: 'auto',
    maxHeight: 400,
  }

  // The two columns fill the space below the tabs; each scrolls on its own.
  const frameRef = useRef<HTMLDivElement>(null)
  const [frameHeight, setFrameHeight] = useState(600)
  // The shard grid is drawn to fit the details column.
  const detailsRef = useRef<HTMLDivElement>(null)
  const [detailsWidth, setDetailsWidth] = useState(800)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setStore(null)
    setSelectedKey(null)

    datasetAccess(dataset.slug, dataset, datasource, dsStore)
      .then(async (a) => {
        const s = await ZarrStore.open(a.url, a.overrides)
        if (!cancelled) {
          setAccess(a)
          setStore(s)
          setLoading(false)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err))
          setLoading(false)
        }
      })

    return () => { cancelled = true }
    // The page keys this tab by the store's location; reopen only when the slug changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataset.slug])

  const { treeData, nodeMetaMap } = useMemo(() => {
    if (!store?.consolidatedMetadata) return { treeData: [] as TreeNode[], nodeMetaMap: new Map<string, NodeMeta>() }
    const nodeMap = parseConsolidated(store.consolidatedMetadata, store.zarrVersion)
    return { treeData: buildTree(nodeMap), nodeMetaMap: nodeMap }
  }, [store])

  const metadataMap = useMemo(() => buildMetadataMap(treeData), [treeData])
  const outline = useMemo(() => outlineStore(nodeMetaMap), [nodeMetaMap])

  const selectedMetadata = selectedKey ? metadataMap.get(selectedKey) ?? null : null
  const selectedNodeMeta = selectedKey ? nodeMetaMap.get(selectedKey) ?? null : null
  // Shard indexes read so far, shared with Values' page costs; key `${path}|${coords}`
  const shardIndexes = useMemo(() => new Map<string, ShardIndex>(), [store])

  // Shard selection and index fetching
  const [selectedShard, setSelectedShard] = useState<number | null>(null)
  const [shardIndex, setShardIndex] = useState<ShardIndex | null>(null)
  const [shardIndexLoading, setShardIndexLoading] = useState(false)

  // Shard scan results keyed by array path — persists across node switches
  interface ShardScanEntry {
    indexes: Map<number, ShardIndex>
    failed: number
    loading: boolean
    abort: AbortController | null
  }
  const [shardScans, setShardScans] = useState<Map<string, ShardScanEntry>>(new Map())

  // Derive current node's scan state
  const currentScan = selectedKey ? shardScans.get(selectedKey) : undefined
  const allShardIndexes = currentScan?.indexes ?? new Map<number, ShardIndex>()
  const heatmapFailed = currentScan?.failed ?? 0
  const heatmapLoading = currentScan?.loading ?? false

  // Helper to update a single scan entry
  const updateScan = (key: string, update: Partial<ShardScanEntry>) => {
    setShardScans((prev) => {
      const existing = prev.get(key) ?? { indexes: new Map(), failed: 0, loading: false, abort: null }
      const next = new Map(prev)
      next.set(key, { ...existing, ...update })
      return next
    })
  }

  // Reset shard selection when array changes (scan data is preserved in map)
  useEffect(() => {
    if (selectedNodeMeta?.innerChunks) {
      setSelectedShard(0)
    } else {
      setSelectedShard(null)
    }
    setShardIndex(null)
  }, [selectedKey, selectedNodeMeta])

  // Fetch shard index for the selected shard only
  useEffect(() => {
    setShardIndex(null)
    if (!url || !selectedNodeMeta?.innerChunks || !selectedNodeMeta.chunks || !selectedKey || selectedShard == null) return

    // If we already have it from a previous scan, reuse it
    const cached = allShardIndexes.get(selectedShard)
    if (cached) {
      setShardIndex(cached)
      return
    }

    const chunks = selectedNodeMeta.chunks
    const innerChunks = selectedNodeMeta.innerChunks
    const ndim = chunks.length
    const shardsAlongCols = ndim > 1 ? Math.ceil(selectedNodeMeta.shape![1] / chunks[1]) : 1
    const row = Math.floor(selectedShard / shardsAlongCols)
    const col = selectedShard % shardsAlongCols
    const coords = ndim > 1 ? [row, col] : [row]

    let cancelled = false
    setShardIndexLoading(true)

    fetchShardIndex(url, selectedKey, chunks, innerChunks, coords, init)
      .then((idx) => {
        shardIndexes.set(`${selectedKey}|${coords.join(',')}`, idx)
        if (!cancelled) {
          setShardIndex(idx)
          setShardIndexLoading(false)
          // Add to scan map so it colors progressively
          updateScan(selectedKey!, {
            indexes: new Map(allShardIndexes).set(selectedShard!, idx),
          })
        }
      })
      .catch(() => {
        if (!cancelled) setShardIndexLoading(false)
      })

    return () => { cancelled = true }
  }, [url, init, selectedKey, selectedNodeMeta, selectedShard, allShardIndexes])

  // Scan all shard indexes (triggered by button)
  const scanAllShards = () => {
    if (!url || !selectedNodeMeta?.innerChunks || !selectedNodeMeta.chunks || !selectedNodeMeta.shape || !selectedKey) return

    const scanKey = selectedKey
    const chunks = selectedNodeMeta.chunks
    const innerChunks = selectedNodeMeta.innerChunks
    const shape = selectedNodeMeta.shape
    const ndim = shape.length > 1 ? 2 : 1
    const shardsAlongRows = Math.ceil(shape[0] / chunks[0])
    const shardsAlongCols = ndim > 1 ? Math.ceil(shape[1] / chunks[1]) : 1
    const totalShards = shardsAlongRows * shardsAlongCols

    const controller = new AbortController()
    updateScan(scanKey, { loading: true, abort: controller, failed: 0 })

    const CONCURRENCY = 4
    const BATCH_SIZE = totalShards <= 50 ? totalShards : Math.min(200, Math.max(50, Math.ceil(totalShards / 20)))
    const results = new Map<number, ShardIndex>()
    let failedCount = 0

    async function run() {
      for (let batchStart = 0; batchStart < totalShards; batchStart += BATCH_SIZE) {
        if (controller.signal.aborted) return

        const batchEnd = Math.min(batchStart + BATCH_SIZE, totalShards)
        let nextIdx = batchStart

        async function worker() {
          while (nextIdx < batchEnd) {
            if (controller.signal.aborted) return
            const idx = nextIdx++
            const row = Math.floor(idx / shardsAlongCols)
            const col = idx % shardsAlongCols
            const coords = ndim > 1 ? [row, col] : [row]
            try {
              const si = await fetchShardIndex(url!, scanKey, chunks, innerChunks, coords, init)
              shardIndexes.set(`${scanKey}|${coords.join(',')}`, si)
              if (!controller.signal.aborted) {
                results.set(idx, si)
              }
            } catch {
              failedCount++
            }
          }
        }

        const batchWorkers = Math.min(CONCURRENCY, batchEnd - batchStart)
        await Promise.all(Array.from({ length: batchWorkers }, () => worker()))

        if (!controller.signal.aborted) {
          updateScan(scanKey, { indexes: new Map(results), failed: failedCount })
          await new Promise((r) => requestAnimationFrame(r))
        }
      }

      if (!controller.signal.aborted) {
        updateScan(scanKey, { indexes: new Map(results), failed: failedCount, loading: false })
      }
    }

    run()
  }

  // Compute per-shard total compressed bytes for the tiling heatmap
  const shardBytesMap = useMemo(() => {
    if (allShardIndexes.size === 0) return undefined
    const map = new Map<number, number>()
    for (const [idx, si] of allShardIndexes) {
      const total = si.entries.reduce((sum, e) => sum + (e.nbytes > 0n ? Number(e.nbytes) : 0), 0)
      map.set(idx, total)
    }
    return map
  }, [allShardIndexes])


  const hasTree = store?.consolidatedMetadata != null
  useLayoutEffect(() => {
    const fit = () => {
      const top = frameRef.current?.getBoundingClientRect().top
      if (top != null) setFrameHeight(Math.max(420, window.innerHeight - top - 24))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [hasTree, narrow])

  useEffect(() => {
    const el = detailsRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setDetailsWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [hasTree, narrow])

  const header = store && (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12, rowGap: 2, marginBottom: 12 }}>
      <Text type="secondary">
        {[
          `Zarr v${store.zarrVersion}`,
          store.consolidatedMetadata ? 'consolidated' : null,
          typeof store.attrs?.['encoding-type'] === 'string'
            ? `${String(store.attrs['encoding-type'])}${store.attrs['encoding-version'] ? ` ${String(store.attrs['encoding-version'])}` : ''}`
            : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {!store.consolidatedMetadata && <Text type="warning">no consolidated metadata</Text>}
      {url && (
        <Text type="secondary" copyable={{ text: url }} ellipsis={{ tooltip: url }} style={{ fontSize: 12, maxWidth: '100%' }}>
          {url}
        </Text>
      )}
    </div>
  )

  const tree = (
    <div>
      <Tree
        showIcon
        defaultExpandAll={false}
        treeData={treeData}
        selectedKeys={selectedKey ? [selectedKey] : []}
        style={{ whiteSpace: 'nowrap' }}
        onSelect={(keys) => {
          setSelectedKey(keys.length > 0 ? String(keys[0]) : null)
        }}
        titleRender={(node) => {
          const key = node.key as string
          const meta = nodeMetaMap.get(key)
          const isArray = meta?.type === 'array'
          return (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span>{String(node.title)}</span>
              {isArray && meta?.dtype && <Tag color="blue" style={{ fontSize: 11, margin: 0 }}>{meta.dtype}</Tag>}
              {isArray && meta?.shape && <Tag style={{ fontSize: 11, margin: 0 }}>{dims(meta.shape)}</Tag>}
              <InfoCircleOutlined
                aria-label={`Metadata for ${key}`}
                style={{
                  fontSize: 12,
                  color: metadataKey === key ? token.colorPrimary : token.colorTextQuaternary,
                  marginLeft: 4,
                  cursor: 'pointer',
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  setMetadataKey(metadataKey === key ? null : key)
                }}
              />
            </span>
          )
        }}
      />
    </div>
  )

  // The outline row for the selected array: itself, or the element it is part of.
  const selectedEntry = useMemo(() => {
    if (!selectedKey) return null
    for (const sec of outline) {
      for (const e of sec.entries) {
        if (e.path === selectedKey || e.detailPath === selectedKey || e.parts?.includes(selectedKey)) return e
      }
    }
    return null
  }, [outline, selectedKey])

  // The part the Outline opens a column at (a categorical's codes, a nullable's values) decodes the
  // whole column; its other parts (categories, mask) decode as stored
  const valuesPath = selectedKey && selectedEntry?.parts && selectedEntry.detailPath === selectedKey ? selectedEntry.path : selectedKey
  const valuesMeta = valuesPath ? nodeMetaMap.get(valuesPath) ?? null : null
  const valuesAttrs = useMemo(() => {
    const md = valuesMeta?.metadata ?? {}
    return (md.attributes ?? md['.zattrs'] ?? {}) as Record<string, unknown>
  }, [valuesMeta])
  const valuesChildren = useMemo(() => {
    if (!valuesPath) return []
    const prefix = `${valuesPath}/`
    return [...nodeMetaMap.keys()].filter((k) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/')).map((k) => k.slice(prefix.length))
  }, [valuesPath, nodeMetaMap])

  // Whatever opens in the details (from the raw tree, a parts link…) unfolds its section.
  const selectedSection = selectedEntry?.path.split('/')[0] ?? null
  useEffect(() => {
    if (selectedSection) setExpanded((prev) => (prev.has(selectedSection) ? prev : new Set([...prev, selectedSection])))
  }, [selectedSection])

  const q = query.trim().toLowerCase()
  const sections = outline
    .map((sec) => ({ ...sec, shown: q ? sec.entries.filter((e) => e.path.toLowerCase().includes(q)) : sec.entries }))
    .filter((sec) => sec.shown.length > 0)
  // While searching, every section with a match is open.
  const open = (key: string) => !!q || expanded.has(key)

  /** A dataframe's rows are the same for every column: shown once, with any column that disagrees flagged. */
  const columnsFor = (rows?: number) =>
    rows == null
      ? outlineColumns
      : outlineColumns
          .filter((c) => c.key !== 'shape')
          .map((c) =>
            c.key !== 'name'
              ? c
              : {
                  ...c,
                  render: (v: unknown, e: OutlineEntry, i: number) => (
                    <>
                      {c.render!(v, e, i)}
                      {e.shape?.[0] != null && e.shape[0] !== rows && (
                        <Tag color="warning" style={{ marginLeft: 6, fontSize: 11 }}>
                          {e.shape[0].toLocaleString()} rows
                        </Tag>
                      )}
                    </>
                  ),
                },
          )

  const outlineColumns: ColumnsType<OutlineEntry> = [
    {
      title: 'Name',
      key: 'name',
      render: (_: unknown, e: OutlineEntry) => (
        <span style={{ display: 'inline-flex', alignItems: 'center', maxWidth: 220 }}>
          <Text ellipsis={{ tooltip: e.name }} style={{ minWidth: 0 }}>{e.name}</Text>
          {e.isIndex && <Tag style={{ marginLeft: 6, fontSize: 11 }}>index</Tag>}
        </span>
      ),
      sorter: (a: OutlineEntry, b: OutlineEntry) => a.name.localeCompare(b.name),
    },
    {
      title: 'Kind',
      dataIndex: 'kind',
      // "categorical · 12 categories" → "categorical · 12"; the details keep the full wording.
      render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{v.replace(/ categor(y|ies)$/, '')}</span>,
      sorter: (a: OutlineEntry, b: OutlineEntry) => a.kind.localeCompare(b.kind),
    },
    {
      title: 'Type',
      dataIndex: 'dtype',
      render: (v?: string) => v ?? '—',
      sorter: (a: OutlineEntry, b: OutlineEntry) => (a.dtype ?? '').localeCompare(b.dtype ?? ''),
    },
    {
      title: 'Shape',
      key: 'shape',
      render: (_: unknown, e: OutlineEntry) => (e.shape?.length ? dims(e.shape) : '—'),
    },
    {
      title: 'Chunk',
      key: 'chunk',
      render: (_: unknown, e: OutlineEntry) => {
        const c = e.innerChunks ?? e.chunks
        return c?.length ? dims(c) : '—'
      },
      sorter: (a: OutlineEntry, b: OutlineEntry) =>
        dims(a.innerChunks ?? a.chunks ?? []).localeCompare(dims(b.innerChunks ?? b.chunks ?? [])),
    },
    {
      title: 'Shard',
      key: 'shard',
      render: (_: unknown, e: OutlineEntry) => (e.innerChunks && e.chunks ? dims(e.chunks) : '—'),
    },
  ]

  const outlineView = (
    <div>
      {sections.length === 0 && <Text type="secondary">No arrays match “{query}”.</Text>}
      {sections.map((sec) => (
        <div key={sec.key} style={{ marginBottom: 16 }}>
          <div
            role="button"
            tabIndex={0}
            aria-expanded={open(sec.key)}
            aria-label={`${sec.key} section`}
            onClick={() => !q && toggleSection(sec.key)}
            onKeyDown={(e) => {
              if (!q && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault()
                toggleSection(sec.key)
              }
            }}
            style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4, cursor: q ? 'default' : 'pointer', userSelect: 'none' }}
          >
            {open(sec.key) ? (
              <CaretDownOutlined style={{ fontSize: 11, color: token.colorTextTertiary }} />
            ) : (
              <CaretRightOutlined style={{ fontSize: 11, color: token.colorTextTertiary }} />
            )}
            <Text strong>{sec.key}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {q ? `${sec.shown.length.toLocaleString()} of ${sec.summary}` : sec.summary}
              {sec.rows != null && ` · ${sec.rows.toLocaleString()} rows`}
            </Text>
          </div>
          {open(sec.key) && (
            <Table<OutlineEntry>
              size="small"
              rowKey="path"
              columns={columnsFor(sec.rows)}
              dataSource={sec.shown}
              pagination={false}
              scroll={{ x: 'max-content' }}
              aria-label={`${sec.key} arrays`}
              onRow={(e) => ({
                onClick: () => setSelectedKey(e.detailPath),
                style: {
                  cursor: 'pointer',
                  background: selectedEntry?.path === e.path ? token.controlItemBgActive : undefined,
                },
              })}
            />
          )}
        </div>
      ))}
    </div>
  )

  const left = (
    <div style={{ padding: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <Input.Search
          size="small"
          allowClear
          placeholder="Search arrays…"
          aria-label="Search arrays"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ flex: '1 1 160px', maxWidth: 280 }}
          disabled={view === 'tree'}
        />
        <Segmented
          size="small"
          value={view}
          onChange={(v) => setView(v as 'outline' | 'tree')}
          options={[
            { value: 'outline', label: 'Outline' },
            { value: 'tree', label: 'Raw tree' },
          ]}
        />
      </div>
      {view === 'outline' ? outlineView : tree}
    </div>
  )

  const m = selectedNodeMeta
  const layoutFacts = m?.type === 'array'
    ? [
        m.dtype,
        m.shape?.length ? dims(m.shape) : 'scalar',
        m.chunks?.length ? `${m.innerChunks ? 'shard' : 'chunk'} ${dims(m.chunks)}` : null,
        m.innerChunks ? `inner chunk ${dims(m.innerChunks)}` : null,
      ].filter(Boolean)
    : []

  const details = (
    <div ref={detailsRef} style={{ padding: 12, minWidth: 0 }}>
      {selectedMetadata ? (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <Text strong>{selectedKey}</Text>
            <Button
              type="link"
              size="small"
              style={{ padding: 0, height: 'auto' }}
              onClick={() => setMetadataKey(metadataKey === selectedKey ? null : selectedKey)}
            >
              {metadataKey === selectedKey ? 'Hide metadata' : 'Show metadata'}
            </Button>
          </div>
          {selectedEntry?.parts && (
            <Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
              Part of <Text code style={{ fontSize: 12 }}>{selectedEntry.path}</Text> ({selectedEntry.kind}), stored as{' '}
              {selectedEntry.parts.map((part, i) => (
                <span key={part}>
                  {i > 0 && ' · '}
                  {part === selectedKey ? (
                    <Text strong style={{ fontSize: 12 }}>{part.split('/').pop()}</Text>
                  ) : (
                    <Button type="link" size="small" style={{ padding: 0, height: 'auto', fontSize: 12 }} onClick={() => setSelectedKey(part)}>
                      {part.split('/').pop()}
                    </Button>
                  )}
                </span>
              ))}
            </Text>
          )}
          {layoutFacts.length > 0 && (
            <Text type="secondary" style={{ display: 'block', fontSize: 12, marginBottom: 12 }}>
              {layoutFacts.join(' · ')}
            </Text>
          )}
          {m && (!m.shape?.length || !m.chunks?.length) && (
            <Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
              {m.type === 'group'
                ? 'This is a group. Select one of its arrays to see its chunk layout.'
                : 'This array is a scalar, so it has no chunk layout.'}
            </Text>
          )}
          {m && m.shape && m.shape.length > 0 && m.chunks && m.chunks.length > 0 && (
            <>
              <ChunkShapeViz
                shape={m.shape}
                chunks={m.chunks}
                innerChunks={m.innerChunks}
                dtype={m.dtype}
                shardIndex={shardIndex}
                selectedShard={selectedShard}
                onShardSelect={(idx) => {
                  setSelectedShard(idx)
                }}
                shardBytesMap={shardBytesMap}
                onScanAll={scanAllShards}
                heatmapLoading={heatmapLoading}
                heatmapFetched={allShardIndexes.size}
                heatmapFailed={heatmapFailed}
                onCancelScan={() => {
                  if (selectedKey) {
                    currentScan?.abort?.abort()
                    updateScan(selectedKey, { loading: false, abort: null })
                  }
                }}
                // Leave room for the grid's margins inside the panel.
                maxWidth={Math.max(240, Math.min(800, detailsWidth - 40))}
                mergeEmptyRuns
              />
              {shardIndexLoading && !heatmapLoading && (
                <Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 4 }}>
                  <Spin size="small" /> Loading shard index…
                </Text>
              )}
            </>
          )}
          {store && url && valuesPath && valuesMeta && (
            <StoreValues
              key={valuesPath}
              store={store}
              url={url}
              init={init}
              path={valuesPath}
              meta={valuesMeta}
              attrs={valuesAttrs}
              childNames={valuesChildren}
              nodeMetaMap={nodeMetaMap}
              shardIndexes={shardIndexes}
            />
          )}
        </>
      ) : (
        <Text type="secondary">Select a row to see its chunk and shard layout.</Text>
      )}

      {/* Metadata JSON — toggled separately via the info icon */}
      {metadataKey && metadataMap.get(metadataKey) && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16, marginBottom: 8 }}>
            <Text strong>Metadata — {metadataKey}</Text>
            <CopyOutlined
              aria-label="Copy metadata"
              style={{ fontSize: 14, color: token.colorTextTertiary, cursor: 'pointer' }}
              onClick={() => navigator.clipboard.writeText(JSON.stringify(metadataMap.get(metadataKey!), null, 2))}
            />
          </div>
          <pre style={jsonStyle}>{JSON.stringify(metadataMap.get(metadataKey), null, 2)}</pre>
        </>
      )}
    </div>
  )

  return (
    <div data-testid="storage-tab">
      {header}

      {loading && (
        <div style={{ textAlign: 'center', padding: '48px 0' }}>
          <Spin />
          <Text type="secondary" style={{ display: 'block', marginTop: 12 }}>Opening the zarr store…</Text>
        </div>
      )}

      {error && <Alert type="error" title="Failed to open the zarr store" description={error} showIcon />}

      {store && !store.consolidatedMetadata && (
        <>
          <Alert
            type="info"
            title="No consolidated metadata found. The structure view needs consolidated metadata (.zmetadata or zarr.json)."
            showIcon
            style={{ marginBottom: 16 }}
          />
          {Object.keys(store.attrs).length > 0 && (
            <div>
              <Text strong style={{ display: 'block', marginBottom: 8 }}>Root attributes</Text>
              <pre style={jsonStyle}>{JSON.stringify(store.attrs, null, 2)}</pre>
            </div>
          )}
        </>
      )}

      {treeData.length > 0 &&
        (narrow ? (
          <div ref={frameRef} style={{ border: `1px solid ${token.colorBorderSecondary}`, borderRadius: token.borderRadiusLG }}>
            <div style={{ maxHeight: 360, overflow: 'auto', borderBottom: `1px solid ${token.colorBorderSecondary}` }}>{left}</div>
            <div style={{ overflowX: 'auto' }}>{details}</div>
          </div>
        ) : (
          <div ref={frameRef}>
            <Splitter
              style={{ height: frameHeight, border: `1px solid ${token.colorBorderSecondary}`, borderRadius: token.borderRadiusLG }}
            >
              <Splitter.Panel defaultSize="55%" min={260} max="75%">
                {left}
              </Splitter.Panel>
              <Splitter.Panel>{details}</Splitter.Panel>
            </Splitter>
          </div>
        ))}
    </div>
  )
}
