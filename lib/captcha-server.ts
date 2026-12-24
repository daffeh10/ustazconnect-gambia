// Server-side check of a Cloudflare Turnstile token, for our own API routes.
// Supabase checks the tokens sent with sign-up and sign-in itself.

import type { CaptchaAction } from '@/lib/captcha'

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export type CaptchaCheck = 'passed' | 'failed' | 'unavailable'

interface SiteverifyResponse {
  success?: boolean
  action?: string
  'error-codes'?: string[]
}

/**
 * Only enforce when both keys are set. With the secret alone the browser would
 * never send a token, and every family's request would be refused.
 */
export function isCaptchaEnforced() {
  return Boolean(
    process.env.TURNSTILE_SECRET_KEY?.trim() && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
  )
}

export async function verifyCaptchaToken(token: string, action: CaptchaAction): Promise<CaptchaCheck> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim()
  if (!secret) return 'unavailable'
  if (!token || token.length > 2048) return 'failed'

  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    })

    if (!response.ok) {
      console.error('Turnstile siteverify returned', response.status)
      return 'unavailable'
    }

    const result = (await response.json()) as SiteverifyResponse
    if (!result.success) {
      console.warn('Turnstile token rejected', result['error-codes'] ?? [])
      return 'failed'
    }

    // A token solved on a different form must not be replayed here.
    if (result.action && result.action !== action) {
      console.warn('Turnstile token action mismatch', result.action)
      return 'failed'
    }

    return 'passed'
  } catch (error) {
    console.error('Turnstile siteverify unreachable', error)
    return 'unavailable'
  }
}
