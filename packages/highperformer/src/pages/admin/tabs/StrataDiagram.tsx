import type { CSSProperties, ReactNode } from 'react'
import { Typography, theme } from 'antd'
import type { GlobalToken } from 'antd'
import type { StrataSummary } from '../types'
import { SMALL_GROUP } from '../strataTree'

const { Text } = Typography

interface Props {
  strata: StrataSummary
  nObs: number | null | undefined
  nVars: number | null | undefined
  /** Table name as the Strata tab uses it: 'atomic' or a coarse slug. */
  selected?: string
  onSelect?: (table: string) => void
  /** How many grouping-table rows have under SMALL_GROUP cells, once its counts are loaded. */
  smallRows?: number | null
}

function Arrow({ label }: { label?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '2px 0 2px 16px' }}>
      <Text type="secondary" style={{ fontSize: 18, lineHeight: 1 }}>↓</Text>
      {label && <Text type="secondary" style={{ fontSize: 11 }}>{label}</Text>}
    </div>
  )
}

function boxStyle(token: GlobalToken, active: boolean, clickable: boolean): CSSProperties {
  return {
    border: `1px solid ${active ? token.colorPrimary : token.colorBorder}`,
    background: active ? token.colorPrimaryBg : token.colorBgContainer,
    borderRadius: token.borderRadius,
    padding: '6px 10px',
    textAlign: 'left',
    font: 'inherit',
    color: 'inherit',
    cursor: clickable ? 'pointer' : 'default',
    minWidth: 0,
  }
}

/**
 * One box. A real toggle button when it can be selected; otherwise a labelled
 * group, so nothing announces itself as a button that does nothing. Defined at
 * module level so re-renders keep the same element (and keyboard focus).
 */
function Box({ label, pressed, onSelect, children }: {
  label: string
  pressed?: boolean
  onSelect?: () => void
  children: ReactNode
}) {
  const { token } = theme.useToken()
  return onSelect ? (
    <button type="button" aria-label={label} aria-pressed={!!pressed} style={boxStyle(token, !!pressed, true)} onClick={onSelect}>
      {children}
    </button>
  ) : (
    <div role="group" aria-label={label} style={boxStyle(token, false, false)}>
      {children}
    </div>
  )
}

/**
 * Raw data → grouping (atomic) table → shortcut (coarse) tables, drawn as
 * plain boxes from the harvested strata summary. Every shortcut table is
 * summed straight from the grouping table (cell2zarr `derive_coarse`).
 */
export default function StrataDiagram({ strata, nObs, nVars, selected, onSelect, smallRows }: Props) {
  /** Select props for a table's box; none when nothing can be selected. */
  const pick = (name: string, selectable = true) =>
    onSelect && selectable ? { pressed: selected === name, onSelect: () => onSelect(name) } : {}

  const caption = (t: string) => <div><Text type="secondary" style={{ fontSize: 11 }}>{t}</Text></div>
  const n = (v: number | null | undefined) => (v == null ? '?' : v.toLocaleString())

  // Single-column shortcuts first, then by size.
  const shortcuts = [...strata.coarse].sort(
    (a, b) => Number(a.axes.length !== 1) - Number(b.axes.length !== 1) || a.n_strata - b.n_strata,
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
      <Box label="Raw data">
        {caption('Raw data')}
        <Text strong>{`${n(nObs)} cells × ${n(nVars)} genes`}</Text>
      </Box>
      <Arrow label="one pass over every cell" />
      {strata.atomic ? (
        <Box {...pick('atomic')} label={`Grouping table ${strata.atomic.axes.join(' · ')}, ${strata.atomic.n_strata} rows`}>
          {caption('Grouping table')}
          <div><Text code>{strata.atomic.axes.join(' · ')}</Text></div>
          <Text strong>
            {`${strata.atomic.n_strata.toLocaleString()} rows${smallRows != null ? ` · ${smallRows.toLocaleString()} under ${SMALL_GROUP} cells` : ''}`}
          </Text>
        </Box>
      ) : (
        <Box label="No grouping table">
          <Text type="secondary">No grouping table</Text>
        </Box>
      )}
      <Arrow label="each summed from the grouping table" />
      {shortcuts.length ? (
        <div
          data-testid="strata-diagram-shortcuts"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 6, width: '100%' }}
        >
          {shortcuts.map((c) => {
            const cols = c.axes.join(' · ') || 'all cells'
            return (
              // An "all cells" table has no columns to group by, so it can't be picked.
              <Box key={c.slug} {...pick(c.slug, c.axes.length > 0)} label={`Shortcut table ${cols}, ${c.n_strata} rows`}>
                {caption('Shortcut table')}
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <Text code title={cols} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{cols}</Text>
                  <Text strong style={{ whiteSpace: 'nowrap' }}>{`${c.n_strata.toLocaleString()} ${c.n_strata === 1 ? 'row' : 'rows'}`}</Text>
                </div>
              </Box>
            )
          })}
        </div>
      ) : (
        <Box label="No shortcut tables">
          <Text type="secondary">No shortcut tables</Text>
          <div>
            <Text type="secondary" style={{ fontSize: 11 }}>chat doesn’t use strata without a shortcut table</Text>
          </div>
        </Box>
      )}
    </div>
  )
}
