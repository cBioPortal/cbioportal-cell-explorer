import { useEffect, useState, type ReactNode } from 'react'
import { CheckOutlined, CloseOutlined, DownOutlined, HistoryOutlined } from '@ant-design/icons'
import { Button, Dropdown, Segmented, Space, Table, Tag, Tooltip, Typography, message, theme } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { formatCount } from '../../utils/formatCount'
import { formatServerTime } from './adminFormat'
import { plural } from './statusIcons'
import TermPicker, { TargetText } from './TermPicker'
import { confirmSuggestions, runSuggestions, setValues, valueHistory } from './valueMapApi'
import type { BatchResult, FieldMap, MapEntry, MapHistoryRow, ValueRow } from './types'

const { Text } = Typography

const SOURCE_TEXT: Record<string, string> = {
  file_ids: 'from IDs column',
  placeholder: 'placeholder',
  term_match: 'name match',
}
const FLAG_TEXT: Record<NonNullable<MapEntry['flag']>, string> = {
  deprecated: 'deprecated',
  older_release: 'older release',
}
const PAGINATION = { pageSize: 50, hideOnSinglePage: true, showSizeChanger: false }

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

type Filter = 'all' | 'suggested' | 'unmapped' | 'mapped' | 'flagged'
const FILTER_TEST: Record<Filter, (v: ValueRow) => boolean> = {
  all: () => true,
  suggested: (v) => v.entry?.status === 'suggested',
  unmapped: (v) => !v.entry,
  mapped: (v) => v.entry?.status === 'confirmed',
  flagged: (v) => v.entry?.flag != null,
}

function Status({ entry }: { entry: MapEntry | null }) {
  if (!entry) return <Tag>unmapped</Tag>
  if (entry.status === 'confirmed') return <Tag color="green">confirmed</Tag>
  return (
    <span>
      <Tag color="blue">suggested</Tag>
      {entry.source && (
        <div>
          {entry.source === 'file_ids' ? (
            <Tooltip title="Taken from the IDs column set on the Field mapping tab.">
              <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap', cursor: 'help' }}>{SOURCE_TEXT.file_ids}</Text>
            </Tooltip>
          ) : (
            <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{SOURCE_TEXT[entry.source] ?? entry.source}</Text>
          )}
        </div>
      )}
    </span>
  )
}

const SPACE = '␣'

/** A raw value, with leading and trailing whitespace made visible so " T" and "T" differ. */
function ValueText({ value }: { value: string }) {
  if (value === '') return <Text type="secondary">(empty)</Text>
  const core = value.trim()
  if (core === value) return <>{value}</>
  const lead = value.length - value.trimStart().length
  const trail = value.length - value.trimEnd().length
  const shown = core === '' ? SPACE.repeat(value.length) : `${SPACE.repeat(lead)}${core}${SPACE.repeat(trail)}`
  return <Text code title="has leading or trailing spaces">{shown}</Text>
}

/** Every change to one value, newest first. */
/** A small icon button named and tipped by `label`; `pressed` marks a toggle that is on. */
function IconAction({ label, icon, onClick, disabled, pressed }: { label: string; icon: ReactNode; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
  return (
    <Tooltip title={label}>
      <Button
        type={pressed ? 'default' : 'text'}
        size="small"
        icon={icon}
        aria-label={label}
        aria-pressed={pressed === undefined ? undefined : pressed}
        disabled={disabled}
        onClick={onClick}
      />
    </Tooltip>
  )
}

function ValueHistory({ slug, field, value }: { slug: string; field: string; value: string }) {
  const [rows, setRows] = useState<MapHistoryRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    valueHistory(slug, field, value).then(
      (r) => live && setRows(r),
      (e: unknown) => live && setError(errorText(e)),
    )
    return () => {
      live = false
    }
  }, [slug, field, value])

  if (error) return <Text type="danger">{error}</Text>
  if (!rows) return <Text type="secondary">Loading…</Text>
  if (rows.length === 0) return <Text type="secondary">No changes yet.</Text>
  return (
    <div style={{ fontSize: 12 }}>
      {rows.map((h, i) => (
        <div key={i}>
          <Text type="secondary">{`${formatServerTime(h.at)} · ${h.actor} · ${h.action}`}</Text>{' '}
          {h.old_target ? <Text code>{h.old_target}</Text> : '—'} → {h.new_target ? <Text code>{h.new_target}</Text> : '—'}
          {h.new_status && <Text type="secondary">{` (${h.new_status})`}</Text>}
        </div>
      ))}
    </div>
  )
}

interface Props {
  slug: string
  /** A draft store's id: suggest and confirm read that draft's values. Absent for the live store. */
  store?: string
  map: FieldMap
  /** The field's name as the page shows it, for the Suggest menu. */
  label: string
  /** Reload the map after a change. */
  onChanged: () => Promise<void>
}

/**
 * One field's raw values and what each maps to. Picks save at once as
 * confirmed; suggestions are confirmed together from the header.
 */
export default function ValueMapTable({ slug, store, map, label, onChanged }: Props) {
  const { token } = theme.useToken()
  const [busy, setBusy] = useState(false)
  const [historyOpen, setHistoryOpen] = useState<string[]>([])
  const [filter, setFilter] = useState<Filter>('all')

  /** Resolves true when the change was saved. */
  const run = async (action: () => Promise<BatchResult>): Promise<boolean> => {
    setBusy(true)
    try {
      const result = await action()
      if (result.skipped.length) {
        message.warning(`Skipped ${result.skipped.map((s) => `${s.value}: ${s.reason}`).join(', ')}`)
      }
      await onChanged()
      return true
    } catch (e) {
      message.error(errorText(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  const save = async (value: string, target: string | null) => {
    const saved = await run(() => setValues(slug, map.field, [{ value, target, status: 'confirmed' }]))
    // A cleared value has no history link left to close its panel.
    if (saved && target === null) setHistoryOpen((open) => open.filter((v) => v !== value))
  }
  const confirmOne = (value: string) => void run(() => confirmSuggestions(slug, map.field, [value], store))
  const toggleHistory = (value: string) =>
    setHistoryOpen((open) => (open.includes(value) ? open.filter((v) => v !== value) : [...open, value]))

  const clearButton = (v: ValueRow) => (
    <IconAction label="Clear" icon={<CloseOutlined />} disabled={busy} onClick={() => void save(v.value, null)} />
  )
  const clearColumn = {
    title: '',
    key: 'clear',
    width: 48,
    render: (_: unknown, v: ValueRow) => v.entry && clearButton(v),
  }
  const columns: ColumnsType<ValueRow> = [
    { title: 'Value in dataset', key: 'value', width: 150, render: (_, v) => <ValueText value={v.value} /> },
    {
      title: 'Cells',
      key: 'cells',
      width: 70,
      render: (_, v) => (v.cells == null ? <Text type="secondary">—</Text> : formatCount(v.cells)),
    },
    {
      title: 'Maps to',
      key: 'target',
      render: (_, v) => (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
          <TermPicker
            field={map.field}
            name={v.value}
            ontologies={map.ontologies}
            placeholders={map.placeholders}
            entry={v.entry}
            disabled={busy}
            onPick={(target) => void save(v.value, target)}
          />
          {v.entry?.flag && <Tag color="orange">{FLAG_TEXT[v.entry.flag]}</Tag>}
          {v.entry?.replaced_by && (
            <Button type="link" size="small" style={{ padding: 0 }} disabled={busy} onClick={() => void save(v.value, v.entry!.replaced_by!)}>
              {`use ${v.entry.replaced_by}`}
            </Button>
          )}
        </div>
      ),
    },
    { title: 'Status', key: 'status', width: 110, render: (_, v) => <Status entry={v.entry} /> },
    {
      title: '',
      key: 'actions',
      width: 96,
      // Fixed slots, so History and Clear line up whether or not there is a suggestion to confirm.
      render: (_, v) =>
        v.entry && (
          <div style={{ display: 'flex', gap: 2 }}>
            <span data-slot="confirm" style={{ width: 28 }}>
              {v.entry.status === 'suggested' && (
                <IconAction
                  label="Confirm"
                  icon={<CheckOutlined style={{ color: token.colorSuccess }} />}
                  disabled={busy}
                  onClick={() => confirmOne(v.value)}
                />
              )}
            </span>
            <span data-slot="history" style={{ width: 28 }}>
              <IconAction
                label="History"
                icon={<HistoryOutlined />}
                pressed={historyOpen.includes(v.value)}
                onClick={() => toggleHistory(v.value)}
              />
            </span>
            <span data-slot="clear" style={{ width: 28 }}>
              {clearButton(v)}
            </span>
          </div>
        ),
    },
  ]

  const cells = map.values.reduce((n, v) => n + (v.cells ?? 0), 0)
  const options: Array<{ value: Filter; label: string }> = [
    { value: 'all', label: `All ${map.values.length}` },
    { value: 'suggested', label: `Suggested ${map.counts.suggested}` },
    { value: 'unmapped', label: `Unmapped ${map.counts.unmapped}` },
    { value: 'mapped', label: `Mapped ${map.counts.mapped}` },
    ...(map.counts.flagged > 0 ? [{ value: 'flagged' as const, label: `Flagged ${map.counts.flagged}` }] : []),
  ]
  const shown = map.values.filter(FILTER_TEST[filter])
  // Confirming accepts placeholders too: say how many, so that is a choice
  const placeholderSuggestions = map.values.filter(
    (v) => v.entry?.status === 'suggested' && map.placeholders.includes(v.entry.target),
  ).length
  const termSuggestions = map.counts.suggested - placeholderSuggestions
  const confirmLabel = placeholderSuggestions === 0
    ? `Confirm ${plural(map.counts.suggested, 'suggestion')}`
    : termSuggestions === 0
      ? `Confirm ${plural(placeholderSuggestions, 'placeholder')}`
      : `Confirm ${plural(termSuggestions, 'term')} + ${plural(placeholderSuggestions, 'placeholder')}`
  const hasCells = map.values.some((v) => v.cells != null)

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Space size={12} wrap>
          <Text type="secondary">
            {`${plural(map.values.length, 'value')}${hasCells ? ` · ${formatCount(cells)} cells` : ''}`}
          </Text>
          <Segmented<Filter> size="small" value={filter} onChange={setFilter} options={options} />
        </Space>
        <Space size={8}>
          {/* Harvests suggest on their own; the menu re-runs them for this field or every field */}
          <Space.Compact size="small">
            <Button size="small" disabled={busy} onClick={() => void run(() => runSuggestions(slug, map.field, store))}>
              Suggest
            </Button>
            <Dropdown
              disabled={busy}
              trigger={['click']}
              menu={{
                items: [
                  { key: 'field', label: `Suggest for ${label}` },
                  { key: 'all', label: 'Suggest for all fields' },
                ],
                onClick: ({ key }) => void run(() => runSuggestions(slug, key === 'all' ? null : map.field, store)),
              }}
            >
              <Button size="small" aria-label="More suggest options" icon={<DownOutlined />} />
            </Dropdown>
          </Space.Compact>
          <Button
            size="small"
            type="primary"
            disabled={busy || map.counts.suggested === 0}
            onClick={() => void run(() => confirmSuggestions(slug, map.field, null, store))}
          >
            {confirmLabel}
          </Button>
        </Space>
      </div>
      <Table<ValueRow>
        // Keyed by filter so a new filter starts on its first page.
        key={filter}
        size="small"
        rowKey="value"
        dataSource={shown}
        columns={columns}
        // Fixed widths keep the table inside its card; the term picker takes what is left.
        tableLayout="fixed"
        locale={{ emptyText: filter === 'all' ? 'No values' : `No ${filter} values` }}
        pagination={PAGINATION}
        expandable={{
          expandedRowKeys: historyOpen,
          showExpandColumn: false,
          // Keyed by the entry's last change, so an open history refetches after a save.
          expandedRowRender: (v) => <ValueHistory key={v.entry?.updated_at} slug={slug} field={map.field} value={v.value} />,
        }}
      />
      {map.orphaned.length > 0 && (
        <div data-testid={`orphaned-${map.field}`} style={{ marginTop: 12 }}>
          <div style={{ marginBottom: 4 }}>
            <Text strong>Orphaned</Text>{' '}
            <Text type="secondary">mapped values no longer in the data</Text>
          </div>
          <Table<ValueRow>
            size="small"
            rowKey="value"
            dataSource={map.orphaned}
            pagination={PAGINATION}
            columns={[
              { title: 'Value', key: 'value', width: 220, render: (_, v) => <ValueText value={v.value} /> },
              {
                title: 'Maps to',
                key: 'target',
                render: (_, v) => v.entry && <TargetText target={v.entry.target} label={v.entry.label} placeholders={map.placeholders} />,
              },
              { title: 'Status', key: 'status', width: 230, render: (_, v) => <Status entry={v.entry} /> },
              clearColumn,
            ]}
          />
        </div>
      )}
    </div>
  )
}
