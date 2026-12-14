import { Select } from 'antd'
import type { AdminStore } from './storesApi'

interface Props {
  stores: AdminStore[]
  selectedId: string
  onSelect: (storeId: string) => void
}

const storeName = (s: AdminStore) => `${s.label ?? s.path} (${s.is_active ? 'active' : 'inactive'})`

/** Picks which of a dataset's stores the admin page shows. */
export default function StoreSelector({ stores, selectedId, onSelect }: Props) {
  return (
    <Select
      aria-label="Store"
      size="small"
      style={{ minWidth: 200 }}
      value={selectedId}
      onChange={(id) => onSelect(id)}
      options={stores.map((s) => ({ value: s.id, label: storeName(s) }))}
    />
  )
}
