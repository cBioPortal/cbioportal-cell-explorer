import { useState } from 'react'
import { EllipsisOutlined } from '@ant-design/icons'
import { Button, Dropdown, Modal, Tooltip, type MenuProps } from 'antd'
import { useMakeLive } from './useMakeLive'
import type { AdminStore } from './storesApi'

interface Props {
  slug: string
  store: AdminStore
  /** A refresh or delete of this version is running. */
  busy: boolean
  onRefresh: () => void
  onDelete: () => void
  /** Offers Make live on a version that isn't live; absent where the page can't switch versions. */
  makeLive?: { checks: string[]; liveVersion?: number; onActivated: () => void }
}

/** A version's actions in one "⋯" menu: Refresh metadata, and for a version that isn't live, Make live and Delete. */
export default function VersionActions({ slug, store, busy, onRefresh, onDelete, makeLive }: Props) {
  const live = useMakeLive({
    slug,
    store,
    checks: makeLive?.checks ?? [],
    liveVersion: makeLive?.liveVersion,
    onActivated: makeLive?.onActivated ?? (() => {}),
  })
  const [deleting, setDeleting] = useState(false)
  const blocked = live.blocked.join('; ')

  const items: MenuProps['items'] = [
    { key: 'refresh', label: 'Refresh metadata' },
    ...(!store.is_active && makeLive
      ? [
          {
            key: 'live',
            disabled: blocked !== '',
            label: blocked ? (
              <Tooltip title={blocked} placement="left">
                <span>Make live</span>
              </Tooltip>
            ) : (
              'Make live'
            ),
          },
        ]
      : []),
    ...(!store.is_active ? [{ type: 'divider' as const }, { key: 'delete', danger: true, label: 'Delete…' }] : []),
  ]
  const onClick: MenuProps['onClick'] = ({ key }) => {
    if (key === 'refresh') onRefresh()
    else if (key === 'live') void live.start()
    else if (key === 'delete') setDeleting(true)
  }

  return (
    <>
      <Dropdown menu={{ items, onClick }} trigger={['click']}>
        <Button size="small" icon={<EllipsisOutlined />} aria-label={`Actions for version ${store.version}`} loading={busy || live.busy} />
      </Dropdown>
      {live.dialog}
      <Modal
        open={deleting}
        title={`Delete version ${store.version}?`}
        okText="Delete"
        okButtonProps={{ danger: true }}
        onOk={() => {
          setDeleting(false)
          onDelete()
        }}
        onCancel={() => setDeleting(false)}
      >
        Its metadata is removed. The Zarr files are untouched.
      </Modal>
    </>
  )
}
