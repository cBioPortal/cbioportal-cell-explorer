import { Select, Tag } from 'antd'
import { storeLabel } from './versions'
import type { AdminStore } from './storesApi'

interface Props {
  stores: AdminStore[]
  selectedId: string
  onSelect: (storeId: string) => void
}

/** Picks which version of a dataset the admin page shows: number and name, the live one tagged. */
export default function StoreSelector({ stores, selectedId, onSelect }: Props) {
  return (
    <Select
      aria-label="Version"
      size="small"
      style={{ minWidth: 200, maxWidth: 360 }}
      popupMatchSelectWidth={false}
      value={selectedId}
      onChange={(id) => onSelect(id)}
      optionLabelProp="short"
      options={stores.map((s) => ({
        value: s.id,
        title: s.path,
        short: storeLabel(s),
        label: (
          <span>
            {storeLabel(s)}
            {s.is_active && (
              <Tag color="green" style={{ marginLeft: 6, marginInlineEnd: 0 }}>
                Live
              </Tag>
            )}
          </span>
        ),
      }))}
    />
  )
}
