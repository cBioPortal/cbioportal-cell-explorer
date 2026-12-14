import { Select } from 'antd'
import type { AdminStore } from './storesApi'

interface Props {
  stores: AdminStore[]
  selectedId: string
  onSelect: (storeId: string) => void
}

/** A store's short name: its label, else the last segment of its path. */
export const storeShortName = (s: Pick<AdminStore, 'label' | 'path'>) =>
  s.label ?? s.path.split('/').filter(Boolean).pop() ?? s.path

const storeName = (s: AdminStore) => `${storeShortName(s)} (${s.is_active ? 'active' : 'inactive'})`

/** Picks which of a dataset's stores the admin page shows. */
export default function StoreSelector({ stores, selectedId, onSelect }: Props) {
  return (
    <Select
      aria-label="Store"
      size="small"
      style={{ minWidth: 200, maxWidth: 320 }}
      popupMatchSelectWidth={false}
      value={selectedId}
      onChange={(id) => onSelect(id)}
      options={stores.map((s) => ({ value: s.id, label: storeName(s), title: s.path }))}
    />
  )
}
