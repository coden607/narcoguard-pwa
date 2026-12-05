import assert from 'node:assert/strict'
import { test } from 'node:test'
import { signUp, signIn } from '../lib/supabase-auth'

test('confirmation-required signup recognizes the raw Auth user response', async () => {
  const original = globalThis.fetch
  process.env.SUPABASE_URL = 'https://example.supabase.co'
  process.env.SUPABASE_ANON_KEY = 'test-key'
  try {
    globalThis.fetch = async () => Response.json({ id: 'user-1', email: 'test@example.org', confirmation_sent_at: '2026-10-15' })
    const result = await signUp('test@example.org', 'password123', 'Test')
    assert.equal(result.user?.id, 'user-1')
    assert.equal(result.session, null)
    assert.equal(result.error, null)
    globalThis.fetch = async () => Response.json({ access_token: 'access', refresh_token: 'refresh', user: { id: 'user-1' } })
    assert.equal((await signIn('test@example.org', 'password123')).session?.access_token, 'access')
    globalThis.fetch = async () => Response.json({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, { status: 400 })
    assert.equal((await signIn('test@example.org', 'wrong')).error?.code, 'invalid_credentials')
  } finally { globalThis.fetch = original; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_ANON_KEY }
})

test('a profile service outage does not turn a valid login into an auth failure', async () => {
  const { ensureProfile } = await import('../lib/supabase-auth')
  const original = globalThis.fetch
  process.env.SUPABASE_URL = 'https://example.supabase.co'
  process.env.SUPABASE_ANON_KEY = 'test-key'
  try {
    globalThis.fetch = async () => { throw new Error('Profile service unavailable') }
    await assert.doesNotReject(ensureProfile({ access_token: 'access', refresh_token: 'refresh', user: { id: 'user-1', email: 'test@example.org' } }, 'Test'))
  } finally { globalThis.fetch = original; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_ANON_KEY }
})

test('a Supabase transport failure is logged server-side so a broken auth backend is visible in function logs', async () => {
  const original = globalThis.fetch
  const originalError = console.error
  const logged: unknown[][] = []
  console.error = (...args: unknown[]) => { logged.push(args) }
  process.env.SUPABASE_URL = 'https://example.supabase.co'
  process.env.SUPABASE_ANON_KEY = 'test-key'
  try {
    globalThis.fetch = async () => { throw new TypeError('fetch failed') }
    await assert.rejects(signIn('test@example.org', 'password123'))
    assert.ok(logged.some((args) => String(args[0]).includes('[auth]') && args.join(' ').includes('/auth/v1/token')), `logged: ${JSON.stringify(logged)}`)
    // The log carries the failing path and the error kind only — never the
    // request body, email, or token.
    assert.ok(!logged.flat().join(' ').includes('test@example.org'))
    assert.ok(!logged.flat().join(' ').includes('password123'))
  } finally { globalThis.fetch = original; console.error = originalError; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_ANON_KEY }
})
