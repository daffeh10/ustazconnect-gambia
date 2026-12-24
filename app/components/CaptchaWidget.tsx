'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { isCaptchaEnabled, TURNSTILE_SITE_KEY, type CaptchaAction } from '@/lib/captcha'

const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
// Cloudflare's "flexible" widget is never narrower than this.
const FLEXIBLE_MIN_WIDTH = 300

interface TurnstileRenderOptions {
  sitekey: string
  action: CaptchaAction
  theme: 'light' | 'dark'
  size: 'flexible' | 'compact'
  appearance: 'interaction-only'
  callback: (token: string) => void
  'expired-callback': () => void
  'error-callback': () => void
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let turnstileScript: Promise<TurnstileApi> | null = null

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)

  if (!turnstileScript) {
    turnstileScript = new Promise<TurnstileApi>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = TURNSTILE_SCRIPT_URL
      script.async = true
      script.onload = () => {
        if (window.turnstile) {
          resolve(window.turnstile)
        } else {
          turnstileScript = null
          reject(new Error('Turnstile loaded without its API'))
        }
      }
      script.onerror = () => {
        // Allow a later form to try again, for example after a network blip.
        turnstileScript = null
        script.remove()
        reject(new Error('Turnstile script failed to load'))
      }
      document.head.appendChild(script)
    })
  }

  return turnstileScript
}

/**
 * State for one form's bot check. A Turnstile token works once only, so
 * `takeToken` hands the current token over and starts a fresh check straight
 * away, ready for a retry or a second button such as "Resend email".
 */
export function useCaptcha() {
  const [token, setToken] = useState<string | null>(null)
  const [resetCount, setResetCount] = useState(0)

  const takeToken = useCallback(() => {
    const current = token
    setToken(null)
    setResetCount((count) => count + 1)
    return current ?? undefined
  }, [token])

  return {
    /** True while protection is on and no token has arrived yet. */
    isWaiting: isCaptchaEnabled && !token,
    takeToken,
    widgetProps: { onToken: setToken, resetCount },
  }
}

interface CaptchaWidgetProps {
  action: CaptchaAction
  onToken: (token: string | null) => void
  resetCount: number
  theme?: 'light' | 'dark'
}

/**
 * Invisible for most people. Cloudflare only shows a box when it wants a tap.
 * Renders nothing at all while bot protection is switched off.
 */
export default function CaptchaWidget({ action, onToken, resetCount, theme = 'light' }: CaptchaWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const onTokenRef = useRef(onToken)
  const [hasFailed, setHasFailed] = useState(false)

  useEffect(() => {
    onTokenRef.current = onToken
  }, [onToken])

  useEffect(() => {
    if (!isCaptchaEnabled) return

    let widgetId: string | null = null
    let isCancelled = false

    async function renderWidget() {
      try {
        const turnstile = await loadTurnstile()
        const container = containerRef.current
        if (isCancelled || !container) return

        widgetId = turnstile.render(container, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          theme,
          // Inside a phone-width modal there is less room than the flexible box needs.
          size: container.clientWidth < FLEXIBLE_MIN_WIDTH ? 'compact' : 'flexible',
          appearance: 'interaction-only',
          callback: (token) => {
            setHasFailed(false)
            onTokenRef.current(token)
          },
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => {
            setHasFailed(true)
            onTokenRef.current(null)
          },
        })
      } catch (error) {
        console.error('Bot check could not load', error)
        if (!isCancelled) setHasFailed(true)
      }
    }

    void renderWidget()

    return () => {
      isCancelled = true
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.remove(widgetId)
        } catch {
          // The widget is already gone, for example after a fast page change.
        }
      }
    }
  }, [action, theme, resetCount])

  if (!isCaptchaEnabled) return null

  return (
    <div>
      <div ref={containerRef} />
      {hasFailed && (
        <p className={`text-sm ${theme === 'dark' ? 'text-amber-300' : 'text-amber-700'}`} role="alert">
          Our security check could not load. Check your internet connection, turn off any ad
          blocker for this site, then reload the page.
        </p>
      )}
    </div>
  )
}
