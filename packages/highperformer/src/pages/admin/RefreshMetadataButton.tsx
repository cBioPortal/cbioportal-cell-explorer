import { useState } from 'react'
import { ReloadOutlined } from '@ant-design/icons'
import { Button, message } from 'antd'
import { refreshMetadata } from './saveDataset'
import type { AdminDataset } from './types'
import { useAdminContext } from './useAdminData'

/** Re-reads the dataset's summary (cells, columns, strata…) from its store and shows the result in place. */
export default function RefreshMetadataButton({ dataset, size = 'small', onRefreshed }: { dataset: AdminDataset; size?: 'small' | 'middle'; onRefreshed?: () => void }) {
  const { replaceDataset } = useAdminContext()
  const [busy, setBusy] = useState(false)

  const refresh = async () => {
    setBusy(true)
    try {
      replaceDataset(await refreshMetadata(dataset.slug))
      onRefreshed?.()
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button size={size} icon={<ReloadOutlined />} loading={busy} onClick={refresh}>
      Refresh metadata
    </Button>
  )
}
