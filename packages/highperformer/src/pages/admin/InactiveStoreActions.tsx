import { useState } from 'react'
import { Button, Modal, Space, Tooltip, message } from 'antd'
import { ExportOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { driftLines } from './driftLines'
import { activateStore, preflightStore, type AdminStore } from './storesApi'

/** Preview and Activate, shown while an inactive store is selected. */
export default function InactiveStoreActions({ slug, store, onActivated }: { slug: string; store: AdminStore; onActivated: () => void }) {
  const [busy, setBusy] = useState(false)
  const [warnings, setWarnings] = useState<string[] | null>(null)
  const problems = store.explorable_problems

  const start = async () => {
    setBusy(true)
    const r = await preflightStore(slug, store.id)
    setBusy(false)
    if ('error' in r) message.error(r.error)
    else setWarnings([...r.data.warnings, ...driftLines(r.data.drift)])
  }
  const confirm = async () => {
    setBusy(true)
    const r = await activateStore(slug, store.id)
    setBusy(false)
    setWarnings(null)
    if ('error' in r) message.error(r.problems?.length ? `${r.error}: ${r.problems.join('; ')}` : r.error)
    else onActivated()
  }

  return (
    <Space size={8}>
      <Link to={`/view?dataset=${encodeURIComponent(slug)}&store=${encodeURIComponent(store.id)}`} target="_blank">
        <span>Preview</span> <ExportOutlined />
      </Link>
      <Tooltip title={problems.length ? problems.join('; ') : undefined}>
        <span>
          <Button size="small" type="primary" disabled={problems.length > 0} loading={busy} onClick={start}>
            Activate
          </Button>
        </span>
      </Tooltip>
      <Modal
        open={warnings != null}
        title="Activate this store?"
        okText="Activate"
        confirmLoading={busy}
        onOk={confirm}
        onCancel={() => setWarnings(null)}
      >
        <p>Visitors will see this store.</p>
        {warnings && warnings.length > 0 && (
          <ul>
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </Modal>
    </Space>
  )
}
