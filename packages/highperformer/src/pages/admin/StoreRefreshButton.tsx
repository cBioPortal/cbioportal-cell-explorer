import { useState } from 'react'
import { ReloadOutlined } from '@ant-design/icons'
import { Button, message } from 'antd'
import { refreshMetadata } from './saveDataset'
import { refreshStore, type AdminStore } from './storesApi'
import type { AdminDataset } from './types'
import { useAdminContext } from './useAdminData'

/**
 * Re-reads the selected store's summary (cells, columns, strata…). The active
 * store (or no store given) refreshes through the dataset, so the catalogue
 * entry updates too; an inactive store refreshes on its own.
 */
export default function StoreRefreshButton({
  dataset,
  store,
  onRefreshed,
}: {
  dataset: AdminDataset
  store?: Pick<AdminStore, 'id' | 'is_active'>
  onRefreshed?: () => void
}) {
  const { replaceDataset } = useAdminContext()
  const [busy, setBusy] = useState(false)

  const refresh = async () => {
    setBusy(true)
    try {
      if (!store || store.is_active) {
        replaceDataset(await refreshMetadata(dataset.slug))
      } else {
        const r = await refreshStore(dataset.slug, store.id)
        if ('error' in r) throw new Error(r.error)
      }
      onRefreshed?.()
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button size="small" icon={<ReloadOutlined />} loading={busy} onClick={refresh}>
      Refresh metadata
    </Button>
  )
}
