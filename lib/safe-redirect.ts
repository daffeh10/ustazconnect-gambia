// Where a "send me back after sign-in" parameter may point. Isomorphic: used by
// the auth callback route and by the sign-in pages in the browser.

const CHECK_ORIGIN = 'https://tutorconnectgambia.invalid'

/**
 * Returns the path only if it is a same-site relative path, otherwise null.
 * Checking for a leading "//" is not enough: browsers read "/\evil.com" as
 * "//evil.com", and strip tabs and newlines, so "/<tab>/evil.com" escapes too.
 * The admin area is excluded because it has its own login.
 */
export function getSafeRelativePath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null
  // Backslashes and control characters have no place in our own paths.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return null

  try {
    if (new URL(value, CHECK_ORIGIN).origin !== CHECK_ORIGIN) return null
  } catch {
    return null
  }

  if (value === '/admin' || value.startsWith('/admin/')) return null
  return value
}
