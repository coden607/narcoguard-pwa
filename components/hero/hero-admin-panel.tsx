"use client"
import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"

type AdminHero = { authUserId: string; shortId: string; passedAt: string; expiresAt: string; naloxoneReady: boolean; onCall: boolean; verification: string | null }

// Visible only to the signed-in owner account (server enforces). Approving a
// Hero is what lets them receive real alerts under steve-approved.
export function HeroAdminPanel() {
  const [heroes, setHeroes] = useState<AdminHero[] | null>(null)
  const [note, setNote] = useState("")
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/heroes/admin", { cache: "no-store" })
      if (!r.ok) return
      const body = await r.json() as { heroes?: AdminHero[] }
      setHeroes(body.heroes ?? [])
    } catch { /* non-admins see nothing */ }
  }, [])
  useEffect(() => { const t = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(t) }, [load])
  if (!heroes) return null
  const act = async (authUserId: string, action: "approve" | "revoke") => {
    const r = await fetch("/api/heroes/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, authUserId }) })
    const body = await r.json().catch(() => ({})) as { error?: string }
    setNote(r.ok ? (action === "approve" ? "Hero approved — they can now receive real alerts when available." : "Approval revoked.") : body.error ?? "Could not save.")
    await load()
  }
  return (
    <section className="rounded-xl border p-5 space-y-3" data-testid="hero-admin">
      <h2 className="text-xl font-semibold">Hero approvals (owner only)</h2>
      <p className="text-sm text-muted-foreground">Enrolled Heroes below. Confirm who each person is out-of-band (training, naloxone in hand) before approving — approval lets real emergency alerts reach them. 911 stays primary.</p>
      {heroes.length === 0 && <p className="text-sm">No enrolled Heroes yet.</p>}
      {heroes.map((h) => (
        <div key={h.authUserId} className="flex flex-wrap items-center gap-2 rounded border p-3 text-sm">
          <span>Hero {h.shortId} · cert to {new Date(h.expiresAt).toLocaleDateString()} · naloxone {h.naloxoneReady ? "ready" : "not attested"} · {h.onCall ? "on call" : "off call"} · <strong>{h.verification ?? "not approved"}</strong></span>
          {h.verification === "steve-approved"
            ? <Button size="sm" variant="destructive" onClick={() => void act(h.authUserId, "revoke")}>Revoke</Button>
            : <Button size="sm" onClick={() => void act(h.authUserId, "approve")}>Approve</Button>}
        </div>
      ))}
      {note && <p role="status" className="text-sm">{note}</p>}
    </section>
  )
}
