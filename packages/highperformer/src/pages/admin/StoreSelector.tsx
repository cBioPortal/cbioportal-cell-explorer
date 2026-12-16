import { Select } from 'antd'
import { storeLabel, type StageInfo } from './storeStage'
import type { AdminStore } from './storesApi'

interface Props {
  stores: AdminStore[]
  /** Each store's stage, by id. */
  stages: Record<string, StageInfo>
  selectedId: string
  onSelect: (storeId: string) => void
}

/** Picks which version of a dataset the admin page shows. */
export default function StoreSelector({ stores, stages, selectedId, onSelect }: Props) {
  return (
    <Select
      aria-label="Version"
      size="small"
      style={{ minWidth: 200, maxWidth: 320 }}
      popupMatchSelectWidth={false}
      value={selectedId}
      onChange={(id) => onSelect(id)}
      options={stores.map((s) => ({ value: s.id, label: storeLabel(s, stages[s.id]?.stage ?? (s.is_active ? 'live' : 'draft')), title: s.path }))}
    />
  )
}
