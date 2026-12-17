import VersionTag from '../VersionTag'
import { useState, type ReactNode } from 'react'
import { Button, Card, Space, Table, Tag, Typography } from 'antd'
import { columnSpeeds, type ColumnSpeed, type Speed } from '../strataSpeed'
import { plural } from '../statusIcons'
import StrataHelp, { type GroupCounts } from './StrataHelp'
import StrataDiagram from './StrataDiagram'
import { SMALL_GROUP } from '../strataTree'
import type { RawSample } from '../rawSample'
import type { AdminDataset } from '../types'

const { Text } = Typography

const SPEED_TAG: Record<Speed, { color?: string; label: string }> = {
  instant: { color: 'green', label: 'Instant' },
  fast: { color: 'blue', label: 'Fast' },
  slow: { label: 'Slow' },
}

/** Questions strata tables can never answer, whatever the grouping (fixed text). */
const NEVER = 'Custom cell selections (e.g. lasso), medians and quantiles, and per-cell plots'

/**
 * Plain-language summary of a dataset's strata and what they make fast. Built
 * from the harvested strata summary and obs columns only; no zarr reads.
 */
export default function StrataGuide({
  dataset,
  tagVersion,
  counts = null,
  countsError = null,
  loadSample,
  selectedTable,
  onSelectTable,
  afterDiagram,
}: {
  dataset: AdminDataset
  /** The selected version, tagged on the title; absent for the live version or a single version. */
  tagVersion?: number
  counts?: GroupCounts | null
  countsError?: string | null
  loadSample?: () => Promise<RawSample>
  /** The table chosen in the Strata tab's table list; the diagram's boxes select it. */
  selectedTable?: string
  onSelectTable?: (table: string) => void
  /** Shown between the diagram and Chat query performance: the Groups table the diagram drives. */
  afterDiagram?: ReactNode
}) {
  const [showSlow, setShowSlow] = useState(false)
  const strata = dataset.metadata?.strata
  if (!dataset.metadata || strata == null) return null

  const speeds = columnSpeeds(dataset)
  const hasStrata = strata.atomic != null || strata.coarse.length > 0

  // Slow columns are usually most of the list; fold them into one line so the
  // fast ones (and the rest of the tab) stay in view.
  const quick = speeds.filter((r) => r.speed !== 'slow')
  const slow = speeds.filter((r) => r.speed === 'slow')
  const slowLine = `${plural(slow.length, quick.length ? 'additional column' : 'column')} ${slow.length === 1 ? 'reads' : 'read'} the raw data`

  type Row = ColumnSpeed & { kind?: 'never' | 'fold' }
  const rows: Row[] = [
    ...quick,
    ...(slow.length ? [{ name: slowLine, speed: 'slow' as Speed, reason: '', kind: 'fold' as const }] : []),
    ...(showSlow ? slow : []),
    { name: NEVER, speed: 'slow', reason: 'Not supported by strata tables; always reads the raw data', kind: 'never' },
  ]

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        size="small"
        title={
          <div style={{ padding: '4px 0' }}>
            <div>
              Strata tables
              <VersionTag version={tagVersion} /> <StrataHelp dataset={dataset} counts={counts} countsError={countsError} loadSample={loadSample} />
            </div>
            {hasStrata && (
              <Text type="secondary" style={{ fontSize: 12, fontWeight: 'normal' }}>
                {`${strata.atomic ? '1 grouping table' : 'No grouping table'}${
                  strata.coarse.length ? ` + ${plural(strata.coarse.length, 'shortcut table')}` : ', no shortcut tables'
                }`}
              </Text>
            )}
          </div>
        }
      >
        <div data-testid="strata-summary">
          {hasStrata ? (
            <StrataDiagram
              smallRows={counts ? Array.from(counts.nCells).filter((n) => n < SMALL_GROUP).length : null}
              strata={strata}
              nObs={dataset.metadata.n_obs}
              nVars={dataset.metadata.n_vars}
              selected={selectedTable}
              onSelect={onSelectTable}
            />
          ) : (
            <Text>No strata tables. Grouped questions about this dataset scan the raw data.</Text>
          )}
        </div>
      </Card>

      {afterDiagram}

      <Card size="small" title="Chat query performance" styles={{ body: { padding: 0 } }}>
        <div style={{ padding: '8px 12px' }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Applies to whole-transcriptome queries: group comparisons, marker gene detection and top genes per group.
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
                title: 'Grouping column',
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
                title: 'Performance',
                dataIndex: 'speed',
                width: 110,
                render: (s: Speed) => <Tag color={SPEED_TAG[s].color}>{SPEED_TAG[s].label}</Tag>,
              },
              { title: 'Data source', dataIndex: 'reason', render: (t: string) => <Text type="secondary">{t}</Text> },
            ]}
          />
        </div>
      </Card>
    </Space>
  )
}
