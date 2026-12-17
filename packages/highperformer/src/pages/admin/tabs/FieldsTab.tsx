import { useMemo, useState, type HTMLAttributes } from 'react'
import { Link } from 'react-router-dom'
import VersionTag from '../VersionTag'
import { Alert, Card, Checkbox, Input, Space, Table, Tag, Typography, Collapse } from 'antd'
import BindingPicker from '../BindingPicker'
import HelpHeading from '../HelpHeading'
import IdColumnPicker from '../IdColumnPicker'
import { bindingState, isHarvested, usedBy } from '../filterMapping'
import { DANGER, plural } from '../statusIcons'
import { otherColumns } from '../tagMapping'
import { useAdminContext } from '../useAdminData'
import type { AdminDataset, AdminField, FieldBinding, ObsColumn } from '../types'

const { Text } = Typography

const PREVIEW = 20

function Values({ values }: { values: string[] | null | undefined }) {
  const [all, setAll] = useState(false)
  if (!values || values.length === 0) return <Text type="secondary">—</Text>
  const shown = all ? values : values.slice(0, PREVIEW)
  return (
    <span>
      {shown.map((v) => (
        <Tag key={v} style={{ marginBottom: 4 }}>{v}</Tag>
      ))}
      {values.length > PREVIEW && (
        <a onClick={() => setAll((x) => !x)}>{all ? 'show fewer' : `show all (${values.length})`}</a>
      )}
    </span>
  )
}

function ColumnLine({ column }: { column: ObsColumn }) {
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ marginBottom: 4 }}>
        <Text code>{column.name}</Text>{' '}
        <Text type="secondary" style={{ fontSize: 12 }}>
          {column.dtype}
          {column.cardinality != null && ` · ${plural(column.cardinality, 'value')}`}
        </Text>
      </div>
      <Values values={column.values} />
    </div>
  )
}

/** Why auto found nothing: the canonical column is held by another field, or cannot feed one. */
function CanonicalNote({ dataset, field }: { dataset: AdminDataset; field: AdminField }) {
  const { fields } = useAdminContext()
  const canonical = dataset.metadata?.obs_columns?.find((c) => c.name === field.canonical)
  if (!canonical) return null
  const other = usedBy(dataset, fields, canonical.name, field.key)
  return (
    <>
      {' '}<Text code>{field.canonical}</Text>{' '}
      {other ? `is used by ${other}.` : 'has no recorded values (over 1,000 categories or not categorical).'}
    </>
  )
}

/** What feeds a field: the column's values, the constant, or why nothing does. */
function FieldValues({ dataset, field, binding }: { dataset: AdminDataset; field: AdminField; binding: FieldBinding }) {
  const isFilter = !!field.filter?.enabled
  const state = bindingState(dataset, field, binding)
  switch (state.kind) {
    case 'auto':
    case 'set':
      return <ColumnLine column={state.column} />
    case 'constant':
      return (
        <span>
          <Tag color="gold">constant</Tag>
          <Text type="secondary">every cell:</Text> <Tag>{state.value}</Tag>
        </span>
      )
    case 'none':
      return <Text type="secondary">Blocked: this dataset has no {field.label}{isFilter ? ' filter' : ''}.</Text>
    case 'missing':
      // A turned-on filter (or a column binding with no column) needs a column; other fields may go without.
      return isFilter || binding.state === 'column' ? (
        <Text type="warning">
          Choose a column.
          <CanonicalNote dataset={dataset} field={field} />
        </Text>
      ) : (
        <Text type="secondary">
          —
          <CanonicalNote dataset={dataset} field={field} />
        </Text>
      )
    case 'broken':
      return (
        <Text style={{ color: DANGER }}>
          Column <Text code>{state.name}</Text>{' '}
          {state.problem === 'missing'
            ? 'is missing in this version.'
            : 'has no recorded values (over 1,000 categories or not categorical).'}
        </Text>
      )
    default:
      return null
  }
}

function FilterTag({ field }: { field: AdminField }) {
  if (!field.filter) return null
  return field.filter.enabled
    ? <Tag color="green">filter</Tag>
    : <Tag>filter (off)</Tag>
}

/** "2 of 5 mapped" (confirmed), then a tag for each count above zero. */
interface FieldRow {
  field: AdminField
  binding: FieldBinding
}

interface Props {
  /** The dataset as the selected store describes it (its own columns and links). */
  dataset: AdminDataset
  /** A draft store's id: links save to that draft. Absent for the live store. */
  store?: string
  /** The selected store's version, for the notes and messages; with `store`. */
  version?: number
  /** The selected version, tagged on this tab's main card; absent for the live version or a single version. */
  tagVersion?: number
  /** After a link is saved, so the page reloads the stores and the dataset. */
  onChanged?: () => Promise<void>
}

/**
 * One dataset's fields: where each field's values come from (the single-dataset
 * version of a row in the Mapping grid on the Fields page), then the columns no
 * field uses. Mapping values to ontology terms is on the Ontology mapping tab.
 */
export default function FieldsTab({ dataset, store, version, tagVersion, onChanged }: Props) {
  const { fields, reload } = useAdminContext()
  const [query, setQuery] = useState('')
  const [categoricalOnly, setCategoricalOnly] = useState(true)
  // The server lists bindings in field order: filters by filter order, then the rest by key.
  const rows: FieldRow[] = useMemo(() => {
    const byKey = new Map(fields.map((f) => [f.key, f]))
    return (dataset.bindings ?? []).flatMap((binding) => {
      const field = byKey.get(binding.field)
      return field ? [{ field, binding }] : []
    })
  }, [dataset, fields])
  const others = useMemo(() => otherColumns(dataset), [dataset])

  // Constants need no column facts, so the fields stay editable before a harvest; only the columns wait for one.
  const harvested = isHarvested(dataset) && dataset.metadata?.obs_columns != null
  if (!harvested && rows.length === 0) return <p>Not harvested yet</p>

  const q = query.trim().toLowerCase()
  const shownOthers = others.filter(
    (c) => (!categoricalOnly || c.dtype === 'categorical') && (!q || c.name.toLowerCase().includes(q)),
  )

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        size="small"
        title={
          <span>
            Fields
            <VersionTag version={tagVersion} />{' '}
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              These fields belong to the Cell Explorer schema, which is defined on the <Link to="/admin/fields">Fields page</Link>.
              Cell Explorer uses them for filters, search and chat. Each field reads its values from a column in this dataset.
            </Text>
          </span>
        }
        styles={{ body: { padding: 0 } }}
      >
        <Table<FieldRow>
          size="small"
          rowKey={(r) => r.field.key}
          dataSource={rows}
          pagination={false}
          onRow={(r) => ({ 'data-testid': `field-${r.field.key}` }) as HTMLAttributes<HTMLElement>}
          columns={[
            {
              title: 'Field',
              key: 'field',
              width: 190,
              render: (_, r) => (
                <span>
                  <Text strong>{r.field.label}</Text> <FilterTag field={r.field} />
                </span>
              ),
            },
            {
              title: 'Reads from',
              key: 'source',
              width: 300,
              render: (_, r) => (
                <BindingPicker dataset={dataset} field={r.field} binding={r.binding} store={store} version={version} onSaved={() => (onChanged ?? reload)()} />
              ),
            },
            {
              title: (
                <HelpHeading
                  label="IDs from"
                  help="Optional. A column that holds an ontology ID for each value. Suggest uses these IDs first. Set it only when the dataset has one."
                />
              ),
              key: 'ids',
              width: 240,
              render: (_, r) => (
                <IdColumnPicker dataset={dataset} field={r.field} binding={r.binding} store={store} version={version} onSaved={() => (onChanged ?? reload)()} />
              ),
            },
            {
              title: 'Values',
              key: 'values',
              render: (_, r) => <FieldValues dataset={dataset} field={r.field} binding={r.binding} />,
            },
          ]}
        />
      </Card>

      <Collapse
        size="small"
        style={{ background: '#fff' }}
        items={[
          {
            key: 'others',
            label: harvested ? `Other columns · ${others.length}` : 'Other columns',
            styles: { body: { padding: 0 } },
            children: (
              <div data-testid="other-columns">
                {harvested ? (
                  <>
                    <Space wrap style={{ padding: '8px 12px', width: '100%', justifyContent: 'space-between' }}>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {`Columns no field reads from · showing ${shownOthers.length} of ${others.length}`}
                      </Text>
                      <Space wrap>
                        <Checkbox checked={categoricalOnly} onChange={(e) => setCategoricalOnly(e.target.checked)} aria-label="Categorical only">
                          Categorical only
                        </Checkbox>
                        <Input.Search placeholder="Search columns" allowClear size="small" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 200 }} />
                      </Space>
                    </Space>
                    <Table<ObsColumn>
                      size="small"
                      rowKey="name"
                      dataSource={shownOthers}
                      pagination={{ pageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
                      columns={[
                        { title: 'Column', key: 'name', width: 220, render: (_, c) => <Text code>{c.name}</Text> },
                        { title: 'Type', key: 'dtype', width: 110, render: (_, c) => <Text type="secondary">{c.dtype}</Text> },
                        { title: 'Values', key: 'values', render: (_, c) => <Values values={c.values} /> },
                      ]}
                    />
                  </>
                ) : (
                  <p style={{ margin: 12 }}>Not harvested yet</p>
                )}
              </div>
            ),
          },
        ]}
      />
    </Space>
  )
}
