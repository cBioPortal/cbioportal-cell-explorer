/** "Tumor grade" → "tumor_grade"; a leading digit gets an "f_" prefix so the key stays valid. */
export function keyFromLabel(label: string): string {
  const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  return (/^[0-9]/.test(key) ? `f_${key}` : key).slice(0, 40).replace(/_+$/, '')
}

export const KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/
export const RESERVED_KEYS = ['order', 'q', 'tab']

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
