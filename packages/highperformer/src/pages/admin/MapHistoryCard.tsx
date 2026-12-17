import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Card, DatePicker, Form, Modal, Popconfirm, Select, Space, Typography, message } from 'antd'
import type { Dayjs } from 'dayjs'
import { formatServerTime } from './adminFormat'
import { plural } from './statusIcons'
import { useAdminContext } from './useAdminData'
import { listMapHistory, restoreMap, undoBatch } from './valueMapApi'
import type { BatchResult, MapBatch } from './types'

const { Text } = Typography

/** The server's default page size; a shorter page is the last. */
const PAGE = 50
const ALL = '__all__'
const VERBS: Record<string, string> = {
  suggest: 'suggested', confirm: 'confirmed', set: 'set', clear: 'cleared', undo: 'undid', restore: 'restored', mixed: 'changed',
  constant: 'set as a constant on Field mapping:',
}
// A constant's map side follows its binding: it is changed on Field mapping, never undone here.
const CONSTANT = 'constant'

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** What an undo or restore left alone, grouped by reason. */
function skippedText(result: BatchResult, verb: 'undone' | 'restored'): string {
  const byReason = new Map<string, number>()
  for (const s of result.skipped) byReason.set(s.reason, (byReason.get(s.reason) ?? 0) + 1)
  return [...byReason].map(([reason, n]) => `${plural(n, 'value')} ${reason} — not ${verb}`).join('; ')
}

interface Props {
  slug: string
  /** Fields in the map, for the restore choice. */
  fields: Array<{ key: string; label: string }>
  /** Bumps when the map changed elsewhere, so the list reloads. */
  refresh: number
  /** Reload the map after an undo or restore. */
  onChanged: () => Promise<void>
  /** The field a restore starts at; All fields when absent or not listed. */
  field?: string
}

/** Who changed the value map and when, with undo per batch and restore to a time. */
export default function MapHistoryCard({ slug, fields: choices, refresh, onChanged, field }: Props) {
  const { fields } = useAdminContext()
  const labelOf = (key: string) => fields.find((f) => f.key === key)?.label ?? key

  const [batches, setBatches] = useState<MapBatch[]>([])
  const [more, setMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<string[]>([])
  const [restoring, setRestoring] = useState(false)
  const [at, setAt] = useState<Dayjs | null>(null)
  const startKey = field && choices.some((c) => c.key === field) ? field : ALL
  const [fieldKey, setFieldKey] = useState(startKey)

  // Only the newest first-page load may land.
  const latest = useRef(0)
  const load = useCallback(async () => {
    const id = ++latest.current
    try {
      const page = await listMapHistory(slug)
      if (latest.current !== id) return
      setBatches(page)
      setMore(page.length >= PAGE)
      setError(null)
    } catch (e) {
      if (latest.current === id) setError(errorText(e))
    } finally {
      if (latest.current === id) setLoading(false)
    }
  }, [slug])
  useEffect(() => {
    void load()
  }, [load, refresh])

  const loadMore = async () => {
    setBusy(true)
    try {
      const page = await listMapHistory(slug, batches[batches.length - 1].at)
      setBatches((b) => [...b, ...page])
      setMore(page.length >= PAGE)
    } catch (e) {
      message.error(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  /** Run an undo or restore, report what it left alone, then refresh the map and the list. */
  const change = async (action: () => Promise<BatchResult>, verb: 'undone' | 'restored'): Promise<boolean> => {
    setBusy(true)
    try {
      const result = await action()
      if (result.skipped.length) message.warning(skippedText(result, verb))
      else message.success(`Changed ${plural(result.applied, 'value')}`)
      await Promise.all([onChanged(), load()])
      return true
    } catch (e) {
      message.error(errorText(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  const toggle = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]))
  const closeRestore = () => {
    setRestoring(false)
    setAt(null)
    setFieldKey(startKey)
  }

  return (
    <Card
      size="small"
      title="Map history"
      extra={<Button size="small" onClick={() => { setFieldKey(startKey); setRestoring(true) }}>Restore map as of…</Button>}
    >
      {error && <Text type="danger">{error}</Text>}
      {!error && !loading && batches.length === 0 && <Text type="secondary">No changes yet.</Text>}
      {batches.map((b) => (
        <div key={b.batch_id} data-testid={`batch-${b.batch_id}`} style={{ padding: '6px 0', borderBottom: '1px solid rgba(5,5,5,0.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <div>
                <Text>{`${VERBS[b.action] ?? 'changed'} ${plural(b.count, 'value')} in ${b.field_keys.map(labelOf).join(', ')}`}</Text>
              </div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {`${b.actor === 'system' ? 'automatic' : b.actor} · ${formatServerTime(b.at, undefined, 'medium')}`}
              </Text>
            </div>
            <Space size={4}>
              <Button size="small" type="link" onClick={() => toggle(b.batch_id)}>Details</Button>
              <Popconfirm
                title="Undo this batch?"
                description="Values changed since are left alone."
                okText="Undo batch"
                onConfirm={() => change(() => undoBatch(slug, b.batch_id), 'undone')}
              >
                <Button
                  size="small"
                  disabled={busy || b.action === CONSTANT}
                  title={b.action === CONSTANT ? 'Change the constant on Field mapping' : undefined}
                >
                  Undo
                </Button>
              </Popconfirm>
            </Space>
          </div>
          {open.includes(b.batch_id) && (
            <div style={{ fontSize: 12, marginTop: 4 }}>
              {b.rows.map((r, i) => (
                <div key={i}>
                  <Text type="secondary">{`${labelOf(r.field)} · `}</Text>
                  {r.value}{' '}
                  {r.old_target ? <Text code>{r.old_target}</Text> : '—'} → {r.new_target ? <Text code>{r.new_target}</Text> : '—'}
                </div>
              ))}
              {b.count > b.rows.length && <Text type="secondary">{`and ${b.count - b.rows.length} more`}</Text>}
            </div>
          )}
        </div>
      ))}
      {more && (
        <Button size="small" style={{ marginTop: 8 }} loading={busy} onClick={() => void loadMore()}>Load more</Button>
      )}

      <Modal
        open={restoring}
        title="Restore map"
        footer={null}
        onCancel={closeRestore}
        destroyOnHidden
      >
        <Form layout="vertical">
          <Form.Item label="As of" extra="Your local time.">
            <DatePicker showTime value={at} onChange={setAt} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Field" htmlFor="restore-field">
            <Select
              id="restore-field"
              value={fieldKey}
              onChange={setFieldKey}
              options={[{ value: ALL, label: 'All fields' }, ...choices.map((c) => ({ value: c.key, label: c.label, title: c.label }))]}
            />
          </Form.Item>
        </Form>
        <div style={{ textAlign: 'right' }}>
          <Space>
            <Button onClick={closeRestore}>Cancel</Button>
            <Popconfirm
              title="Restore map"
              description="The server works out how many values change."
              okText="Restore map"
              onConfirm={async () => {
                if (await change(() => restoreMap(slug, at!.toDate().toISOString(), fieldKey === ALL ? null : fieldKey), 'restored')) closeRestore()
              }}
            >
              <Button type="primary" disabled={!at || busy}>Restore</Button>
            </Popconfirm>
          </Space>
        </div>
      </Modal>
    </Card>
  )
}
