import { clientKey, isSameOrigin, json, readJson } from "@/lib/api-helpers"
import { validateErrorReport } from "@/lib/error-reports"
import { serviceRest } from "@/lib/supabase-auth"

export const dynamic = "force-dynamic"

const recent = new Map<string, number[]>()
const limited = (key: string, max = 3, windowMs = 60 * 60 * 1000) => {
  const now = Date.now()
  const hits = (recent.get(key) ?? []).filter((at) => now - at < windowMs)
  hits.push(now)
  recent.set(key, hits)
  if (recent.size > 5000) recent.delete(recent.keys().next().value as string)
  return hits.length > max
}

const unavailable = () => json({ error: "Error reporting is not switched on yet." }, 503)

/**
 * Consent-based error reports. No account needed and nothing is captured
 * automatically: the person fills in the form, ticks consent, and presses
 * send. The route validates consent and the payload shape, then writes
 * server-side with the service role. Reports are read by the team in the
 * Supabase dashboard; there is no public read path.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return json({ error: "Cross-origin request rejected" }, 403)
  if (limited(clientKey(request))) return json({ error: "Too many reports. Try again later." }, 429)
  const body = await readJson(request)
  const checked = validateErrorReport(body)
  if (!checked.ok) return json({ error: checked.error }, 400)
  try {
    const insert = await serviceRest("error_reports", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(checked.report),
    })
    if (!insert.ok) return unavailable()
    const [row] = (await insert.json()) as { id: string }[]
    if (!row?.id) return unavailable()
    return json({ id: row.id, status: "open" }, 201)
  } catch {
    return unavailable()
  }
}
