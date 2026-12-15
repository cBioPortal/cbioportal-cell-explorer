import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert, Button, Checkbox, Drawer, Input, Popover, Select, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { parseServerTime } from './adminFormat'
import { openLogStream, recentLogs, type LogFilters, type LogRecord } from './logsApi'
import { listUsers } from './usersApi'

const { Text } = Typography

const MAX_ROWS = 2000
const MAX_EMPTY_PAGES = 5
const LEVELS = ['DEBUG', 'INFO', 'WARNING', 'ERROR', 'CRITICAL']
const KINDS = ['access', 'app', 'raw', 'source']
const LEVEL_COLORS: Record<string, string> = { WARNING: 'orange', ERROR: 'red', CRITICAL: 'red' }

// Time and Message always show; the rest can be hidden from the Columns menu.
const OPTIONAL_COLUMNS = [
  { key: 'lvl', label: 'Level' },
  { key: 'kind', label: 'Kind' },
  { key: 'req', label: 'Request ID' },
  { key: 'pod', label: 'Pod' },
  { key: 'user', label: 'User' },
  { key: 'ds', label: 'Dataset' },
]
const HIDDEN_COLUMNS_KEY = 'cellExplorer.adminLogs.hiddenColumns'
const DEFAULT_HIDDEN_COLUMNS = ['user', 'ds']

function readHiddenColumns(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_COLUMNS_KEY)
    if (raw === null) return DEFAULT_HIDDEN_COLUMNS
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((k) => typeof k === 'string') : DEFAULT_HIDDEN_COLUMNS
  } catch {
    return DEFAULT_HIDDEN_COLUMNS
  }
}

function saveHiddenColumns(keys: string[]) {
  try {
    localStorage.setItem(HIDDEN_COLUMNS_KEY, JSON.stringify(keys))
  } catch {
    // storage unavailable; the choice lasts until reload
  }
}

const opts = (xs: string[]) => xs.map((x) => ({ value: x, label: x }))

type UserLabel = { label: string; name: string | null }

// Logs carry only user ids; the page shows each user's email (what people
// sign in with), falling back to the display name, then a short id.
async function loadUserLabels(): Promise<Map<string, UserLabel>> {
  const names = new Map<string, UserLabel>()
  const limit = 200
  for (let offset = 0; offset < 10000; offset += limit) {
    const r = await listUsers({ offset, limit })
    for (const u of r.users) names.set(u.id, { label: u.email || u.name || u.id.slice(0, 8), name: u.name ?? null })
    if (offset + limit >= r.total) break
  }
  return names
}

const rowIds = new WeakMap<LogRecord, number>()
let nextRowId = 0

// Each record entering state gets its own object and a unique id, so rows
// that share every field still have distinct keys.
function fresh(r: LogRecord): LogRecord {
  const c = { ...r }
  rowIds.set(c, ++nextRowId)
  return c
}

function describe(r: LogRecord): string {
  if (r.kind === 'access') return `${r.method ?? ''} ${r.route ?? ''} ${r.status ?? ''} ${r.ms ?? ''} ms`.replace(/\s+/g, ' ').trim()
  return r.msg ?? ''
}

function timeLabel(t: string): string {
  const ms = parseServerTime(t)
  return Number.isNaN(ms) ? t : new Date(ms).toLocaleTimeString(undefined, { hour12: false })
}

export default function AdminLogs() {
  // `?dataset=<slug>` (from a dataset page) opens the logs filtered to it.
  const [params] = useSearchParams()
  const [filters, setFilters] = useState<LogFilters>(() => (params.get('dataset') ? { ds: params.get('dataset')! } : {}))
  const [dsDraft, setDsDraft] = useState(() => params.get('dataset') ?? '')
  const [qDraft, setQDraft] = useState('')
  const [live, setLive] = useState(true)
  const [rows, setRows] = useState<LogRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [sourceNote, setSourceNote] = useState<string | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [oldest, setOldest] = useState<string | null>(null)
  // Set after a run of empty pages: the time searched back to ('' if unknown).
  const [askedTo, setAskedTo] = useState<string | null>(null)
  const [names, setNames] = useState<Map<string, UserLabel>>(new Map())
  const [selected, setSelected] = useState<LogRecord | null>(null)
  const loadSeq = useRef(0)
  const [hiddenColumns, setHiddenColumns] = useState<string[]>(readHiddenColumns)
  const setShownColumns = (shown: string[]) => {
    const hidden = OPTIONAL_COLUMNS.map((c) => c.key).filter((k) => !shown.includes(k))
    setHiddenColumns(hidden)
    saveHiddenColumns(hidden)
  }

  useEffect(() => {
    let cancelled = false
    loadUserLabels().then((m) => !cancelled && setNames(m)).catch(() => {})
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    const seq = ++loadSeq.current
    setLoading(true)
    setAskedTo(null)
    recentLogs(filters)
      .then((r) => {
        if (seq !== loadSeq.current) return
        setRows(r.records.map(fresh))
        setSourceNote(r.source_note)
        setNextCursor(r.next_cursor)
        setOldest(r.oldest)
        setError(null)
      })
      .catch((e: Error) => {
        if (seq !== loadSeq.current) return
        setRows([])
        setNextCursor(null)
        setOldest(null)
        setError(e.message)
      })
      .finally(() => seq === loadSeq.current && setLoading(false))
  }, [filters])

  useEffect(() => {
    if (!live) return
    const close = openLogStream(
      filters,
      // The first fetch and the stream start together, so a line written in
      // between arrives from both; a byte-identical record is that same line.
      (r) => setRows((prev) => {
        const line = JSON.stringify(r)
        if (prev.some((p) => p.t === r.t && JSON.stringify(p) === line)) return prev
        return [fresh(r), ...prev].slice(0, MAX_ROWS)
      }),
      () => {
        setLive(false)
        setNotice('Live stream stopped (connection lost or too many streams open). Turn Live back on to retry.')
      },
    )
    return close
  }, [filters, live])

  const loadOlder = useCallback(async () => {
    if (!nextCursor) return
    const seq = loadSeq.current
    setLoading(true)
    setAskedTo(null)
    setError(null)
    try {
      let cursor: string = nextCursor
      let searchedTo: string | null = null
      // Empty pages (e.g. a narrow filter, or old plain-text logs) are skipped
      // automatically, up to MAX_EMPTY_PAGES in a row.
      for (let empty = 0; empty < MAX_EMPTY_PAGES; empty++) {
        const r = await recentLogs(filters, cursor)
        if (seq !== loadSeq.current) return
        setNextCursor(r.next_cursor)
        if (r.records.length > 0 || !r.next_cursor) {
          setRows((prev) => [...prev, ...r.records.map(fresh)])
          setOldest(r.oldest)
          setError(null)
          return
        }
        cursor = r.next_cursor
        searchedTo = r.searched_to ?? searchedTo
      }
      setAskedTo(searchedTo ?? '')
    } catch (e) {
      if (seq === loadSeq.current) setError((e as Error).message)
    } finally {
      if (seq === loadSeq.current) setLoading(false)
    }
  }, [filters, nextCursor])

  const setFilter = (patch: Partial<LogFilters>) => setFilters((f) => ({ ...f, ...patch }))
  const nameOf = (id?: string) => (id ? names.get(id)?.label ?? (id === 'ADMIN_API_KEY' ? id : id.slice(0, 8)) : '')
  const userCell = (id?: string) => {
    if (!id) return ''
    const hint = [names.get(id)?.name, id].filter(Boolean).join(' · ')
    return (
      <Tooltip title={hint}>
        <Text ellipsis style={{ maxWidth: 180 }}>{nameOf(id)}</Text>
      </Tooltip>
    )
  }

  const userOptions = useMemo(
    () => [...names].map(([id, u]) => ({ value: id, label: u.label })).sort((a, b) => a.label.localeCompare(b.label)),
    [names],
  )

  const filterToRequest = (req: string) => { setQDraft(req); setFilter({ q: req }) }

  const columns: ColumnsType<LogRecord> = [
    { title: 'Time', key: 't', width: 100, render: (_, r) => timeLabel(r.t) },
    {
      title: 'Level',
      key: 'lvl',
      width: 90,
      render: (_, r) => (r.kind === 'source' ? <Tag color="blue">INFO</Tag> : r.lvl ? <Tag color={LEVEL_COLORS[r.lvl]}>{r.lvl}</Tag> : null),
    },
    { title: 'Kind', dataIndex: 'kind', key: 'kind', width: 80 },
    {
      title: <span style={{ whiteSpace: 'nowrap' }}>Request ID</span>,
      key: 'req',
      width: 110,
      render: (_, r) =>
        r.req ? (
          <Button type="link" size="small" title={r.req} style={{ padding: 0 }}
            onClick={(e) => { e.stopPropagation(); filterToRequest(r.req!) }}>
            {r.req.slice(0, 8)}
          </Button>
        ) : null,
    },
    {
      title: 'Pod',
      key: 'pod',
      width: 90,
      render: (_, r) => (r.pod ? <span title={r.pod}>{r.pod.split('-').pop()}</span> : null),
    },
    { title: 'User', key: 'user', width: 200, render: (_, r) => userCell(r.user_id) },
    { title: 'Dataset', dataIndex: 'ds', key: 'ds', width: 140 },
    {
      title: 'Message',
      key: 'msg',
      render: (_, r) => (r.kind === 'source' ? <Text type="secondary">{describe(r)}</Text> : describe(r)),
    },
  ]

  const jsonText = selected ? JSON.stringify(selected, null, 2) : ''

  return (
    <div>
      <Typography.Title level={4}>Logs</Typography.Title>
      <Space wrap style={{ marginBottom: 16 }}>
        <Select aria-label="Level" placeholder="Level" allowClear style={{ width: 120 }} options={opts(LEVELS)}
          onChange={(v) => setFilter({ level: v ?? undefined })} />
        <Select aria-label="Kind" placeholder="Kind" allowClear style={{ width: 110 }} options={opts(KINDS)}
          onChange={(v) => setFilter({ kind: v ?? undefined })} />
        <Select aria-label="User" placeholder="User" allowClear showSearch optionFilterProp="label" style={{ width: 180 }}
          options={userOptions} onChange={(v) => setFilter({ user_id: v ?? undefined })} />
        <Select aria-label="Status" placeholder="Status" allowClear style={{ width: 100 }} options={opts(['4xx', '5xx'])}
          onChange={(v) => setFilter({ status_class: v ?? undefined })} />
        <Input placeholder="Dataset" allowClear style={{ width: 140 }} value={dsDraft}
          onChange={(e) => { setDsDraft(e.target.value); if (!e.target.value) setFilter({ ds: undefined }) }}
          onPressEnter={() => setFilter({ ds: dsDraft.trim() || undefined })} />
        <Input placeholder="Search messages" allowClear style={{ width: 220 }} value={qDraft}
          onChange={(e) => { setQDraft(e.target.value); if (!e.target.value) setFilter({ q: undefined }) }}
          onPressEnter={() => setFilter({ q: qDraft.trim() || undefined })} />
        <Popover
          trigger="click"
          placement="bottomRight"
          content={
            <Checkbox.Group
              style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
              options={OPTIONAL_COLUMNS.map((c) => ({ value: c.key, label: c.label }))}
              value={OPTIONAL_COLUMNS.map((c) => c.key).filter((k) => !hiddenColumns.includes(k))}
              onChange={(v) => setShownColumns(v as string[])}
            />
          }
        >
          <Button>Columns</Button>
        </Popover>
        <Space size={6}>
          <Switch aria-label="Live" checked={live} onChange={(v) => { setLive(v); if (v) setNotice(null) }} />
          <Text>Live</Text>
        </Space>
      </Space>
      {sourceNote && <Alert type="info" showIcon title={sourceNote} style={{ marginBottom: 16 }} />}
      {notice && <Alert type="warning" showIcon closable title={notice} onClose={() => setNotice(null)} style={{ marginBottom: 16 }} />}
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      <Table
        rowKey={(r) => rowIds.get(r) ?? 0}
        size="small"
        columns={columns.filter((c) => !hiddenColumns.includes(String(c.key)))}
        dataSource={rows}
        loading={loading}
        pagination={false}
        onRow={(r) => ({ onClick: () => setSelected(r), style: { cursor: 'pointer' } })}
      />
      <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12 }}>
        {nextCursor && askedTo === null && <Button onClick={loadOlder} loading={loading}>Load older</Button>}
        {nextCursor && askedTo !== null && (
          <>
            <Text>
              {askedTo ? `No matches back to ${new Date(parseServerTime(askedTo)).toLocaleString()}.` : 'No matches in the pages searched.'}
            </Text>
            <Button onClick={loadOlder} loading={loading}>Keep searching</Button>
          </>
        )}
        {oldest && (
          <Text type="secondary">
            History starts at {new Date(parseServerTime(oldest)).toLocaleString()}
          </Text>
        )}
      </div>
      <Drawer open={!!selected} onClose={() => setSelected(null)} size={560} title="Log record" destroyOnHidden>
        {selected && (
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            <Space wrap>
              {selected.req && (
                <Button onClick={() => { filterToRequest(selected.req!); setSelected(null) }}>
                  All lines for this request
                </Button>
              )}
              {selected.user_id && selected.user_id !== 'ADMIN_API_KEY' && (
                <Link to={`/admin/users/${selected.user_id}`}>{nameOf(selected.user_id)}</Link>
              )}
              {selected.ds && <Link to={`/admin/datasets/${selected.ds}`}>{selected.ds}</Link>}
            </Space>
            {selected.trace && (
              <div>
                <Text type="secondary">Trace id: </Text>
                <Text copyable code>{selected.trace}</Text>
              </div>
            )}
            {selected.exc && (
              <div>
                <Text strong>Traceback</Text>
                <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{selected.exc}</pre>
              </div>
            )}
            <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{jsonText}</pre>
          </Space>
        )}
      </Drawer>
    </div>
  )
}
