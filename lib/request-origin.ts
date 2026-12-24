/**
 * True when a browser request was sent from this site. Public POST endpoints
 * use it to refuse forms submitted from other websites.
 */
export function isTrustedOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return process.env.NODE_ENV !== 'production'

  try {
    return new URL(origin).host === new URL(request.url).host
  } catch {
    return false
  }
}
