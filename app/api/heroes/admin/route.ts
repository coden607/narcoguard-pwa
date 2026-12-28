import { isSameOrigin, json, readJson } from "@/lib/api-helpers"
import { isHeroAdmin } from "@/lib/hero-admin"
import { getAuthContext, heroServerRest } from "@/lib/supabase-auth"

export const dynamic = "force-dynamic"

async function requireAdmin() {
  const auth = await getAuthContext().catch(() => null)
  if (!auth) return { error: json({ error: "Sign in first." }, 401) }
  if (!isHeroAdmin(auth.user.email)) return { error: json({ error: "Hero approvals are restricted to the NarcoGuard owner." }, 403) }
  return { auth }
}

// Lists enrolled Heroes awaiting / holding approval. No emails or locations:
// Steve identifies people he recruited by the short id + cert dates, and
// confirms identity out-of-band before approving.
export async function GET() {
  const gate = await requireAdmin()
  if ("error" in gate) return gate.error
  const [certs, vers] = await Promise.all([
    heroServerRest("hero_certifications?select=auth_user_id,passed_at,expires_at,enrolled,naloxone_ready,on_call&enrolled=eq.true&order=passed_at.desc&limit=200").catch(() => null),
    heroServerRest("hero_verifications?select=auth_user_id,level,approved_at,approved_by&limit=500").catch(() => null),
  ])
  if (!certs?.ok) return json({ error: "Hero list unavailable." }, 503)
  const levelById = new Map<string, { level: string; approved_at: string | null }>()
  if (vers?.ok) for (const r of await vers.json() as { auth_user_id: string; level: string; approved_at: string | null }[]) levelById.set(r.auth_user_id, r)
  const heroes = (await certs.json() as Record<string, unknown>[]).map((r) => ({
    authUserId: r.auth_user_id,
    shortId: String(r.auth_user_id).slice(0, 8),
    passedAt: r.passed_at, expiresAt: r.expires_at,
    naloxoneReady: r.naloxone_ready === true, onCall: r.on_call === true,
    verification: levelById.get(String(r.auth_user_id))?.level ?? null,
    approvedAt: levelById.get(String(r.auth_user_id))?.approved_at ?? null,
  }))
  return json({ admin: true, heroes, pending: heroes.filter((h) => h.verification !== "steve-approved" && h.verification !== "id-verified").length })
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return json({ error: "Cross-origin request rejected" }, 403)
  const gate = await requireAdmin()
  if ("error" in gate) return gate.error
  const body = await readJson(request)
  const target = typeof body?.authUserId === "string" ? body.authUserId : ""
  if (!/^[0-9a-f-]{36}$/i.test(target)) return json({ error: "Hero id is missing." }, 400)
  if (body?.action === "approve") {
    const now = new Date().toISOString()
    const res = await heroServerRest("hero_verifications?on_conflict=auth_user_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ auth_user_id: target, level: "steve-approved", approved_by: gate.auth.user.email, approved_at: now, note: "Approved in NarcoGuard hero admin", updated_at: now }),
    }).catch(() => null)
    if (!res?.ok) return json({ error: "Approval could not be saved." }, 503)
    return json({ approved: true, authUserId: target })
  }
  if (body?.action === "revoke") {
    const res = await heroServerRest(`hero_verifications?auth_user_id=eq.${encodeURIComponent(target)}`, { method: "DELETE" }).catch(() => null)
    if (!res?.ok) return json({ error: "Revoke could not be saved." }, 503)
    return json({ revoked: true, authUserId: target })
  }
  return json({ error: "Unknown action." }, 400)
}
