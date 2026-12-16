import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { EditOutlined } from '@ant-design/icons'
import { Alert, Button, Input, Modal, Segmented, Select, Space, Switch, Typography, message } from 'antd'
import { roleHref } from '../AdminRole'
import { listRoles, type RoleSummary } from '../rolesApi'
import { updateDataset, type DatasetPatch } from '../saveDataset'
import { WARN, plural } from '../statusIcons'
import type { AdminDataset } from '../types'
import { useAdminContext } from '../useAdminData'

const { Text, Paragraph } = Typography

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

export function DefaultViewEditor({ dataset }: { dataset: AdminDataset }) {
  const { saving, save } = useDatasetSave(dataset)
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)
  const view = dataset.default_view as Record<string, unknown> | null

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
    const failure = await save({ default_view: next }, { toastError: false })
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
          void save({ default_view: null })
        }}
        onCancel={() => setClearing(false)}
        destroyOnHidden
      >
        Visitors will see the viewer's defaults for this dataset.
      </Modal>
    </Space>
  )
}

const pencil = { padding: '0 4px', height: 'auto' } as const

/** The dataset's title with an edit button; edits the full stored name (the title may be shortened). */
export function NameEditor({ dataset, children }: { dataset: AdminDataset; children: ReactNode }) {
  const { saving, save } = useDatasetSave(dataset)
  const [draft, setDraft] = useState<string | null>(null)

  if (draft == null) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
        {children}
        <Button type="text" size="small" style={pencil} icon={<EditOutlined />} disabled={saving} onClick={() => setDraft(dataset.name)} aria-label="Edit name" />
      </div>
    )
  }

  const name = draft.trim()
  const submit = async () => {
    if ((await save({ name })) == null) setDraft(null)
  }
  return (
    <Space wrap>
      <Input aria-label="Dataset name" value={draft} onChange={(e) => setDraft(e.target.value)} onPressEnter={() => name && !saving && submit()} style={{ width: 480, maxWidth: '100%' }} autoFocus />
      <Button type="primary" size="small" loading={saving} disabled={!name} onClick={submit} aria-label="Save name">
        Save
      </Button>
      <Button size="small" disabled={saving} onClick={() => setDraft(null)}>
        Cancel
      </Button>
    </Space>
  )
}

/** The dataset's description with an edit button; empty saves as no description. */
export function DescriptionEditor({ dataset }: { dataset: AdminDataset }) {
  const { saving, save } = useDatasetSave(dataset)
  const [draft, setDraft] = useState<string | null>(null)

  if (draft == null) {
    return dataset.description ? (
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 4 }}>
        <Paragraph type="secondary" ellipsis={{ rows: 2, expandable: true }} style={{ margin: 0 }}>
          {dataset.description}
        </Paragraph>
        <Button type="text" size="small" style={pencil} icon={<EditOutlined />} disabled={saving} onClick={() => setDraft(dataset.description ?? '')} aria-label="Edit description" />
      </div>
    ) : (
      <Button type="link" size="small" style={{ padding: 0 }} disabled={saving} onClick={() => setDraft('')}>
        Add a description
      </Button>
    )
  }

  const submit = async () => {
    const text = draft.trim()
    if ((await save({ description: text === '' ? null : draft })) == null) setDraft(null)
  }
  return (
    <Space orientation="vertical" size={6} style={{ width: '100%' }}>
      <Input.TextArea aria-label="Description" value={draft} onChange={(e) => setDraft(e.target.value)} autoSize={{ minRows: 2, maxRows: 8 }} autoFocus />
      <Space>
        <Button type="primary" size="small" loading={saving} onClick={submit} aria-label="Save description">
          Save
        </Button>
        <Button size="small" disabled={saving} onClick={() => setDraft(null)}>
          Cancel
        </Button>
      </Space>
    </Space>
  )
}
