import { useEffect, useState, type ReactNode } from 'react'
import { Button, Card, Input, Select, Space, Tag, Typography, message } from 'antd'
import { clearDescriptor, setDescriptor, type DescriptorName } from './descriptorsApi'
import type { AdminStore } from './storesApi'

const { Text } = Typography
const INDEX = '__var_index__'
const NOT_DETECTED = 'not detected yet — refresh metadata'

const VALUE_TYPES = ['raw_counts', 'log_normalized', 'normalized', 'scaled']
const GENE_ID_TYPES = ['ensembl', 'symbol', 'other']

const ROWS: { name: DescriptorName; label: string }[] = [
  { name: 'x_value_type', label: 'Value type' },
  { name: 'gene_symbol_column', label: 'Gene symbol column' },
  { name: 'gene_id_type', label: 'Gene ID type' },
  { name: 'gene_reference', label: 'Gene reference' },
]

const show = (v: unknown) => (v == null ? 'var index (var_names)' : String(v))

interface Props {
  slug: string
  store: AdminStore
  /** Called with the updated store after a successful change. */
  onChanged: (store: AdminStore) => void
}

function ReferenceInput({ value, disabled, onSave }: { value: string; disabled: boolean; onSave: (v: string) => Promise<boolean> }) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const commit = () => {
    const t = text.trim()
    if (!t) setText(value)
    else if (t !== value) void onSave(t).then((ok) => ok || setText(value))
  }
  return (
    <Input
      size="small"
      style={{ width: 240 }}
      value={text}
      disabled={disabled}
      onChange={(e) => setText(e.target.value)}
      onPressEnter={commit}
      onBlur={commit}
    />
  )
}

export default function DescriptorsCard({ slug, store, onChanged }: Props) {
  const [busy, setBusy] = useState<string | null>(null)
  const d = store.descriptors

  /** True when the change went through; a refusal shows the backend's reason and keeps the stored value. */
  const run = async (name: DescriptorName, action: () => Promise<AdminStore>): Promise<boolean> => {
    setBusy(name)
    try {
      onChanged(await action())
      return true
    } catch (e) {
      message.error((e as Error).message)
      return false
    } finally {
      setBusy(null)
    }
  }
  const save = (name: DescriptorName, value: unknown) => run(name, () => setDescriptor(slug, store.id, name, value))

  if (!d) {
    return (
      <Card size="small" title="Descriptors">
        <Text type="secondary">No metadata for this store — refresh metadata</Text>
      </Card>
    )
  }

  const control = (name: DescriptorName, disabled: boolean): ReactNode => {
    const value = d.effective[name]
    if (name === 'gene_reference') {
      return <ReferenceInput value={String(value)} disabled={disabled} onSave={(v) => save(name, v)} />
    }
    const columns = store.metadata?.var_columns ?? []
    const options =
      name === 'gene_symbol_column'
        ? [{ value: INDEX, label: 'var index (var_names)' }, ...columns.map((c) => ({ value: c, label: c }))]
        : (name === 'x_value_type' ? VALUE_TYPES : GENE_ID_TYPES).map((v) => ({ value: v, label: v }))
    const current = name === 'gene_symbol_column' ? (value == null ? INDEX : String(value)) : String(value)
    return (
      <Select
        size="small"
        style={{ width: 240 }}
        value={current}
        disabled={disabled}
        options={options}
        onChange={(v) => save(name, name === 'gene_symbol_column' && v === INDEX ? null : v)}
      />
    )
  }

  const data = ROWS.map(({ name, label }) => ({
    key: name,
    name,
    label,
    overridden: name in d.overrides,
    detected: d.detected ? show(d.detected[name]) : null,
  }))

  return (
    <Card size="small" title="Descriptors">
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <tbody>
          {data.map((r) => (
            <tr key={r.key}>
              <th scope="row" style={{ textAlign: 'left', fontWeight: 400, padding: '4px 8px 4px 0', whiteSpace: 'nowrap' }}>
                {r.label}
              </th>
              <td style={{ padding: '4px 8px' }}>
                <Space wrap>
                  {control(r.name, busy === r.name)}
                  {r.overridden && <Tag color="blue">Overridden</Tag>}
                  {r.overridden && (
                    <Button size="small" type="link" disabled={busy === r.name} onClick={() => run(r.name, () => clearDescriptor(slug, store.id, r.name))}>
                      Reset
                    </Button>
                  )}
                </Space>
              </td>
              <td style={{ padding: '4px 0' }}>
                <Text type="secondary">{r.detected == null ? NOT_DETECTED : `detected: ${r.detected}`}</Text>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}
