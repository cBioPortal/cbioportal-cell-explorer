import { useState } from 'react'
import { Button, Card, Collapse, Space, Table, Tag, Typography } from 'antd'
import { columnSpeeds, type ColumnSpeed, type Speed } from '../strataSpeed'
import { plural } from '../statusIcons'
import type { AdminDataset } from '../types'

const { Text, Paragraph } = Typography

const SPEED_TAG: Record<Speed, { color?: string; label: string }> = {
  instant: { color: 'green', label: 'instant' },
  fast: { color: 'blue', label: 'fast' },
  slow: { label: 'slow' },
}

/** Questions strata tables can never answer, whatever the grouping (fixed text). */
const NEVER = 'Lasso or other hand-picked cell selections · medians and quantiles · per-cell plots such as UMAP colouring'

function Explainer() {
  return (
    <Collapse
      size="small"
      ghost
      items={[
        {
          key: 'what',
          label: 'What is a strata table?',
          children: (
            <div style={{ maxWidth: 760 }}>
              <Paragraph>
                A strata table is a pre-computed summary of the expression matrix. Cells are grouped by a few metadata
                columns (the grouping columns). For every group it stores the number of cells, and for every gene the sum
                and sum of squares of expression and how many cells express it. Means, variances and the fraction
                expressing come straight from those numbers, and groups can simply be added together.
              </Paragraph>
              <Paragraph>
                Without strata, the chat tools read the raw matrix one gene at a time, so a question like “which genes mark
                T cells versus B cells” reads every gene for every cell. From a strata table it is a sum over its rows. The
                chat agent’s group comparisons, marker finding and top-genes tools use strata when the dataset has at least
                one shortcut table and the grouping allows it, and fall back to the raw data otherwise.
              </Paragraph>
              <Paragraph style={{ marginBottom: 0 }}>
                The <Text strong>grouping table</Text> has one row for every combination of all grouping columns that
                occurs. <Text strong>Shortcut tables</Text> are the same numbers already added up for a smaller grouping
                (for example cell type alone). The grouping columns are chosen when the strata are built.
              </Paragraph>
            </div>
          ),
        },
      ]}
    />
  )
}

/**
 * Plain-language summary of a dataset's strata and what they make fast. Built
 * from the harvested strata summary and obs columns only; no zarr reads.
 */
export default function StrataGuide({ dataset }: { dataset: AdminDataset }) {
  const [showSlow, setShowSlow] = useState(false)
  const strata = dataset.metadata?.strata
  if (!dataset.metadata || strata == null) return null

  const speeds = columnSpeeds(dataset)
  const hasStrata = strata.atomic != null || strata.coarse.length > 0

  // Slow columns are usually most of the list; fold them into one line so the
  // fast ones (and the rest of the tab) stay in view.
  const quick = speeds.filter((r) => r.speed !== 'slow')
  const slow = speeds.filter((r) => r.speed === 'slow')
  const slowLine = `${plural(slow.length, quick.length ? 'other column' : 'column')} ${slow.length === 1 ? 'scans' : 'scan'} raw data`

  type Row = ColumnSpeed & { kind?: 'never' | 'fold' }
  const rows: Row[] = [
    ...quick,
    ...(slow.length ? [{ name: slowLine, speed: 'slow' as Speed, reason: '', kind: 'fold' as const }] : []),
    ...(showSlow ? slow : []),
    { name: NEVER, speed: 'slow', reason: 'Strata can’t answer these: always raw data', kind: 'never' },
  ]

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <Card size="small" title="How this dataset was summarised">
        <div data-testid="strata-summary">
          {hasStrata ? (
            <Space orientation="vertical" size={4}>
              {strata.atomic && (
                <div>
                  <Text>Cells are grouped by </Text>
                  <Text code>{strata.atomic.axes.join(' · ')}</Text>
                  <Text> → {plural(strata.atomic.n_strata, 'group')}</Text>
                </div>
              )}
              <div>
                <Text>Shortcut tables: </Text>
                {strata.coarse.length === 0 ? (
                  <Text type="secondary">none</Text>
                ) : (
                  strata.coarse.map((c) => (
                    <Tag key={c.slug} style={{ marginBottom: 4 }}>
                      {`${c.axes.join(' · ') || 'all cells'} (${c.n_strata})`}
                    </Tag>
                  ))
                )}
              </div>
            </Space>
          ) : (
            <Text>No strata tables. Grouped questions about this dataset scan the raw data.</Text>
          )}
        </div>
        <Explainer />
      </Card>

      <Card size="small" title="Which questions are fast in chat?" styles={{ body: { padding: 0 } }}>
        <div style={{ padding: '8px 12px' }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            For whole-transcriptome questions: comparing groups, finding marker genes, top genes per group.
          </Text>
        </div>
        <div data-testid="strata-speeds">
          <Table
            size="small"
            pagination={false}
            rowKey={(r) => `${r.kind ?? 'col'}:${r.name}`}
            dataSource={rows}
            columns={[
              {
                title: 'Group cells by',
                dataIndex: 'name',
                render: (name: string, r: Row) =>
                  r.kind === 'fold' ? (
                    <span>
                      <Text type="secondary">{name}</Text>{' '}
                      <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setShowSlow((v) => !v)}>
                        {showSlow ? 'Hide' : 'Show'}
                      </Button>
                    </span>
                  ) : r.kind === 'never' ? (
                    <Text type="secondary">{name}</Text>
                  ) : (
                    <Text code>{name}</Text>
                  ),
              },
              {
                title: 'Speed',
                dataIndex: 'speed',
                width: 110,
                render: (s: Speed) => <Tag color={SPEED_TAG[s].color}>{SPEED_TAG[s].label}</Tag>,
              },
              { title: 'Why', dataIndex: 'reason', render: (t: string) => <Text type="secondary">{t}</Text> },
            ]}
          />
        </div>
      </Card>
    </Space>
  )
}
