import type { NodeMeta } from './storeNodes'

/** One row of the outline: a column, an array, or an AnnData element stored as several arrays. */
export interface OutlineEntry {
  /** Full path in the store, e.g. "obs/cell_type". */
  path: string
  /** Name within its section, e.g. "cell_type" or "neighbors/params/n_pcs". */
  name: string
  /** What it is, in AnnData terms, e.g. "categorical · 12 categories". */
  kind: string
  dtype?: string
  shape?: number[]
  chunks?: number[]
  innerChunks?: number[]
  /** The array the details panel opens (for a categorical: its codes). */
  detailPath: string
  /** Arrays the element is stored as, for elements made of several (e.g. codes, categories). */
  parts?: string[]
  /** The dataframe's index column. */
  isIndex?: boolean
}

export interface OutlineSection {
  key: string
  /** e.g. "41 columns". */
  summary: string
  /** For a dataframe (obs, var): its number of rows, i.e. the index length. */
  rows?: number
  entries: OutlineEntry[]
}

/** AnnData's own sections first, in its usual order; anything else after. */
const SECTION_ORDER = ['X', 'layers', 'obs', 'var', 'obsm', 'varm', 'obsp', 'varp', 'uns', 'raw']

/** The node's attributes (zarr v3 `attributes`, or v2 `.zattrs`). */
export function attrsOf(meta: NodeMeta | undefined): Record<string, unknown> {
  if (!meta) return {}
  const m = meta.metadata
  return ((m.attributes ?? m['.zattrs']) as Record<string, unknown> | undefined) ?? {}
}

const dims = (a: number[]) => a.map((n) => n.toLocaleString()).join(' × ')
const count = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`

function arrayKind(meta: NodeMeta): string {
  const enc = attrsOf(meta)['encoding-type']
  if (enc === 'string-array') return 'text'
  if (!meta.shape?.length) return 'scalar'
  if (meta.dtype === 'bool') return 'boolean'
  if (meta.dtype && /string|str|^\|?[SUO]/.test(meta.dtype)) return 'text'
  return 'numeric'
}

/**
 * Describe an AnnData element stored as a group of arrays, or null when the
 * group is a plain container whose children should be listed instead.
 */
function element(path: string, name: string, nodes: Map<string, NodeMeta>): OutlineEntry | null {
  const attrs = attrsOf(nodes.get(path))
  const enc = attrs['encoding-type']
  const child = (c: string) => nodes.get(`${path}/${c}`)
  if (enc === 'categorical') {
    const codes = child('codes')
    const n = child('categories')?.shape?.[0]
    const label = attrs.ordered ? 'ordered categorical' : 'categorical'
    return {
      path, name,
      kind: n != null ? `${label} · ${count(n, 'category', 'categories')}` : label,
      dtype: codes?.dtype, shape: codes?.shape, chunks: codes?.chunks, innerChunks: codes?.innerChunks,
      detailPath: `${path}/codes`,
      parts: [`${path}/codes`, `${path}/categories`],
    }
  }
  if (enc === 'nullable-integer' || enc === 'nullable-boolean' || enc === 'nullable-string-array') {
    const values = child('values')
    const what = enc === 'nullable-integer' ? 'numeric' : enc === 'nullable-boolean' ? 'boolean' : 'text'
    return {
      path, name, kind: `${what} (with missing values)`,
      dtype: values?.dtype, shape: values?.shape, chunks: values?.chunks, innerChunks: values?.innerChunks,
      detailPath: `${path}/values`,
      parts: [`${path}/values`, `${path}/mask`],
    }
  }
  if (enc === 'csr_matrix' || enc === 'csc_matrix') {
    const data = child('data')
    return {
      path, name, kind: `sparse (${enc === 'csr_matrix' ? 'CSR' : 'CSC'})`,
      dtype: data?.dtype,
      shape: Array.isArray(attrs.shape) ? (attrs.shape as number[]) : undefined,
      chunks: data?.chunks, innerChunks: data?.innerChunks,
      detailPath: `${path}/data`,
      parts: [`${path}/data`, `${path}/indices`, `${path}/indptr`],
    }
  }
  return null
}

/**
 * The store as AnnData sees it: one section per top-level group (obs, var,
 * obsm, …) with one row per column or array. Elements AnnData stores as
 * several arrays (categoricals, sparse matrices, nullable columns) are one
 * row each; plain groups (e.g. nested uns dicts) are flattened into
 * slash-separated names.
 */
export function outlineStore(nodes: Map<string, NodeMeta>): OutlineSection[] {
  const tops = [...new Set([...nodes.keys()].map((k) => k.split('/')[0]))].filter((t) => t !== '')
  tops.sort((a, b) => {
    const ia = SECTION_ORDER.indexOf(a)
    const ib = SECTION_ORDER.indexOf(b)
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b)
  })

  const childrenOf = (path: string) =>
    [...nodes.keys()]
      .filter((k) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/'))
      .sort((a, b) => a.localeCompare(b))

  return tops.map((top) => {
    const meta = nodes.get(top)
    // A top-level array (X when dense) or element (X when sparse) is its own single row.
    if (meta?.type === 'array') {
      return {
        key: top,
        summary: [meta.dtype, meta.shape?.length ? dims(meta.shape) : null].filter(Boolean).join(' · '),
        entries: [{
          path: top, name: top, kind: arrayKind(meta),
          dtype: meta.dtype, shape: meta.shape, chunks: meta.chunks, innerChunks: meta.innerChunks,
          detailPath: top,
        }],
      }
    }
    const topElement = element(top, top, nodes)
    if (topElement) {
      const shape = topElement.shape?.length ? ` · ${dims(topElement.shape)}` : ''
      return { key: top, summary: `${topElement.kind}${shape}`, entries: [topElement] }
    }

    const attrs = attrsOf(meta)
    const isFrame = attrs['encoding-type'] === 'dataframe'
    const indexName = typeof attrs._index === 'string' ? attrs._index : null
    const entries: OutlineEntry[] = []
    const walk = (path: string) => {
      for (const c of childrenOf(path)) {
        const name = c.slice(top.length + 1)
        const node = nodes.get(c)!
        const el = element(c, name, nodes)
        if (el) entries.push(el)
        else if (node.type === 'array') {
          entries.push({
            path: c, name, kind: arrayKind(node),
            dtype: node.dtype, shape: node.shape, chunks: node.chunks, innerChunks: node.innerChunks,
            detailPath: c,
          })
        } else walk(c)
      }
    }
    walk(top)
    if (isFrame && indexName) {
      for (const e of entries) if (e.name === indexName) e.isIndex = true
      entries.sort((a, b) => Number(!!b.isIndex) - Number(!!a.isIndex))
    }
    const n = entries.length - (isFrame && indexName ? 1 : 0)
    const rows = isFrame ? entries.find((e) => e.isIndex)?.shape?.[0] : undefined
    return {
      key: top,
      summary: isFrame ? count(n, 'column', 'columns') : count(entries.length, 'entry', 'entries'),
      ...(rows != null && { rows }),
      entries,
    }
  })
}
