/** A URL-safe slug from a display name: lowercase words joined by single dashes. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Form rule for slugs: they go into URL paths, where `/` and the like break the admin routes. */
export const SLUG_RULE = { pattern: /^[a-z0-9][a-z0-9_-]*$/, message: 'Use lowercase letters, numbers, dashes and underscores.' }
