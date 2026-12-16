import { useState } from 'react'
import { Button, Modal, Tooltip, message } from 'antd'
import { driftLines } from './driftLines'
import type { StageInfo } from './storeStage'
import { activateStore, preflightStore, type AdminStore } from './storesApi'

interface Props {
  slug: string
  store: AdminStore
  /** The store's stage: a Draft's confirm lists what is not ready. */
  info: StageInfo
  /** The live store's version, for the confirm. */
  liveVersion?: number
  onActivated: () => void
}

/** Make live, with a confirm that says what changes, shown while a store that isn't live is selected. */
export default function InactiveStoreActions({ slug, store, info, liveVersion, onActivated }: Props) {
  const [busy, setBusy] = useState(false)
  const [warnings, setWarnings] = useState<string[] | null>(null)
  const problems = store.explorable_problems
  const v = `v${store.version}`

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
        title={`Make ${v} live?`}
        okText="Make live"
        confirmLoading={busy}
        onOk={confirm}
        onCancel={() => setWarnings(null)}
      >
        <p>{liveVersion != null ? `Visitors will see ${v} instead of v${liveVersion}.` : `Visitors will see ${v}.`}</p>
        {info.stage === 'draft' && info.notReady.length > 0 && (
          <>
            <p style={{ marginBottom: 4 }}>Not ready yet:</p>
            <ul>
              {info.notReady.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </>
        )}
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
