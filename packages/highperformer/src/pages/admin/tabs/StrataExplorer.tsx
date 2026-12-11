import { useMemo, useState } from 'react'
import { Card, Select, Space, Table, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { WARN, plural } from '../statusIcons'
import { SMALL_GROUP, buildStrataTree, orderAxes, type StrataNode } from '../strataTree'

const { Text } = Typography

interface Props {
  /** The grouping (atomic) table's axes, in build order. */
  axes: string[]
  /** Its group labels and cell counts; null while loading. */
  counts: { stratumKeys: string[][]; nCells: ArrayLike<number> } | null
}

/**
 * Drill down through the grouping table: one column per level, cell counts
 * summed from the atomic rows (no gene data read). Flags groups too small to
 * trust.
 */
export default function StrataExplorer({ axes, counts }: Props) {
  const [first, setFirst] = useState(axes[0])
  const order = useMemo(() => orderAxes(axes, first), [axes, first])
  const tree = useMemo(
    () => (counts ? buildStrataTree(axes, counts.stratumKeys, counts.nCells, order) : []),
    [axes, counts, order],
  )

  const columns: ColumnsType<StrataNode> = [
    {
      title: order.join(' → '),
      key: 'label',
      render: (_, n) => (
        <span>
          {n.label} <Text type="secondary" style={{ fontSize: 12 }}>{n.axis}</Text>
        </span>
      ),
    },
    { title: 'Cells', dataIndex: 'cells', width: 110, align: 'right', render: (v: number) => v.toLocaleString() },
    {
      title: 'Groups',
      dataIndex: 'groups',
      width: 90,
      align: 'right',
      render: (v: number, n) => (n.children ? v : null),
    },
    {
      title: 'Small groups',
      dataIndex: 'small',
      width: 150,
      render: (v: number, n) =>
        v === 0 ? null : n.children ? (
          <Text style={{ color: WARN }}>⚠ {v} under {SMALL_GROUP} cells</Text>
        ) : (
          <Text style={{ color: WARN }}>⚠ under {SMALL_GROUP} cells</Text>
        ),
    },
  ]

  return (
    <Card
      size="small"
      title="Explore the grouping"
      extra={
        <Space size={6}>
          <Text type="secondary" style={{ fontSize: 12 }}>Start with</Text>
          <Select
            size="small"
            aria-label="Start with"
            value={first}
            onChange={setFirst}
            options={axes.map((a) => ({ value: a, label: a }))}
            style={{ minWidth: 160 }}
          />
        </Space>
      }
      styles={{ body: { padding: 0 } }}
    >
      <div style={{ padding: '8px 12px' }}>
        <Text type="secondary" style={{ fontSize: 12 }}>
          {`Each level splits the cells by the next grouping column. ${plural(tree.length, 'top-level group')}; groups under ${SMALL_GROUP} cells give unreliable averages.`}
        </Text>
      </div>
      <div data-testid="strata-explorer">
        <Table<StrataNode>
          size="small"
          rowKey="key"
          loading={counts == null}
          dataSource={tree}
          columns={columns}
          pagination={{ pageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
          indentSize={16}
          expandable={{ expandRowByClick: false }}
        />
      </div>
    </Card>
  )
}
