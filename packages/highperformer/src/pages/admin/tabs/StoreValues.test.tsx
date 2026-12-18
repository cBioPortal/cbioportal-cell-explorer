import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { readRows, readScalar, type RowsOpener, type RowsPage } from '@cbioportal-cell-explorer/zarrstore'
import { fetchShardIndex, type ShardIndex } from '../../../utils/shardIndex'
import type { NodeMeta } from '../storeNodes'
import StoreValues from './StoreValues'

vi.mock('@cbioportal-cell-explorer/zarrstore', () => ({ readRows: vi.fn(), readScalar: vi.fn() }))
vi.mock('../../../utils/shardIndex', async (orig) => ({
  ...(await orig<typeof import('../../../utils/shardIndex')>()),
  fetchShardIndex: vi.fn(),
}))

beforeAll(() => {
  // antd needs matchMedia in jsdom
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, onchange: null, dispatchEvent: () => false })) as never
})

const store = {} as RowsOpener
const arr = (shape: number[], extra: Partial<NodeMeta> = {}): NodeMeta => ({ type: 'array', metadata: {}, shape, chunks: shape.map(() => 10), dtype: 'int32', ...extra })
const group: NodeMeta = { type: 'group', metadata: {} }

function page(totalRows: number, start: number, rows: RowsPage['rows'], extra: Partial<RowsPage> = {}): RowsPage {
  return { kind: 'array', start, rows, totalRows, totalColumns: 1, ...extra }
}

/** One row per row number from `start`, up to a page of 100. */
const rowsFrom = (start: number, total: number) => Array.from({ length: Math.min(100, total - start) }, (_, i) => [start + i])

function renderValues(props: Partial<Parameters<typeof StoreValues>[0]> = {}) {
  const all = {
    store,
    url: 'https://cdn/x.zarr',
    path: 'obs/n_genes',
    meta: arr([230]),
    attrs: {},
    childNames: [],
    nodeMetaMap: new Map<string, NodeMeta>(),
    shardIndexes: new Map<string, ShardIndex>(),
    ...props,
  }
  return { ...render(<StoreValues {...all} />), props: all }
}

beforeEach(() => {
  vi.mocked(readRows).mockReset()
  vi.mocked(readScalar).mockReset()
  vi.mocked(fetchShardIndex).mockReset()
})
afterEach(cleanup)

describe('StoreValues', () => {
  it('shows the first page with row numbers and decoded values', async () => {
    const meta = group
    const nodeMetaMap = new Map([['obs/ct/codes', arr([230], { dtype: 'int8' })], ['obs/ct/categories', arr([42], { dtype: 'string' })]])
    const cats = Array.from({ length: 42 }, (_, i) => `c${i}`)
    vi.mocked(readRows).mockResolvedValue(
      page(230, 0, Array.from({ length: 100 }, () => ['CD8 T']), { kind: 'categorical', categories: cats }),
    )
    renderValues({ path: 'obs/ct', meta, attrs: { 'encoding-type': 'categorical' }, childNames: ['codes', 'categories'], nodeMetaMap })
    expect(await screen.findByText('categorical · 230 values · 42 categories')).toBeTruthy()
    const firstRow = screen.getAllByRole('row')[1]
    expect(within(firstRow).getByText('0')).toBeTruthy()
    expect(within(firstRow).getByText('CD8 T')).toBeTruthy()
    expect(screen.getByText('rows 1–100 of 230')).toBeTruthy()
  })

  it('asks before reading a page over 20 MB', async () => {
    const meta = arr([1000], { chunks: [1000], innerChunks: [100] })
    vi.mocked(fetchShardIndex).mockResolvedValue({
      shardSize: 0,
      entries: Array.from({ length: 10 }, (_, i) => ({ index: i, offset: 0n, nbytes: BigInt(42 * 1024 * 1024) })),
    })
    vi.mocked(readRows).mockResolvedValue(page(1000, 0, [[1]]))
    renderValues({ meta })
    expect(await screen.findByText('This page reads 42 MB. Load?')).toBeTruthy()
    expect(readRows).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Load' }))
    await waitFor(() => expect(readRows).toHaveBeenCalledTimes(1))
  })

  it('clamps jump past the end to the last page', async () => {
    vi.mocked(readRows).mockImplementation(async (_s, _p, start) => page(230, start, rowsFrom(start, 230)))
    renderValues()
    await screen.findByText('rows 1–100 of 230')
    const jump = screen.getByLabelText('Jump to row')
    fireEvent.change(jump, { target: { value: '10000' } })
    fireEvent.keyDown(jump, { key: 'Enter' })
    await waitFor(() => expect(vi.mocked(readRows).mock.calls.at(-1)?.[2]).toBe(200))
  })

  it('a slow page for the previous key never lands', async () => {
    let resolveOld: (p: RowsPage) => void = () => {}
    vi.mocked(readRows).mockImplementationOnce(() => new Promise((r) => (resolveOld = r)))
    vi.mocked(readRows).mockResolvedValueOnce(page(1, 0, [['new value']]))
    const { rerender, props } = renderValues({ path: 'obs/old' })
    await waitFor(() => expect(readRows).toHaveBeenCalledTimes(1))
    const oldSignal = vi.mocked(readRows).mock.calls[0][4]?.signal
    rerender(<StoreValues {...props} path="obs/new" />)
    expect(await screen.findByText('new value')).toBeTruthy()
    await act(async () => resolveOld(page(1, 0, [['old value']])))
    expect(screen.queryByText('old value')).toBeNull()
    expect(oldSignal?.aborted).toBe(true)
  })

  it('shows No values for an empty array', async () => {
    vi.mocked(readRows).mockResolvedValue(page(0, 0, []))
    renderValues({ meta: arr([0]) })
    expect(await screen.findByText('No values')).toBeTruthy()
    expect(screen.queryByLabelText('Jump to row')).toBeNull()
  })

  it('a failed read shows an error in Values only', async () => {
    vi.mocked(readRows).mockRejectedValue(new Error('403'))
    renderValues()
    expect((await screen.findByRole('alert')).textContent).toContain('403')
  })

  it('shows the expression note for layers', () => {
    renderValues({ path: 'layers/counts', meta: arr([10, 5]) })
    expect(screen.getByText("Values aren't shown for the expression matrix.")).toBeTruthy()
    expect(readRows).not.toHaveBeenCalled()
  })

  it('reuses categories on the next page', async () => {
    const nodeMetaMap = new Map([['obs/ct/codes', arr([230], { dtype: 'int8' })], ['obs/ct/categories', arr([2], { dtype: 'string' })]])
    vi.mocked(readRows).mockImplementation(async (_s, _p, start) =>
      page(230, start, rowsFrom(start, 230).map(() => ['a']), { kind: 'categorical', categories: ['a', 'b'] }),
    )
    renderValues({ path: 'obs/ct', meta: group, attrs: { 'encoding-type': 'categorical' }, childNames: ['codes', 'categories'], nodeMetaMap })
    await screen.findByText('rows 1–100 of 230')
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    await waitFor(() => expect(readRows).toHaveBeenCalledTimes(2))
    expect(vi.mocked(readRows).mock.calls[1][4]?.categories).toEqual(['a', 'b'])
  })

  it('shows null muted and NaN plain', async () => {
    vi.mocked(readRows).mockResolvedValue(page(2, 0, [[null], [NaN]]))
    renderValues({ meta: arr([2], { dtype: 'float32' }) })
    const nul = await screen.findByText('null')
    expect(nul.closest('.ant-typography-secondary')).not.toBeNull()
    expect(screen.getByText('NaN').closest('.ant-typography-secondary')).toBeNull()
  })

  it('shows a 0-d value on its own', async () => {
    vi.mocked(readScalar).mockResolvedValue('1.10.0')
    renderValues({ path: 'uns/version', meta: arr([]) })
    expect(await screen.findByText('1.10.0')).toBeTruthy()
    expect(readRows).not.toHaveBeenCalled()
  })

  it('renders nothing for a plain group', () => {
    const { container } = renderValues({ path: 'obs', meta: group, attrs: { 'encoding-type': 'dataframe' }, childNames: ['_index'] })
    expect(container.textContent).toBe('')
  })
})
