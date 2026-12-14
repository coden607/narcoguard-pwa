import assert from 'node:assert/strict'
import { test } from 'node:test'
import { safeAuthDestination, recoveryNotice, recoveryInterstitialHtml, recoveryFragmentTarget, AUTH_EMAIL_COOLDOWN_SECONDS, AUTH_EMAIL_RATE_LIMIT_MESSAGE } from '../lib/auth-recovery'
import { emailLinkOrigin } from '../lib/auth-origin'
import { requestPasswordReset, updatePassword } from '../lib/supabase-auth'

test('return destinations retain safe local paths and reject redirect tricks and token URLs', () => {
  assert.equal(safeAuthDestination('/account'), '/account')
  assert.equal(safeAuthDestination('/watch?size=40'), '/watch?size=40')
  for (const target of ['https://evil.test', '//evil.test', '/\\evil.test', '/%2f%2fevil.test', '/auth/reset', '/api/auth', '/account?access_token=secret', '/watch?%74oken=abc', '/watch?%70assword=abc']) {
    assert.equal(safeAuthDestination(target), '/account', target)
  }
  assert.ok(AUTH_EMAIL_COOLDOWN_SECONDS >= 60)
  assert.match(recoveryNotice('resend-signup'), /If/)
  assert.match(recoveryNotice('reset-password'), /If/)
})

test('password recovery uses a bearer-only reset link, no PKCE verifier, and a trusted callback', async () => {
  const original = globalThis.fetch
  process.env.SUPABASE_URL = 'https://example.supabase.co'
  process.env.SUPABASE_ANON_KEY = 'test-key'
  const calls: { url: string; init?: RequestInit }[] = []
  try {
    globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return Response.json({}) }
    // No code_challenge: the link is usually opened in a mail app or a different
    // browser than the requester, where the PKCE verifier cookie does not exist.
    await requestPasswordReset('test@example.org', 'https://app.test/api/auth/recovery')
    assert.equal(new URL(calls[0].url).searchParams.get('redirect_to'), 'https://app.test/api/auth/recovery')
    assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { email: 'test@example.org' })
    await updatePassword('private-token', 'new-password')
    assert.equal(new Headers(calls[1].init?.headers).get('Authorization'), 'Bearer private-token')
    assert.equal(calls[1].url.includes('private-token'), false)
    globalThis.fetch = async () => Response.json({ error_code: 'session_expired', msg: 'expired' }, { status: 401 })
    assert.equal((await updatePassword('expired-token', 'new-password'))?.status, 401)
  } finally { globalThis.fetch = original; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_ANON_KEY }
})

test('a recovery session is confirmed against GoTrue before it becomes a reset cookie', async () => {
  const { validateRecoverySession } = await import('../lib/supabase-auth')
  const original = globalThis.fetch
  process.env.SUPABASE_URL = 'https://example.supabase.co'
  process.env.SUPABASE_ANON_KEY = 'test-key'
  try {
    globalThis.fetch = async () => Response.json({ id: 'user-1', email: 'test@example.org' })
    assert.equal(await validateRecoverySession('good-token'), 'user-1')
    globalThis.fetch = async () => Response.json({ msg: 'expired' }, { status: 401 })
    assert.equal(await validateRecoverySession('bad-token'), null)
    globalThis.fetch = async () => { throw new Error('network down') }
    assert.equal(await validateRecoverySession('good-token'), null)
    assert.equal(await validateRecoverySession(''), null)
  } finally { globalThis.fetch = original; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_ANON_KEY }
})

test('the recovery interstitial hands fragment tokens to the server once and moves to the reset form', () => {
  const html = recoveryInterstitialHtml()
  assert.match(html, /fetch\('\/api\/auth\/recovery'/)
  assert.match(html, /location\.replace\('\/auth\/reset'\)/)
  assert.match(html, /history\.replaceState/)
  assert.match(html, /Request a new link/)
  assert.doesNotMatch(html, /access_token=/)
  // The fragment is stripped before anything else can leak it, a transient
  // failure offers a retry instead of a false "expired", and no-JS visitors
  // get honest guidance instead of a stuck spinner.
  assert.ok(html.indexOf('history.replaceState') < html.indexOf("fetch('/api/auth/recovery'"))
  assert.match(html, /id="retry"/)
  assert.match(html, /<noscript>/)
  assert.match(html, /within an hour/)
  assert.doesNotMatch(html, /10 minutes/)
  assert.match(recoveryNotice('reset-password'), /within an hour/)
  assert.match(recoveryNotice('reset-password'), /newest link/)
  assert.match(AUTH_EMAIL_RATE_LIMIT_MESSAGE, /not sent/)
  assert.doesNotMatch(AUTH_EMAIL_RATE_LIMIT_MESSAGE, /account exists|no account/i)
})

test('email links always land on the canonical site in production, whatever host asked', () => {
  const previous = process.env.NODE_ENV
  try {
    Object.assign(process.env, { NODE_ENV: 'production' })
    // A preview-deployment redirect target is not allowlisted in Supabase;
    // GoTrue would fall back to the homepage and strand the reset session.
    assert.equal(emailLinkOrigin(new Request('https://narcoguard-pwa-git-fix-stephens-projects-8fbc16d0.vercel.app/api/auth')), 'https://www.narcoguard.app')
    assert.equal(emailLinkOrigin(new Request('https://narcoguard.app/api/auth')), 'https://www.narcoguard.app')
    assert.equal(emailLinkOrigin(new Request('https://narcoguard-pwa.vercel.app/api/auth')), 'https://www.narcoguard.app')
    assert.equal(emailLinkOrigin(new Request('https://www.narcoguard.app/api/auth')), 'https://www.narcoguard.app')
    assert.equal(emailLinkOrigin(new Request('http://localhost:3000/api/auth')), 'http://localhost:3000')
    Object.assign(process.env, { NODE_ENV: 'development' })
    assert.equal(emailLinkOrigin(new Request('https://preview.example.test/api/auth')), 'https://preview.example.test')
  } finally {
    if (previous === undefined) delete (process.env as Record<string, string | undefined>).NODE_ENV
    else Object.assign(process.env, { NODE_ENV: previous })
  }
})

test('a recovery fragment stranded on the wrong page is forwarded to the recovery route', () => {
  const fragment = '#access_token=tok&refresh_token=ref&type=recovery'
  assert.equal(recoveryFragmentTarget(fragment, '/'), '/api/auth/recovery#access_token=tok&refresh_token=ref&type=recovery')
  assert.equal(recoveryFragmentTarget(fragment, '/auth'), '/api/auth/recovery#access_token=tok&refresh_token=ref&type=recovery')
  assert.equal(recoveryFragmentTarget(fragment, '/auth/reset'), '/api/auth/recovery#access_token=tok&refresh_token=ref&type=recovery')
  // Expired email links land with an otp_expired error fragment.
  assert.match(recoveryFragmentTarget('#error=access_denied&error_code=otp_expired', '/') ?? '', /^\/api\/auth\/recovery#/)
  // Ordinary anchors and other auth fragments are left alone.
  assert.equal(recoveryFragmentTarget('#section-2', '/'), null)
  assert.equal(recoveryFragmentTarget('#access_token=tok&type=signup', '/'), null)
  assert.equal(recoveryFragmentTarget('#access_token=tok', '/'), null)
  assert.equal(recoveryFragmentTarget('', '/'), null)
  assert.equal(recoveryFragmentTarget(fragment, '/api/auth/recovery'), null)
})
