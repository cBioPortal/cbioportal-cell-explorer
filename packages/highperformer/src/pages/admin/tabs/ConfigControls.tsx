import { Fragment, useEffect, useState } from 'react'
import { versionName } from '../versions'
import { Link } from 'react-router-dom'
import { Alert, Button, Input, Modal, Segmented, Select, Space, Switch, Typography, message } from 'antd'
import { roleHref } from '../AdminRole'
import { listRoles, type RoleSummary } from '../rolesApi'
import { saveStoreView } from '../storesApi'
import { updateDataset, type DatasetPatch } from '../saveDataset'
import { WARN, plural } from '../statusIcons'
import type { AdminDataset } from '../types'
import { useAdminContext } from '../useAdminData'

const { Text } = Typography

/**
 * Editable dataset settings on the admin Overview tab. Each save sends only
 * the changed field, shares the per-dataset save lock with the filter picker,
 * and replaces the dataset with the server's response.
 */
export function useDatasetSave(dataset: AdminDataset) {
  const { replaceDataset, saving: savingSlugs, setSaving } = useAdminContext()
  const saving = savingSlugs.has(dataset.slug)

  const save = async (patch: DatasetPatch, { toastError = true } = {}): Promise<string | null> => {
    setSaving(dataset.slug, true)
    try {
      replaceDataset(await updateDataset(dataset.slug, patch))
      message.success('Saved · live for visitors on next page load')
      return null
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e)
      if (toastError) message.error(text)
      return text
    } finally {
      setSaving(dataset.slug, false)
    }
  }
  return { saving, save }
}

type SwitchField = 'chat_enabled' | 'anonymous_chat' | 'mcp_enabled'

function anonymousNote(d: AdminDataset): string | null {
  if (!d.anonymous_chat) return null
  const reasons = [!d.chat_enabled && 'chat is off', !d.is_public && 'the dataset is private'].filter(Boolean)
  return reasons.length ? `No effect while ${reasons.join(' and ')}.` : null
}

export function ConfigSwitch({ dataset, field, label }: { dataset: AdminDataset; field: SwitchField; label: string }) {
  const { saving, save } = useDatasetSave(dataset)
  const [confirming, setConfirming] = useState(false)
  const on = dataset[field]

  const change = (next: boolean) => {
    if (field === 'anonymous_chat' && next) setConfirming(true)
    else void save({ [field]: next })
  }
  const note = field === 'anonymous_chat' ? anonymousNote(dataset) : null

  return (
    <div>
      <Switch checked={on} disabled={saving} loading={saving} onChange={change} aria-label={label} />
      {note && (
        <div>
          <Text style={{ color: WARN, fontSize: 12 }}>{note}</Text>
        </div>
      )}
      <Modal
        open={confirming}
        title="Allow anonymous chat?"
        okText="Allow anonymous chat"
        onOk={() => {
          setConfirming(false)
          void save({ anonymous_chat: true })
        }}
        onCancel={() => setConfirming(false)}
        destroyOnHidden
      >
        Signed-out visitors will be able to chat on this dataset. Every message costs LLM usage.
      </Modal>
    </div>
  )
}

const sameRoles = (a: string[], b: string[]) => a.length === b.length && a.every((r, i) => r === b[i])

/** Public switch plus, while private, the roles that may open the dataset (any one of them). */
export function AccessEditor({ dataset }: { dataset: AdminDataset }) {
  const { saving, save } = useDatasetSave(dataset)
  const [confirming, setConfirming] = useState<'public' | 'private' | null>(null)
  const [known, setKnown] = useState<RoleSummary[]>([])
  const [loadError, setLoadError] = useState(false)
  const [draft, setDraft] = useState<string[] | null>(null)
  const stored = dataset.required_roles
  const roles = draft ?? stored

  useEffect(() => {
    let live = true
    listRoles().then(
      (rs) => live && setKnown(rs),
      () => live && setLoadError(true),
    )
    return () => {
      live = false
    }
  }, [])

  // Roles the dataset names that are not in the table stay selectable; a typed name adds one.
  const held = new Map(known.map((r) => [r.name, r.user_count]))
  // Derived only: a role with no holders, or a typed name not (yet) in the roles table.
  const unheld = (r: string) => held.get(r) === 0 || (!held.has(r) && known.length > 0)
  const holders = (r: string) => (unheld(r) ? 'nobody holds this yet' : held.get(r) != null ? plural(held.get(r)!, 'user') : null)
  const options = [...new Set([...known.map((r) => r.name), ...stored, ...roles])].map((r) => ({ value: r, label: r }))

  // Unsaved role edits don't survive a Public/Private change.
  const togglePublic = (next: boolean) => {
    setDraft(null)
    if (next) setConfirming('public')
    else if (stored.length === 0) setConfirming('private')
    else void save({ is_public: false })
  }
  const confirm = () => {
    const isPublic = confirming === 'public'
    setConfirming(null)
    void save({ is_public: isPublic })
  }

  return (
    <Space orientation="vertical" size={6} style={{ width: '100%' }}>
      <Space>
        <Switch
          checked={dataset.is_public}
          disabled={saving}
          loading={saving}
          aria-label="Public"
          onChange={togglePublic}
        />
        <Text>{dataset.is_public ? 'Public' : 'Private'}</Text>
      </Space>
      {!dataset.is_public && (
        <>
          <Select
            mode="tags"
            aria-label="Allowed roles"
            placeholder="Allowed roles (type a name to add one)"
            tokenSeparators={[',']}
            optionRender={(o) => (unheld(String(o.value)) ? `${o.value} · nobody holds this yet` : String(o.value))}
            value={roles}
            options={options}
            onChange={setDraft}
            disabled={saving}
            style={{ width: '100%', minWidth: 240 }}
          />
          {loadError && (
            <Text type="danger" style={{ fontSize: 12 }}>
              Could not load roles; showing only the roles already set.
            </Text>
          )}
          {stored.length === 0 ? (
            <Text type="secondary">Only admins can open this dataset.</Text>
          ) : (
            <Text type="secondary">
              <span>Admins, and anyone holding:</span>{' '}
              {stored.map((r, i) => (
                <Fragment key={r}>
                  {i > 0 && ', '}
                  <Link to={roleHref(r)}>{holders(r) ? `${r} (${holders(r)})` : r}</Link>
                </Fragment>
              ))}
            </Text>
          )}
          <Space>
            <Button
              type="primary"
              size="small"
              aria-label="Save roles"
              loading={saving}
              disabled={draft == null || sameRoles(draft, stored)}
              onClick={async () => {
                if (draft && (await save({ required_roles: draft })) == null) setDraft(null)
              }}
            >
              Save
            </Button>
            {draft != null && (
              <Button size="small" disabled={saving} onClick={() => setDraft(null)}>
                Cancel
              </Button>
            )}
          </Space>
        </>
      )}
      <Modal
        open={confirming != null}
        title={confirming === 'private' ? 'Make this dataset admins-only?' : 'Make this dataset public?'}
        okText={confirming === 'private' ? 'Make private' : 'Make public'}
        onOk={confirm}
        onCancel={() => setConfirming(null)}
        destroyOnHidden
      >
        {confirming === 'private'
          ? `${dataset.name} has no allowed roles, so only admins will be able to open it until you add some.`
          : `Anyone, signed in or not, will be able to open ${dataset.name}.`}
      </Modal>
    </Space>
  )
}

/** Primary data, or derived from other datasets in the catalogue (the parents). */
export function PrimaryEditor({ dataset }: { dataset: AdminDataset }) {
  // Remount when the stored lineage changes so the local draft re-syncs.
  return <PrimaryEditorBody key={`${dataset.primary_status}:${(dataset.derived_from ?? []).join(',')}`} dataset={dataset} />
}

function PrimaryEditorBody({ dataset }: { dataset: AdminDataset }) {
  const { datasets } = useAdminContext()
  const { saving, save } = useDatasetSave(dataset)
  const storedStatus = dataset.primary_status === 'derived' ? 'derived' : 'primary'
  const stored = dataset.derived_from ?? []
  const [status, setStatus] = useState<'primary' | 'derived'>(storedStatus)
  const [parents, setParents] = useState<string[]>(stored)
  const [error, setError] = useState<string | null>(null)
  const options = datasets.filter((d) => d.slug !== dataset.slug).map((d) => ({ value: d.slug, label: d.name }))
  const dirty = status === 'derived' && (storedStatus !== 'derived' || !sameRoles([...parents].sort(), [...stored].sort()))

  const choose = async (next: 'primary' | 'derived') => {
    setStatus(next)
    setError(null)
    if (next === 'primary' && storedStatus === 'derived') {
      const failure = await save({ primary_status: 'primary', derived_from: [] }, { toastError: false })
      if (failure != null) {
        setError(failure)
        setStatus('derived')
      }
    }
  }
  const submit = async () => {
    const failure = await save({ primary_status: 'derived', derived_from: parents }, { toastError: false })
    setError(failure)
  }

  return (
    <Space orientation="vertical" size={6} style={{ width: '100%' }}>
      <Segmented
        aria-label="Primary data"
        value={status}
        disabled={saving}
        options={[{ value: 'primary', label: 'Primary' }, { value: 'derived', label: 'Derived' }]}
        onChange={(v) => void choose(v as 'primary' | 'derived')}
      />
      {status === 'derived' && (
        <>
          <Select
            mode="multiple"
            aria-label="Derived from"
            placeholder="Derived from"
            optionFilterProp="label"
            value={parents}
            options={options}
            onChange={setParents}
            disabled={saving}
            style={{ width: '100%', minWidth: 240 }}
          />
          <Space>
            <Button type="primary" size="small" aria-label="Save lineage" loading={saving} disabled={!dirty} onClick={submit}>
              Save
            </Button>
          </Space>
        </>
      )}
      {error && <Alert type="error" showIcon title={error} />}
    </Space>
  )
}

export function AddendumEditor({ dataset }: { dataset: AdminDataset }) {
  const { saving, save } = useDatasetSave(dataset)
  const [draft, setDraft] = useState<string | null>(null)

  if (draft == null) {
    return (
      <Space orientation="vertical" size={4} style={{ width: '100%' }}>
        {dataset.prompt_addendum ? (
          <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{dataset.prompt_addendum}</pre>
        ) : (
          <Text type="secondary">None</Text>
        )}
        <Button size="small" disabled={saving} onClick={() => setDraft(dataset.prompt_addendum ?? '')} aria-label="Edit addendum">
          Edit
        </Button>
      </Space>
    )
  }

  const submit = async () => {
    const text = draft.trim()
    const error = await save({ prompt_addendum: text === '' ? null : draft })
    if (error == null) setDraft(null)
  }

  return (
    <Space orientation="vertical" size={6} style={{ width: '100%' }}>
      <Input.TextArea
        aria-label="Prompt addendum"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        autoSize={{ minRows: 3, maxRows: 12 }}
        placeholder="Extra instructions added to the chat agent's prompt for this dataset"
      />
      <Space>
        <Button type="primary" size="small" loading={saving} onClick={submit} aria-label="Save addendum">
          Save
        </Button>
        <Button size="small" disabled={saving} onClick={() => setDraft(null)}>
          Cancel
        </Button>
      </Space>
    </Space>
  )
}

/** The default-view keys the viewer applies today (backend V1_ALLOWED_KEYS). */
const DEFAULT_VIEW_KEYS = [
  'colorBy',
  'gene',
  'category',
  'colorScaleName',
  'highlightedCategories',
  'showCategoryLabels',
  'categoryLabelsObsColumn',
  'pointSize',
  'opacity',
]

type Parsed = { ok: true; value: Record<string, unknown> } | { ok: false; error: string }

function parseView(text: string): Parsed {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (e) {
    return { ok: false, error: `Not valid JSON: ${e instanceof Error ? e.message : String(e)}` }
  }
  if (value == null || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, error: 'The default view must be a JSON object.' }
  }
  return { ok: true, value: value as Record<string, unknown> }
}

/** The default view as the store being shown has it; on a store that isn't live (`store`), edits save to that store only. */
export function DefaultViewEditor({
  dataset,
  store,
  version,
  onChanged,
}: {
  dataset: AdminDataset
  store?: string
  /** The store's version, for the messages; with `store`. */
  version?: number
  onChanged?: () => Promise<void>
}) {
  const { saving, save } = useDatasetSave(dataset)
  const { setSaving } = useAdminContext()
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)
  const view = dataset.default_view as Record<string, unknown> | null

  /** Resolves null when saved, else the error (also toasted unless `toastError` is false). */
  const saveView = async (next: Record<string, unknown> | null, { toastError = true } = {}): Promise<string | null> => {
    if (!store) return save({ default_view: next }, { toastError })
    const text = (e: unknown) => (e instanceof Error ? e.message : String(e))
    setSaving(dataset.slug, true)
    try {
      // A network failure reads like an HTTP one.
      const r = await saveStoreView(dataset.slug, store, next).catch((e: unknown) => ({ error: text(e) }))
      if ('error' in r) {
        if (toastError) message.error(r.error)
        return r.error
      }
      message.success(`Saved to ${versionName(version)}`)
      try {
        await onChanged?.()
      } catch (e) {
        message.warning(`Saved, but reloading failed: ${text(e)}`)
      }
      return null
    } finally {
      setSaving(dataset.slug, false)
    }
  }

  const open = () => {
    setError(null)
    setDraft(JSON.stringify(view ?? {}, null, 2))
  }

  const submit = async () => {
    if (draft == null) return
    const parsed = parseView(draft)
    if (!parsed.ok) return setError(parsed.error)
    setError(null)
    // An empty object means "no default"; store null so the admin view says so.
    const next = Object.keys(parsed.value).length === 0 ? null : parsed.value
    const failure = await saveView(next, { toastError: false })
    if (failure == null) setDraft(null)
    else setError(failure)
  }

  const format = () => {
    if (draft == null) return
    const parsed = parseView(draft)
    if (parsed.ok) {
      setError(null)
      setDraft(JSON.stringify(parsed.value, null, 2))
    } else setError(parsed.error)
  }

  const actions = (
    <Space>
      <Button size="small" disabled={saving} onClick={open} aria-label="Edit JSON">
        Edit JSON
      </Button>
      {view != null && (
        <Button size="small" danger disabled={saving} onClick={() => setClearing(true)}>
          Clear
        </Button>
      )}
    </Space>
  )

  return (
    <Space orientation="vertical" size={8} style={{ width: '100%' }}>
      {draft == null ? (
        actions
      ) : (
        <>
          <Input.TextArea
            aria-label="Default view JSON"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoSize={{ minRows: 6, maxRows: 20 }}
            style={{ fontFamily: 'monospace', fontSize: 12 }}
            spellCheck={false}
          />
          <Text type="secondary" style={{ fontSize: 12 }}>
            Allowed keys: {DEFAULT_VIEW_KEYS.join(', ')}
          </Text>
          {error && <Alert type="error" showIcon title={error} />}
          <Space>
            <Button type="primary" size="small" loading={saving} onClick={submit} aria-label="Save JSON">
              Save
            </Button>
            <Button size="small" disabled={saving} onClick={format}>
              Format
            </Button>
            <Button size="small" disabled={saving} onClick={() => { setDraft(null); setError(null) }}>
              Cancel
            </Button>
          </Space>
        </>
      )}
      <Modal
        open={clearing}
        title="Clear the default view?"
        okText="Clear default view"
        okButtonProps={{ danger: true }}
        onOk={() => {
          setClearing(false)
          void saveView(null)
        }}
        onCancel={() => setClearing(false)}
        destroyOnHidden
      >
        {store ? `${versionName(version).replace(/^./, (c) => c.toUpperCase())} will open with the viewer's defaults.` : "Visitors will see the viewer's defaults for this dataset."}
      </Modal>
    </Space>
  )
}


