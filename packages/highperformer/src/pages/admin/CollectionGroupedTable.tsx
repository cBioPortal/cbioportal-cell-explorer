import { Table, Typography } from 'antd'
import type { ColumnsType, TableProps } from 'antd/es/table'
import { useState, type ReactNode } from 'react'
import { plural } from './statusIcons'
import type { AdminDataset } from './types'

const { Text } = Typography

/** One collection's items, already grouped and ordered by the caller. */
export interface ItemGroup<T> {
  /** Collection id, or null for items in no collection. */
  id: string | null
  /** Collection name, or null for items in no collection. */
  name: string | null
  items: T[]
}

/** A table row: a collection heading, or an item under one (with its group, for display names). */
export type GroupedRow<T, G extends ItemGroup<T> = ItemGroup<T>> =
  | { kind: 'heading'; key: string; group: G }
  | { kind: 'item'; key: string; item: T; group: G }

// antd nests rows through `children`; callers never see it in their column types.
type TreeRow<T, G extends ItemGroup<T>> = GroupedRow<T, G> & { children?: TreeRow<T, G>[] }

interface Props<T, G extends ItemGroup<T>> {
  groups: G[]
  /** The first column shows the heading on heading rows; other columns render heading rows themselves. */
  columns: ColumnsType<GroupedRow<T, G>>
  /** Heading content; defaults to "<name or No collection> · N datasets". */
  heading?: (group: G) => ReactNode
  loading?: boolean
  tableLayout?: TableProps['tableLayout']
  emptyText?: ReactNode
}

function defaultHeading(group: ItemGroup<unknown>) {
  return (
    <Text strong data-testid="collection-heading">
      {`${group.name ?? 'No collection'} · ${plural(group.items.length, 'dataset')}`}
    </Text>
  )
}

/**
 * Datasets under foldable collection headings: every collection starts open,
 * and clicking anywhere on a heading row folds or unfolds it.
 */
export default function CollectionGroupedTable<
  T extends { dataset: AdminDataset },
  G extends ItemGroup<T> = ItemGroup<T>,
>({ groups, columns, heading = defaultHeading, loading, tableLayout, emptyText }: Props<T, G>) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const rows: TreeRow<T, G>[] = groups.map((group) => ({
    key: `heading:${group.id ?? 'none'}`,
    kind: 'heading',
    group,
    children: group.items.map((item) => ({ key: item.dataset.id, kind: 'item', item, group })),
  }))
  const expandedRowKeys = rows.map((r) => r.key).filter((k) => !collapsed.has(k))

  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const [first, ...rest] = columns
  const withHeading: ColumnsType<TreeRow<T, G>> = first
    ? [
        {
          ...first,
          render: (value, r, index) =>
            r.kind === 'heading' ? heading(r.group) : first.render?.(value, r, index),
        },
        ...rest,
      ]
    : []

  return (
    <Table<TreeRow<T, G>>
      rowKey="key"
      size="small"
      pagination={false}
      tableLayout={tableLayout}
      loading={loading}
      columns={withHeading}
      dataSource={rows}
      indentSize={12}
      // Heading rows fold from anywhere on the row; item rows have no
      // children, so a click there only reaches the row's own content.
      expandable={{ expandedRowKeys, expandRowByClick: true, onExpand: (_, r) => toggle(r.key) }}
      onRow={(r) => (r.kind === 'heading' ? { style: { background: '#fafafa', cursor: 'pointer' } } : {})}
      locale={emptyText === undefined ? undefined : { emptyText }}
    />
  )
}
