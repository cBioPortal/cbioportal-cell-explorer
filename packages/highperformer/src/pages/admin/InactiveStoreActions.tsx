import { useState } from 'react'
import { Button, Modal, Tooltip, message } from 'antd'
import { driftLines } from './driftLines'
import { activateStore, preflightStore, type AdminStore } from './storesApi'

interface Props {
  slug: string
  store: AdminStore
  /** Warnings worked out on the page (filters with no source), listed first in the confirm. */
  checks: string[]
  /** The live store's version, for the confirm. */
  liveVersion?: number
  onActivated: () => void
}

/** Make live, with a confirm that says what changes, shown while a store that isn't live is selected. */
export default function InactiveStoreActions({ slug, store, checks, liveVersion, onActivated }: Props) {
  const [busy, setBusy] = useState(false)
  const [warnings, setWarnings] = useState<string[] | null>(null)
  const problems = store.explorable_problems
  const v = `version ${store.version}`

  const start = async () => {
    setBusy(true)
    const r = await preflightStore(slug, store.id)
    setBusy(false)
    if ('error' in r) message.error(r.error)
    else setWarnings([...checks, ...r.data.warnings, ...driftLines(r.data.drift)])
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
    <>
      <Tooltip title={problems.length ? problems.join('; ') : undefined}>
        <span>
          <Button size="small" type="primary" disabled={problems.length > 0} loading={busy} onClick={start}>
            Make live
          </Button>
        </span>
      </Tooltip>
      <Modal
        open={warnings != null}
        title={`Make version ${store.version} live?`}
        okText="Make live"
        confirmLoading={busy}
        onOk={confirm}
        onCancel={() => setWarnings(null)}
      >
        <p>{liveVersion != null ? `Visitors will be shown ${v} instead of version ${liveVersion}.` : `Visitors will be shown ${v}.`}</p>
        {warnings && warnings.length > 0 && (
          <ul>
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  )
}
