import { useState, type ReactNode } from 'react'
import { Modal, message } from 'antd'
import { driftLines } from './driftLines'
import { activateStore, preflightStore, type AdminStore } from './storesApi'

interface Options {
  slug: string
  store: AdminStore
  /** Warnings worked out on the page (filters with no source), listed first in the confirm. */
  checks: string[]
  /** The live version's number, for the confirm. */
  liveVersion?: number
  onActivated: () => void
}

/**
 * Make live for a version that isn't live: `start` runs the preflight and opens a confirm that
 * says what changes; render `dialog` once. `blocked` lists why it can't be made live.
 */
export function useMakeLive({ slug, store, checks, liveVersion, onActivated }: Options): {
  start: () => Promise<void>
  busy: boolean
  blocked: string[]
  dialog: ReactNode
} {
  const [busy, setBusy] = useState(false)
  const [warnings, setWarnings] = useState<string[] | null>(null)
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

  const dialog = (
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
  )
  return { start, busy, blocked: store.explorable_problems, dialog }
}
