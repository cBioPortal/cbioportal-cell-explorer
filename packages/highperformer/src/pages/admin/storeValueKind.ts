import type { NodeMeta } from './storeNodes'

/**
 * What the Storage Values section does with a key: page its rows, show its single value,
 * show nothing (a plain group), or say why values aren't shown (expression matrix, sparse).
 */
export type ValueKind = 'rows' | 'scalar' | 'group' | 'expression' | 'sparse'

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`)

/** The kind of `path`, from its node, its attributes and the names of its direct children. */
export function valueKind(path: string, node: NodeMeta, attrs: Record<string, unknown>, childNames: string[]): ValueKind {
  if (under(path, 'X') || path.startsWith('layers/')) return 'expression'
  const encoding = attrs['encoding-type']
  if (encoding === 'csr_matrix' || encoding === 'csc_matrix' || under(path, 'obsp') || under(path, 'varp')) return 'sparse'
  if (node.type === 'group') {
    if (encoding === 'categorical' || (typeof encoding === 'string' && encoding.startsWith('nullable-'))) return 'rows'
    if (encoding == null && childNames.includes('codes') && childNames.includes('categories')) return 'rows'
    return 'group'
  }
  return node.shape && node.shape.length === 0 ? 'scalar' : 'rows'
}
