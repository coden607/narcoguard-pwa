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
    : 'If this address has an account, a password reset email will arrive. Open the newest link within an hour — it works in any browser, including your mail app, and older links stop working.'
}

/**
 * Shown when the mail provider refuses to send because too many account
 * emails were requested recently. This reveals nothing about whether the
 * address has an account; it only stops the person waiting for an email
 * that was never sent and then clicking an older, dead link.
 */
export const AUTH_EMAIL_RATE_LIMIT_MESSAGE =
  'Too many account emails have been requested recently, so this one was not sent. Check your inbox and spam folder for the newest NarcoGuard link — only the newest works — or wait a while and request another.'

/**
 * A reset link can land on the wrong page with its session in the URL
 * fragment: GoTrue falls back to site_url (the homepage) when a redirect
 * target is not allowlisted, and older emails may point at other pages.
 * Any page that sees a recovery fragment forwards it, fragment intact, to
 * the recovery route that knows how to complete it. Expired email links
 * arrive as an otp_expired error fragment and get the same honest landing.
 * Returns null for every other fragment so ordinary anchors are untouched.
 */
export function recoveryFragmentTarget(hash: string, pathname: string): string | null {
  if (!hash || pathname === '/api/auth/recovery') return null
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const isRecovery = params.get('type') === 'recovery' && Boolean(params.get('access_token'))
  const isExpiredEmailLink = params.get('error_code') === 'otp_expired'
  if (!isRecovery && !isExpiredEmailLink) return null
  return `/api/auth/recovery#${params.toString()}`
}

/**
 * Page returned when a reset link arrives without a PKCE code. GoTrue puts the
 * short-lived recovery session in the URL fragment, which the browser never
 * sends to the server, so this page reads it, hands it to the server once in
 * a POST body, strips it from the address bar, and then moves to the reset
 * form. No token is logged, stored, or left in the URL.
 */
export function recoveryInterstitialHtml(): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Completing your password reset — NarcoGuard</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#020617;color:#fff;font-family:system-ui,sans-serif}main{max-width:28rem;padding:2rem;text-align:center}h1{font-size:1.5rem}a{color:#67e8f9}button{background:#06b6d4;color:#020617;border:0;border-radius:.5rem;padding:.75rem 1.25rem;font-weight:600;cursor:pointer}</style></head><body><main><h1>Completing your password reset…</h1><p id="status">Checking your reset link.</p><p id="expired" hidden>This reset link has expired or was already used. <a href="/auth?mode=reset">Request a new link</a> — the new link works in any browser — and open the newest one within an hour.</p><p id="transient" hidden>We could not check your reset link just now. Your link has not been used up.<br><br><button id="retry" type="button">Try again</button></p><noscript><p>JavaScript is needed to finish a password reset. <a href="/auth?mode=reset">Request a new link</a> and open it in a browser with JavaScript turned on.</p></noscript></main><script>(function(){var hash=new URLSearchParams(location.hash.slice(1));history.replaceState(null,'',location.pathname+location.search);var status=document.getElementById('status');var expired=document.getElementById('expired');var transient=document.getElementById('transient');var access=hash.get('access_token');var refresh=hash.get('refresh_token');function show(el){status.hidden=true;expired.hidden=true;transient.hidden=true;el.hidden=false}function attempt(){status.hidden=false;status.textContent='Checking your reset link.';expired.hidden=true;transient.hidden=true;fetch('/api/auth/recovery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({access_token:access,refresh_token:refresh})}).then(function(r){if(r.ok){location.replace('/auth/reset');return}if(r.status===401||r.status===403){show(expired)}else{show(transient)}}).catch(function(){show(transient)})}document.getElementById('retry').addEventListener('click',attempt);if(hash.get('error')||hash.get('type')!=='recovery'||!access||!refresh){show(expired);return}attempt()})();</script></body></html>`
}

export function isSameAuthOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true
  try { return new URL(origin).origin === new URL(request.url).origin } catch { return false }
}
