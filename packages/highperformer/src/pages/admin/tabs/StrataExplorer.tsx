import { useMemo, useState, type ReactNode } from 'react'
import { Card, Select, Space, Table, Tooltip, Typography } from 'antd'
import { InfoCircleOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { WARN, plural } from '../statusIcons'
import { SMALL_GROUP, groupRows, type GroupRow, type LeafGene } from '../strataTree'

const { Text } = Typography

/** One gene's per-row sums, in its own row order (matched to the grouping table by label). */
export interface GeneSums {
  label: string
  stratumKeys: string[][]
  sumX: ArrayLike<number>
  nnz: ArrayLike<number>
}

interface Props {
  /** The grouping table's columns, in build order. */
  axes: string[]
  /** Its group labels and cell counts; null while loading. */
  counts: { stratumKeys: string[][]; nCells: ArrayLike<number> } | null
  /** Columns to group by (one, or several for combinations). Uncontrolled when omitted. */
  columns?: string[]
  onColumnsChange?: (columns: string[]) => void
  /** A looked-up gene: adds mean and % above 0 to every row. */
  gene?: GeneSums | null
  /** Controls shown in the card header (e.g. the gene lookup). */
  toolbar?: ReactNode
  /** Messages shown above the table (errors, notes). */
  notice?: ReactNode
  /** Extra guidance under the caption (e.g. what a gene lookup reads). */
  hint?: string
  /** Which table the current grouping is (shown next to the title). */
  source?: ReactNode
}

const SEP = '\u0000'

/** What "% above 0" means depends on how the dataset's values were prepared. */
export const ABOVE_ZERO_HELP =
  'Share of cells whose value is above 0. On log-normalised data that is the share of cells expressing ' +
  'the gene. On scaled (z-scored) data, 0 is the dataset average, so it is the share above average.'

/** Align a gene's per-row sums to the counts' row order by matching labels. */
/**
 * Align a gene's per-row sums to the counts' row order by matching labels.
 * Rows that can't be matched, or whose label appears twice in the grouping
 * table, get NaN, so their groups show "—" instead of a silent 0 or a double
 * count; `unmatched` and `duplicated` say how many there were.
 */
export function alignGene(gene: GeneSums, keys: string[][]): LeafGene & { unmatched: number; duplicated: number } {
  const at = new Map(gene.stratumKeys.map((k, i) => [k.join(SEP), i]))
  const seen = new Map<string, number>()
  keys.forEach((k) => {
    const key = k.join(SEP)
    seen.set(key, (seen.get(key) ?? 0) + 1)
  })
  const sumX = new Float64Array(keys.length)
  const nnz = new Float64Array(keys.length)
  let unmatched = 0
  let duplicated = 0
  keys.forEach((k, i) => {
    const key = k.join(SEP)
    const j = at.get(key)
    if (seen.get(key)! > 1) {
      duplicated++
      sumX[i] = nnz[i] = NaN
    } else if (j == null) {
      unmatched++
      sumX[i] = nnz[i] = NaN
    } else {
      sumX[i] = gene.sumX[j]
      nnz[i] = gene.nnz[j]
    }
  })
  return { sumX, nnz, unmatched, duplicated }
}

/**
 * The grouping table's rows summed by the chosen column(s): one flat row per
 * value or combination, with its cell count and a warning when the group
 * itself is too small to trust. No gene data is read unless a gene is picked.
 */
export default function StrataExplorer({ axes, counts, columns, onColumnsChange, gene, toolbar, notice, hint, source }: Props) {
  const [own, setOwn] = useState<string[]>(axes.slice(0, 1))
  const chosen = (columns ?? own).filter((c) => axes.includes(c))
  const by = chosen.length ? chosen : axes.slice(0, 1)
  const byKey = by.join(SEP)
  const setBy = onColumnsChange ?? setOwn

  const aligned = useMemo(() => (gene && counts ? alignGene(gene, counts.stratumKeys) : undefined), [gene, counts])
  const rows = useMemo(() => {
    if (!counts) return []
    return groupRows(axes, counts.stratumKeys, counts.nCells, byKey.split(SEP), aligned)
  }, [axes, counts, byKey, aligned])
  const known = (v: number | undefined): v is number => v != null && Number.isFinite(v)

  const tableColumns: ColumnsType<GroupRow> = [
    ...by.map((c, i) => ({
      title: c,
      key: `v${i}`,
      render: (_: unknown, r: GroupRow) => r.values[i],
      // Numeric-aware, so cluster "10" sorts after "9".
      sorter: (a: GroupRow, b: GroupRow) => a.values[i].localeCompare(b.values[i], undefined, { numeric: true }),
    })),
    {
      title: 'Cells',
      dataIndex: 'cells',
      width: 110,
      align: 'right',
      render: (v: number) => v.toLocaleString(),
      sorter: (a, b) => a.cells - b.cells,
    },
    ...(gene
      ? ([
          {
            title: `${gene.label} mean`,
            key: 'mean',
            width: 120,
            align: 'right',
            render: (_: unknown, r: GroupRow) => (r.cells && known(r.sumX) ? (r.sumX / r.cells).toFixed(2) : '—'),
            sorter: (a: GroupRow, b: GroupRow) => a.sumX! / a.cells - b.sumX! / b.cells,
          },
          {
            title: (
              <span style={{ whiteSpace: 'nowrap' }}>
                % above 0{' '}
                <Tooltip title={ABOVE_ZERO_HELP}>
                  <InfoCircleOutlined aria-label="What % above 0 means" style={{ fontSize: 12 }} />
                </Tooltip>
              </span>
            ),
            key: 'frac',
            // Its own ⓘ tooltip; the sort hint would sit on top of it.
            showSorterTooltip: false,
            width: 110,
            align: 'right',
            render: (_: unknown, r: GroupRow) => (r.cells && known(r.nnz) ? `${Math.round((100 * r.nnz) / r.cells)}%` : '—'),
            sorter: (a: GroupRow, b: GroupRow) => a.nnz! / a.cells - b.nnz! / b.cells,
          },
        ] as ColumnsType<GroupRow>)
      : []),
    {
      // Only the group itself matters here: how finely the grouping table
      // splits it doesn't make its own numbers unreliable.
      title: '',
      key: 'warn',
      width: 260,
      render: (_: unknown, r: GroupRow) =>
        r.cells < SMALL_GROUP ? <Text style={{ color: WARN }}>⚠ too few cells for reliable averages</Text> : null,
    },
  ]

  return (
    <Card
      size="small"
      title={
        <Space size={8}>
          Groups
          {source}
        </Space>
      }
      extra={
        <Space size={8} wrap>
          <Space size={6}>
            <Text type="secondary" style={{ fontSize: 12 }}>Group by</Text>
            <Select
              size="small"
              mode="multiple"
              aria-label="Group by"
              value={by}
              onChange={(v: string[]) => setBy(v.length ? v : axes.slice(0, 1))}
              options={axes.map((a) => ({ value: a, label: a }))}
              // Chosen columns wrap rather than collapse into "+ 2 …", so it's always clear what the rows are.
              style={{ minWidth: 200, maxWidth: 420 }}
            />
          </Space>
          {toolbar}
        </Space>
      }
      styles={{ body: { padding: 0 } }}
    >
      {notice && <div style={{ padding: 12 }}>{notice}</div>}
      {gene && aligned && (aligned.unmatched > 0 || aligned.duplicated > 0) && (
        <div style={{ padding: '8px 12px 0' }}>
          <Text style={{ color: WARN }}>
            {`⚠ ${[
              aligned.unmatched > 0 && `${plural(aligned.unmatched, 'grouping-table row')} couldn’t be matched to ${gene.label}’s values`,
              aligned.duplicated > 0 && `${plural(aligned.duplicated, 'grouping-table row')} share a label with another row`,
            ]
              .filter(Boolean)
              .join('; ')}. Groups containing them show —.`}
          </Text>
        </div>
      )}
      <div style={{ padding: '8px 12px' }}>
        <Text type="secondary" style={{ fontSize: 12 }}>
          {`${plural(rows.length, by.length > 1 ? 'combination' : 'value')} of ${by.join(' · ')}, each summed from the grouping table.`}
        </Text>
        {hint && !gene && (
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>{hint}</Text>
          </div>
        )}
      </div>
      <div data-testid="strata-explorer">
        <Table<GroupRow>
          size="small"
          rowKey="key"
          loading={counts == null && !notice}
          dataSource={rows}
          columns={tableColumns}
          pagination={{ pageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
        />
      </div>
    </Card>
  )
}
