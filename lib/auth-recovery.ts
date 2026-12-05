export const AUTH_EMAIL_COOLDOWN_SECONDS = 60
export const RECOVERY_VERIFIER_COOKIE = 'ng_recovery_verifier'
export const RECOVERY_TOKEN_COOKIE = 'ng_recovery_token'
export const RECOVERY_MAX_AGE_SECONDS = 600

/** Return only local pages; never carry authentication material into navigation. */
export function safeAuthDestination(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\s]/.test(value)) return '/account'
  try {
    const decoded = decodeURIComponent(value)
    if (decoded.startsWith('//') || /[\\\s]/.test(decoded)) return '/account'
    if (/^\/(?:auth|api)(?:\/|$)/.test(decoded.split(/[?#]/)[0])) return '/account'
    const url = new URL(value, 'https://local.invalid')
    if (url.origin !== 'https://local.invalid' || /^\/(?:auth|api)(?:\/|$)/.test(url.pathname) || /(?:token|code|password|secret)/i.test(url.search) || [...url.searchParams.keys()].some(key => /(?:token|code|password|secret)/i.test(key))) return '/account'
    return url.pathname + url.search
  } catch { return '/account' }
}

export function recoveryNotice(action: 'resend-signup' | 'reset-password'): string {
  return action === 'resend-signup'
    ? 'If this address has an unconfirmed account, a confirmation email will arrive. Check your inbox and spam folder.'
    : 'If this address has an account, a password reset email will arrive. Open the link within 10 minutes — it works in any browser, including your mail app.'
}

/**
 * Page returned when a reset link arrives without a PKCE code. GoTrue puts the
 * short-lived recovery session in the URL fragment, which the browser never
 * sends to the server, so this page reads it, hands it to the server once in
 * a POST body, strips it from the address bar, and then moves to the reset
 * form. No token is logged, stored, or left in the URL.
 */
export function recoveryInterstitialHtml(): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Completing your password reset — NarcoGuard</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#020617;color:#fff;font-family:system-ui,sans-serif}main{max-width:28rem;padding:2rem;text-align:center}h1{font-size:1.5rem}a{color:#67e8f9}</style></head><body><main><h1>Completing your password reset…</h1><p id="status">Checking your reset link.</p><p id="retry" hidden>This reset link has expired or was already used. <a href="/auth?mode=reset">Request a new link</a> — the new link works in any browser — and open it within 10 minutes.</p></main><script>(function(){var hash=new URLSearchParams(location.hash.slice(1));var status=document.getElementById('status');var retry=document.getElementById('retry');function failed(){status.hidden=true;retry.hidden=false}if(hash.get('error')){failed();return}var access=hash.get('access_token');var refresh=hash.get('refresh_token');if(hash.get('type')!=='recovery'||!access||!refresh){failed();return}history.replaceState(null,'',location.pathname+location.search);fetch('/api/auth/recovery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({access_token:access,refresh_token:refresh})}).then(function(r){if(!r.ok)throw new Error('invalid');location.replace('/auth/reset')}).catch(failed)})();</script></body></html>`
}

export function isSameAuthOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true
  try { return new URL(origin).origin === new URL(request.url).origin } catch { return false }
}
