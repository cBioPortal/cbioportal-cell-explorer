import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccessEditor, AddendumEditor, ConfigSwitch, DefaultViewEditor, PrimaryEditor } from './tabs/ConfigControls'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset } from './types'

const listRoles = vi.hoisted(() => vi.fn())
vi.mock('./rolesApi', () => ({ listRoles: () => listRoles() }))

// Plain-function result, as in FilterPicker.test: avoids an unhandled derived rejection.
const save = vi.hoisted(() => ({ impl: (() => Promise.resolve(undefined)) as () => Promise<unknown> }))
const updateDataset = vi.hoisted(() => vi.fn())
vi.mock('./saveDataset', () => ({
  updateDataset: (...args: unknown[]) => {
    updateDataset(...args)
    return save.impl()
  },
}))

const saveStoreView = vi.hoisted(() => vi.fn())
vi.mock('./storesApi', () => ({ saveStoreView }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)
beforeEach(() => {
  updateDataset.mockReset()
  saveStoreView.mockReset()
  listRoles.mockReset()
  listRoles.mockResolvedValue([{ name: 'reader' }, { name: 'editor' }])
  save.impl = () => Promise.resolve(undefined)
})

function ds(overrides: Partial<AdminDataset> = {}): AdminDataset {
  return {
    id: 'i', slug: 'alpha', is_public: true, chat_enabled: true, anonymous_chat: false, mcp_enabled: false,
    required_roles: [], prompt_addendum: null, default_view: null, bindings: [], metadata: null, ...overrides,
  } as unknown as AdminDataset
}

function renderWith(node: React.ReactNode, saving: Set<string> = new Set(), datasets: unknown[] = []) {
  const replaceDataset = vi.fn()
  const value = {
    status: 'ready', datasets, collections: [], datasources: [], fields: [], filters: [],
    reload: async () => {}, replaceDataset, saving, setSaving: () => {},
  } as unknown as AdminData
  const wrap = (n: React.ReactNode) => (
    <MemoryRouter>
      <AdminDataContext.Provider value={value}>{n}</AdminDataContext.Provider>
    </MemoryRouter>
  )
  const result = render(wrap(node))
  return { replaceDataset, rerender: (n: React.ReactNode) => result.rerender(wrap(n)) }
}

describe('ConfigSwitch', () => {
  it('reflects the stored value', () => {
    renderWith(<ConfigSwitch dataset={ds()} field="chat_enabled" label="Chat" />)
    expect(screen.getByRole('switch', { name: 'Chat' }).getAttribute('aria-checked')).toBe('true')
  })

  it('saves the toggled value and replaces the dataset', async () => {
    const updated = ds({ chat_enabled: false })
    save.impl = () => Promise.resolve(updated)
    const { replaceDataset } = renderWith(<ConfigSwitch dataset={ds()} field="chat_enabled" label="Chat" />)
    fireEvent.click(screen.getByRole('switch', { name: 'Chat' }))
    await waitFor(() => expect(replaceDataset).toHaveBeenCalledWith(updated))
    expect(updateDataset).toHaveBeenCalledWith('alpha', { chat_enabled: false })
  })

  it('asks before turning anonymous chat on, and saves only when confirmed', async () => {
    renderWith(<ConfigSwitch dataset={ds()} field="anonymous_chat" label="Anonymous chat" />)
    fireEvent.click(screen.getByRole('switch', { name: 'Anonymous chat' }))
    expect(await screen.findByText(/Every message costs LLM usage/)).toBeTruthy()
    expect(updateDataset).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Allow anonymous chat' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { anonymous_chat: true }))
  })

  it('does not save when the anonymous chat confirmation is cancelled', async () => {
    renderWith(<ConfigSwitch dataset={ds()} field="anonymous_chat" label="Anonymous chat" />)
    fireEvent.click(screen.getByRole('switch', { name: 'Anonymous chat' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByText(/Every message costs LLM usage/)).toBeNull())
    expect(updateDataset).not.toHaveBeenCalled()
  })

  it('turning anonymous chat off needs no confirmation', async () => {
    renderWith(<ConfigSwitch dataset={ds({ anonymous_chat: true })} field="anonymous_chat" label="Anonymous chat" />)
    fireEvent.click(screen.getByRole('switch', { name: 'Anonymous chat' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { anonymous_chat: false }))
  })

  it('explains when anonymous chat is on but cannot take effect', () => {
    renderWith(
      <ConfigSwitch dataset={ds({ anonymous_chat: true, chat_enabled: false, is_public: false })} field="anonymous_chat" label="Anonymous chat" />,
    )
    expect(screen.getByText('No effect while chat is off and the dataset is private.')).toBeTruthy()
  })

  it('keeps the old value and shows the error when saving fails', async () => {
    save.impl = () => Promise.reject(new Error('nope'))
    const { replaceDataset } = renderWith(<ConfigSwitch dataset={ds()} field="mcp_enabled" label="MCP" />)
    fireEvent.click(screen.getByRole('switch', { name: 'MCP' }))
    expect(await screen.findByText('nope')).toBeTruthy()
    expect(replaceDataset).not.toHaveBeenCalled()
    expect(screen.getByRole('switch', { name: 'MCP' }).getAttribute('aria-checked')).toBe('false')
  })

  it('is disabled while the dataset is saving', () => {
    renderWith(<ConfigSwitch dataset={ds()} field="chat_enabled" label="Chat" />, new Set(['alpha']))
    expect((screen.getByRole('switch', { name: 'Chat' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('AddendumEditor', () => {
  it('shows None, then edits and saves the text', async () => {
    renderWith(<AddendumEditor dataset={ds()} />)
    expect(screen.getByText('None')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Edit addendum' }))
    fireEvent.change(screen.getByLabelText('Prompt addendum'), { target: { value: 'Be terse.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save addendum' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { prompt_addendum: 'Be terse.' }))
  })

  it('saves empty text as cleared', async () => {
    renderWith(<AddendumEditor dataset={ds({ prompt_addendum: 'Old' })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit addendum' }))
    fireEvent.change(screen.getByLabelText('Prompt addendum'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save addendum' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { prompt_addendum: null }))
  })

  it('cancel discards the edit', () => {
    renderWith(<AddendumEditor dataset={ds({ prompt_addendum: 'Old' })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit addendum' }))
    fireEvent.change(screen.getByLabelText('Prompt addendum'), { target: { value: 'New' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Old')).toBeTruthy()
    expect(updateDataset).not.toHaveBeenCalled()
  })
})

describe('DefaultViewEditor', () => {
  const view = { colorBy: 'category', category: 'cell_type' }

  it('lists the allowed keys and opens the current JSON for editing', () => {
    renderWith(<DefaultViewEditor dataset={ds({ default_view: view })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
    const box = screen.getByLabelText('Default view JSON') as HTMLTextAreaElement
    expect(JSON.parse(box.value)).toEqual(view)
    expect(screen.getByText(/categoryLabelsObsColumn/)).toBeTruthy()
  })

  it('rejects invalid JSON without saving', () => {
    renderWith(<DefaultViewEditor dataset={ds()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
    fireEvent.change(screen.getByLabelText('Default view JSON'), { target: { value: '{"colorBy": ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save JSON' }))
    expect(screen.getByText(/^Not valid JSON/)).toBeTruthy()
    expect(updateDataset).not.toHaveBeenCalled()
  })

  it('rejects JSON that is not an object', () => {
    renderWith(<DefaultViewEditor dataset={ds()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
    fireEvent.change(screen.getByLabelText('Default view JSON'), { target: { value: '[1, 2]' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save JSON' }))
    expect(screen.getByText('The default view must be a JSON object.')).toBeTruthy()
    expect(updateDataset).not.toHaveBeenCalled()
  })

  it('saves parsed JSON and shows a server error verbatim', async () => {
    save.impl = () => Promise.reject(new Error('invalid default_view: unknown key foo'))
    renderWith(<DefaultViewEditor dataset={ds()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
    fireEvent.change(screen.getByLabelText('Default view JSON'), { target: { value: '{"foo": 1}' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save JSON' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { default_view: { foo: 1 } }))
    expect(await screen.findAllByText('invalid default_view: unknown key foo')).toHaveLength(1)
  })

  it('saves an empty object as no default view', async () => {
    renderWith(<DefaultViewEditor dataset={ds()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save JSON' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { default_view: null }))
  })

  it('formats the JSON', () => {
    renderWith(<DefaultViewEditor dataset={ds()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
    fireEvent.change(screen.getByLabelText('Default view JSON'), { target: { value: '{"pointSize":3}' } })
    fireEvent.click(screen.getByRole('button', { name: 'Format' }))
    expect((screen.getByLabelText('Default view JSON') as HTMLTextAreaElement).value).toBe('{\n  "pointSize": 3\n}')
  })

  it("on a draft, saves the draft's own view and reloads through the page", async () => {
    saveStoreView.mockResolvedValue({ data: {} })
    const onChanged = vi.fn(async () => {})
    const { replaceDataset } = renderWith(<DefaultViewEditor dataset={ds()} store="draft" version={2} onChanged={onChanged} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
    fireEvent.change(screen.getByLabelText('Default view JSON'), { target: { value: '{"pointSize": 3}' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save JSON' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(saveStoreView).toHaveBeenCalledWith('alpha', 'draft', { pointSize: 3 })
    expect(updateDataset).not.toHaveBeenCalled()
    expect(replaceDataset).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('Default view JSON')).toBeNull()
  })

  it("on a draft, shows the server's error and keeps the editor open", async () => {
    saveStoreView.mockResolvedValue({ error: 'invalid default_view: unknown key foo' })
    renderWith(<DefaultViewEditor dataset={ds()} store="draft" version={2} onChanged={async () => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
    fireEvent.change(screen.getByLabelText('Default view JSON'), { target: { value: '{"foo": 1}' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save JSON' }))
    expect(await screen.findAllByText('invalid default_view: unknown key foo')).toHaveLength(1)
    expect(screen.getByLabelText('Default view JSON')).toBeTruthy()
  })

  it('on a draft, a network failure shows its message and keeps the editor open', async () => {
    saveStoreView.mockImplementation(() => Promise.reject(new Error('Failed to fetch')))
    const onChanged = vi.fn(async () => {})
    renderWith(<DefaultViewEditor dataset={ds()} store="draft" version={2} onChanged={onChanged} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
    fireEvent.change(screen.getByLabelText('Default view JSON'), { target: { value: '{"pointSize": 3}' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save JSON' }))
    expect(await screen.findAllByText('Failed to fetch')).toHaveLength(1)
    expect(screen.getByLabelText('Default view JSON')).toBeTruthy()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('on a draft, a network failure while clearing is shown', async () => {
    saveStoreView.mockImplementation(() => Promise.reject(new Error('Failed to fetch')))
    renderWith(<DefaultViewEditor dataset={ds({ default_view: view })} store="draft" version={2} onChanged={async () => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Clear default view' }))
    expect(await screen.findByText('Failed to fetch')).toBeTruthy()
  })

  it('on a draft, a failed reload after saving warns and closes the editor', async () => {
    saveStoreView.mockResolvedValue({ data: {} })
    const onChanged = vi.fn(() => Promise.reject(new Error('stores down')))
    renderWith(<DefaultViewEditor dataset={ds()} store="draft" version={2} onChanged={onChanged} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
    fireEvent.change(screen.getByLabelText('Default view JSON'), { target: { value: '{"pointSize": 3}' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save JSON' }))
    expect(await screen.findByText('Saved, but reloading failed: stores down')).toBeTruthy()
    expect(screen.queryByLabelText('Default view JSON')).toBeNull()
  })

  it("on a draft, clearing clears the draft's view", async () => {
    saveStoreView.mockResolvedValue({ data: {} })
    renderWith(<DefaultViewEditor dataset={ds({ default_view: view })} store="draft" version={2} onChanged={async () => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Clear default view' }))
    await waitFor(() => expect(saveStoreView).toHaveBeenCalledWith('alpha', 'draft', null))
    expect(updateDataset).not.toHaveBeenCalled()
  })

  it('on a version that is not live, names it when saved and when clearing its view', async () => {
    saveStoreView.mockResolvedValue({ data: {} })
    renderWith(<DefaultViewEditor dataset={ds()} store="draft" version={2} onChanged={async () => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }))
    fireEvent.change(screen.getByLabelText('Default view JSON'), { target: { value: '{"pointSize": 3}' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save JSON' }))
    // Toasts from earlier tests stay on screen; one of these is this save's.
    expect((await screen.findAllByText('Saved to version 2')).length).toBeGreaterThan(0)
    cleanup()
    renderWith(<DefaultViewEditor dataset={ds({ default_view: view })} store="draft" version={2} onChanged={async () => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(await screen.findByText("Version 2 will open with the viewer's defaults.")).toBeTruthy()
    expect(screen.queryByText(/this draft/)).toBeNull()
  })

  it('clears the default view after confirmation', async () => {
    renderWith(<DefaultViewEditor dataset={ds({ default_view: view })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Clear default view' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { default_view: null }))
  })
})

describe('AccessEditor', () => {
  const priv = (roles: string[]) => ds({ is_public: false, required_roles: roles, name: 'Alpha set' } as Partial<AdminDataset>)

  it('shows Public/Private and the allowed roles, with options from the roles table', async () => {
    renderWith(<AccessEditor dataset={priv(['reader'])} />)
    expect(screen.getByRole('switch', { name: 'Public' }).getAttribute('aria-checked')).toBe('false')
    const select = await screen.findByRole('combobox', { name: 'Allowed roles' })
    expect(within(select.closest('.ant-select') as HTMLElement).getByText('reader')).toBeTruthy()
    fireEvent.mouseDown(select)
    await waitFor(() => expect(document.querySelector('.ant-select-item-option[title="editor"]')).toBeTruthy())
  })

  it('hides the roles select while public', () => {
    renderWith(<AccessEditor dataset={ds({ required_roles: ['reader'] } as Partial<AdminDataset>)} />)
    expect(screen.queryByRole('combobox', { name: 'Allowed roles' })).toBeNull()
  })

  it('saves allowed roles, and Save is disabled when unchanged', async () => {
    renderWith(<AccessEditor dataset={priv(['reader'])} />)
    const select = await screen.findByRole('combobox', { name: 'Allowed roles' })
    const saveBtn = screen.getByRole('button', { name: 'Save roles' }) as HTMLButtonElement
    expect(saveBtn.disabled).toBe(true)
    fireEvent.mouseDown(select)
    await waitFor(() => expect(document.querySelector('.ant-select-item-option[title="editor"]')).toBeTruthy())
    fireEvent.click(document.querySelector('.ant-select-item-option[title="editor"]')!)
    expect(saveBtn.disabled).toBe(false)
    fireEvent.click(saveBtn)
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { required_roles: ['reader', 'editor'] }))
  })

  it('confirms before making a dataset public', async () => {
    renderWith(<AccessEditor dataset={priv(['reader'])} />)
    fireEvent.click(screen.getByRole('switch', { name: 'Public' }))
    expect(await screen.findByText(/Alpha set/)).toBeTruthy()
    expect(updateDataset).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByText(/Alpha set/)).toBeNull())
    expect(updateDataset).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('switch', { name: 'Public' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Make public' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { is_public: true }))
  })

  it('making private needs no confirm when roles are set', async () => {
    renderWith(<AccessEditor dataset={ds({ required_roles: ['reader'] } as Partial<AdminDataset>)} />)
    fireEvent.click(screen.getByRole('switch', { name: 'Public' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { is_public: false }))
  })

  it('confirms before making a dataset with no roles admins-only', async () => {
    renderWith(<AccessEditor dataset={ds({ name: 'Alpha set' } as Partial<AdminDataset>)} />)
    fireEvent.click(screen.getByRole('switch', { name: 'Public' }))
    expect(await screen.findByText('Make this dataset admins-only?')).toBeTruthy()
    expect(updateDataset).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Make private' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { is_public: false }))
  })

  it('private with no roles shows the admins-only note', () => {
    renderWith(<AccessEditor dataset={priv([])} />)
    expect(screen.getByText('Only admins can open this dataset.')).toBeTruthy()
  })


  it('saves an empty role list', async () => {
    renderWith(<AccessEditor dataset={priv(['reader'])} />)
    await screen.findByRole('combobox', { name: 'Allowed roles' })
    fireEvent.click(document.querySelector('.ant-select-selection-item-remove')!)
    fireEvent.click(screen.getByRole('button', { name: 'Save roles' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { required_roles: [] }))
  })

  it('drops unsaved role edits when the Public switch is used', async () => {
    const { rerender } = renderWith(<AccessEditor dataset={priv(['reader'])} />)
    await screen.findByRole('combobox', { name: 'Allowed roles' })
    fireEvent.click(document.querySelector('.ant-select-selection-item-remove')!)
    expect(within(document.querySelector('.ant-select') as HTMLElement).queryByText('reader')).toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: 'Public' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Make public' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { is_public: true }))
    rerender(<AccessEditor dataset={priv(['reader'])} />)
    expect(within(document.querySelector('.ant-select') as HTMLElement).getByText('reader')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Save roles' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('a role no longer in the table still shows as selected', async () => {
    renderWith(<AccessEditor dataset={priv(['old-role'])} />)
    await screen.findByRole('combobox', { name: 'Allowed roles' })
    expect(screen.getByText('old-role')).toBeTruthy()
  })

  it('keeps the editor usable when the roles list fails to load', async () => {
    listRoles.mockRejectedValue(new Error('boom'))
    renderWith(<AccessEditor dataset={priv(['reader'])} />)
    expect(await screen.findByText(/Could not load roles/)).toBeTruthy()
    expect(within(document.querySelector('.ant-select') as HTMLElement).getByText('reader')).toBeTruthy()
  })
})

describe('AccessEditor roles', () => {
  const priv = (roles: string[]) => ds({ is_public: false, required_roles: roles } as Partial<AdminDataset>)
  beforeEach(() => {
    listRoles.mockResolvedValue([
      { name: 'lab', user_count: 3 },
      { name: 'ghost', user_count: 0 },
    ])
  })

  it('accepts a typed role name', async () => {
    renderWith(<AccessEditor dataset={priv([])} />)
    const select = await screen.findByRole('combobox', { name: 'Allowed roles' })
    fireEvent.change(select, { target: { value: '/teamlabs' } })
    fireEvent.keyDown(select, { key: 'Enter', code: 'Enter', keyCode: 13 })
    fireEvent.click(screen.getByRole('button', { name: 'Save roles' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledWith('alpha', { required_roles: ['/teamlabs'] }))
  })

  it('labels roles nobody holds', async () => {
    renderWith(<AccessEditor dataset={priv([])} />)
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Allowed roles' }))
    await waitFor(() => expect(document.querySelector('.ant-select-item-option[title="ghost"]')).toBeTruthy())
    expect(document.querySelector('.ant-select-item-option[title="ghost"]')!.textContent).toBe('ghost · nobody holds this yet')
    expect(document.querySelector('.ant-select-item-option[title="lab"]')!.textContent).toBe('lab')
  })

  it('says who can open it', async () => {
    renderWith(<AccessEditor dataset={priv(['lab', '/teamlabs'])} />)
    expect(await screen.findByText('Admins, and anyone holding:')).toBeTruthy()
    expect((await screen.findByRole('link', { name: 'lab (3 users)' })).getAttribute('href')).toBe('/admin/roles/lab')
    expect(screen.getByRole('link', { name: '/teamlabs (nobody holds this yet)' }).getAttribute('href')).toBe('/admin/roles/%2Fteamlabs')
  })
})


describe('PrimaryEditor', () => {
  const others = [
    { slug: 'alpha', name: 'Alpha' },
    { slug: 'b', name: 'Bravo' },
    { slug: 'c', name: 'Charlie' },
  ]
  const derived = () => ds({ primary_status: 'derived', derived_from: ['b'] } as Partial<AdminDataset>)

  it('shows primary by default', () => {
    renderWith(<PrimaryEditor dataset={ds({ primary_status: 'primary', derived_from: [] } as Partial<AdminDataset>)} />, new Set(), others)
    expect((screen.getByRole('radio', { name: 'Primary' }) as HTMLInputElement).checked).toBe(true)
    expect(screen.queryByLabelText('Derived from')).toBeNull()
  })

  it('choosing derived shows the parent picker', () => {
    renderWith(<PrimaryEditor dataset={ds({ primary_status: 'primary', derived_from: [] } as Partial<AdminDataset>)} />, new Set(), others)
    fireEvent.click(screen.getByText('Derived'))
    expect(screen.getByLabelText('Derived from')).toBeTruthy()
    fireEvent.mouseDown(screen.getByLabelText('Derived from'))
    expect(document.querySelector('.ant-select-item-option[title="Bravo"]')).toBeTruthy()
    expect(document.querySelector('.ant-select-item-option[title="Alpha"]')).toBeNull()
  })

  it('saves derived with parents', async () => {
    renderWith(<PrimaryEditor dataset={ds({ primary_status: 'primary', derived_from: [] } as Partial<AdminDataset>)} />, new Set(), others)
    fireEvent.click(screen.getByText('Derived'))
    fireEvent.mouseDown(screen.getByLabelText('Derived from'))
    fireEvent.click(document.querySelector('.ant-select-item-option[title="Bravo"]')!)
    fireEvent.click(screen.getByRole('button', { name: 'Save lineage' }))
    await waitFor(() =>
      expect(updateDataset).toHaveBeenCalledWith('alpha', { primary_status: 'derived', derived_from: ['b'] }),
    )
  })

  it('shows the server error for a cycle', async () => {
    save.impl = () => Promise.reject(new Error('That would make a cycle: b is derived from alpha'))
    renderWith(<PrimaryEditor dataset={derived()} />, new Set(), others)
    fireEvent.mouseDown(screen.getByLabelText('Derived from'))
    fireEvent.click(document.querySelector('.ant-select-item-option[title="Charlie"]')!)
    fireEvent.click(screen.getByRole('button', { name: 'Save lineage' }))
    expect(await screen.findByText(/make a cycle/)).toBeTruthy()
  })

  it('saves derived with no parents', async () => {
    renderWith(<PrimaryEditor dataset={ds({ primary_status: 'primary', derived_from: [] } as Partial<AdminDataset>)} />, new Set(), others)
    fireEvent.click(screen.getByText('Derived'))
    fireEvent.click(screen.getByRole('button', { name: 'Save lineage' }))
    await waitFor(() =>
      expect(updateDataset).toHaveBeenCalledWith('alpha', { primary_status: 'derived', derived_from: [] }),
    )
  })

  it('switching back to primary clears parents', async () => {
    renderWith(<PrimaryEditor dataset={derived()} />, new Set(), others)
    fireEvent.click(screen.getByText('Primary'))
    await waitFor(() =>
      expect(updateDataset).toHaveBeenCalledWith('alpha', { primary_status: 'primary', derived_from: [] }),
    )
  })
})
