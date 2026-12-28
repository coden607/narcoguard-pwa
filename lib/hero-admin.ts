// Steve-only Hero approval. HERO_ADMIN_EMAILS (comma-separated) overrides the
// default owner account. Approval is never automatic: a signed-in admin must
// explicitly approve each enrolled Hero before they receive real alerts under
// the default "steve-approved" verification requirement.
export function heroAdminEmails(env: Record<string, string | undefined> = process.env): string[] {
  const raw = env.HERO_ADMIN_EMAILS?.trim()
  const list = raw ? raw.split(",") : ["coden607@gmail.com"]
  return list.map((e) => e.trim().toLowerCase()).filter(Boolean)
}
export function isHeroAdmin(email: string | undefined | null, env: Record<string, string | undefined> = process.env): boolean {
  if (!email) return false
  return heroAdminEmails(env).includes(email.trim().toLowerCase())
}
