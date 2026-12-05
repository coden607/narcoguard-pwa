import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { RECOVERY_MAX_AGE_SECONDS, RECOVERY_TOKEN_COOKIE, RECOVERY_VERIFIER_COOKIE, isSameAuthOrigin, recoveryInterstitialHtml } from '@/lib/auth-recovery'
import { exchangeCode, validateRecoverySession } from '@/lib/supabase-auth'

export const dynamic = 'force-dynamic'

const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }

/**
 * Completes a password-reset link. Two shapes arrive here:
 * - `?code=` (links sent before the PKCE removal): exchanged with the verifier
 *   cookie from the browser that requested the reset.
 * - No code (current links): GoTrue put the short-lived recovery session in the
 *   URL fragment, which the browser never sends to the server. This route
 *   returns a page that reads the fragment, hands the tokens to POST below
 *   once, strips them from the address bar, and moves to the reset form.
 *   That is what makes the link work when opened in a mail app or a different
 *   browser than the requester. No token is logged or left in the URL.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  if (url.searchParams.has('error')) {
    const response = NextResponse.redirect(new URL('/auth/reset?error=expired', url.origin))
    response.headers.set('Cache-Control', headers['Cache-Control'])
    response.headers.set('Referrer-Policy', headers['Referrer-Policy'])
    return response
  }
  const code = url.searchParams.get('code')
  if (!code) {
    return new NextResponse(recoveryInterstitialHtml(), { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } })
  }
  const store = await cookies()
  const verifier = store.get(RECOVERY_VERIFIER_COOKIE)?.value
  store.delete({ name: RECOVERY_VERIFIER_COOKIE, path: '/api/auth' })
  let valid = false
  try {
    if (verifier) {
      const session = await exchangeCode(code, verifier)
      if (session?.access_token) {
        store.set(RECOVERY_TOKEN_COOKIE, session.access_token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/api/auth/password', maxAge: Math.min(RECOVERY_MAX_AGE_SECONDS, session.expires_in ?? RECOVERY_MAX_AGE_SECONDS) })
        valid = true
      }
    }
  } catch { /* Expired or unusable links show the same safe recovery state. */ }
  const response = NextResponse.redirect(new URL(valid ? '/auth/reset' : '/auth/reset?error=expired', url.origin))
  response.headers.set('Cache-Control', headers['Cache-Control'])
  response.headers.set('Referrer-Policy', headers['Referrer-Policy'])
  return response
}

/** Turns fragment recovery tokens from the interstitial page into the httpOnly reset cookie. */
export async function POST(request: Request) {
  if (!isSameAuthOrigin(request)) return NextResponse.json({ error: 'Cross-origin request rejected' }, { status: 403, headers })
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'This reset link has expired or was already used. Request a new link.' }, { status: 401, headers })
  }
  const accessToken = (body as { access_token?: unknown })?.access_token
  const refreshToken = (body as { refresh_token?: unknown })?.refresh_token
  if (typeof accessToken !== 'string' || !accessToken || typeof refreshToken !== 'string' || !refreshToken) {
    return NextResponse.json({ error: 'This reset link has expired or was already used. Request a new link.' }, { status: 401, headers })
  }
  const userId = await validateRecoverySession(accessToken)
  if (!userId) return NextResponse.json({ error: 'This reset link has expired or was already used. Request a new link.' }, { status: 401, headers })
  const store = await cookies()
  store.set(RECOVERY_TOKEN_COOKIE, accessToken, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/api/auth/password', maxAge: RECOVERY_MAX_AGE_SECONDS })
  return NextResponse.json({ ok: true }, { headers })
}
