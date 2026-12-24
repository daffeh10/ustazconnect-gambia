// Bot protection (Cloudflare Turnstile). Safe to import in the browser.
//
// Everything stays switched off until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set in
// Vercel, so this code can ship before the keys exist. Turn it on in this order,
// or every sign-in fails: (1) add the keys in Vercel and redeploy, (2) only then
// switch on CAPTCHA protection in Supabase Auth with the same secret key.

// Next.js only inlines NEXT_PUBLIC_ values written out in full like this.
export const TURNSTILE_SITE_KEY = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '').trim()

export const isCaptchaEnabled = TURNSTILE_SITE_KEY.length > 0

// Cloudflare allows letters, digits, "_" and "-", up to 32 characters.
export type CaptchaAction =
  | 'login'
  | 'admin_login'
  | 'signup'
  | 'reset_password'
  | 'resend_email'
  | 'tutor_request'

export const CAPTCHA_WAIT_MESSAGE =
  'One moment, we are checking that you are a real person. Please try again in a few seconds.'

export const CAPTCHA_FAILED_MESSAGE =
  'Our security check did not go through. Please try again. If it keeps failing, reload the page.'

export function isCaptchaError(message: string) {
  return message.toLowerCase().includes('captcha')
}
