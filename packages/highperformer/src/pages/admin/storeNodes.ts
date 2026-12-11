/**
 * Parsed zarr consolidated metadata, shared by the Storage tab's outline and
 * raw tree. Copied from the standalone Zarr Inspector (/zarr_view).
 */
export interface NodeMeta {
  type: 'group' | 'array'
  metadata: Record<string, unknown>
  // Array-specific fields extracted for display
  dtype?: string
  shape?: number[]
  chunks?: number[]
  innerChunks?: number[]
}

/**
 * Parse consolidated metadata into a flat map of path → NodeMeta.
 * Handles both v2 and v3 formats.
 *
 * v2 keys: "obs/.zgroup", "obs/.zattrs", "obs/leiden/.zarray"
 * v3 keys: "obs", "obs/leiden" with value { node_type, shape, data_type, ... }
 */
export function parseConsolidated(
  consolidatedMetadata: Record<string, unknown>,
  zarrVersion: 2 | 3,
): Map<string, NodeMeta> {
  const nodeMap = new Map<string, NodeMeta>()

  if (zarrVersion === 3) {
    for (const [key, value] of Object.entries(consolidatedMetadata)) {
      const meta = value as Record<string, unknown>
      const nodeType = meta.node_type as string | undefined
      const isArray = nodeType === 'array'
      const chunkGrid = meta.chunk_grid as { configuration?: { chunk_shape?: number[] } } | undefined
      const codecs = meta.codecs as { name: string; configuration?: { chunk_shape?: number[] } }[] | undefined
      const shardingCodec = codecs?.find(c => c.name === 'sharding_indexed')
      const innerChunks = shardingCodec?.configuration?.chunk_shape

      nodeMap.set(key, {
        type: isArray ? 'array' : 'group',
        metadata: meta,
        ...(isArray && {
          dtype: meta.data_type != null ? String(meta.data_type) : undefined,
          shape: meta.shape as number[] | undefined,
          chunks: chunkGrid?.configuration?.chunk_shape,
          ...(innerChunks && { innerChunks }),
        }),
      })
    }
  } else {
    // v2: collect .zarray, .zattrs, .zgroup per path
    const v2Map = new Map<string, { zarray?: Record<string, unknown>; zattrs?: Record<string, unknown>; zgroup?: Record<string, unknown> }>()

    for (const [key, value] of Object.entries(consolidatedMetadata)) {
      let nodePath: string
      let metaType: 'zarray' | 'zattrs' | 'zgroup'

      if (key.endsWith('/.zarray')) {
        nodePath = key.slice(0, -'/.zarray'.length)
        metaType = 'zarray'
      } else if (key.endsWith('/.zattrs')) {
        nodePath = key.slice(0, -'/.zattrs'.length)
        metaType = 'zattrs'
      } else if (key.endsWith('/.zgroup')) {
        nodePath = key.slice(0, -'/.zgroup'.length)
        metaType = 'zgroup'
      } else {
        continue
      }

      if (!v2Map.has(nodePath)) v2Map.set(nodePath, {})
      v2Map.get(nodePath)![metaType] = value as Record<string, unknown>
    }

    for (const [path, meta] of v2Map) {
      const isArray = !!meta.zarray
      const combined: Record<string, unknown> = {}
      if (meta.zgroup) combined['.zgroup'] = meta.zgroup
      if (meta.zattrs) combined['.zattrs'] = meta.zattrs
      if (meta.zarray) combined['.zarray'] = meta.zarray

      const zarray = meta.zarray as { dtype?: string; shape?: number[]; chunks?: number[] } | undefined

      nodeMap.set(path, {
        type: isArray ? 'array' : 'group',
        metadata: combined,
        ...(isArray && zarray && {
          dtype: zarray.dtype != null ? String(zarray.dtype) : undefined,
          shape: zarray.shape,
          chunks: zarray.chunks,
        }),
      })
    }
  }

  return nodeMap
}
