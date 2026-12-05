import { json } from "@/lib/api-helpers"

/**
 * Contact texts are off: no SMS/verification provider is configured,
 * so the invite -> verify -> consent flow cannot complete end to end. Invite and
 * pairing-code signing still work server-side (see /api/contacts/invite and
 * /api/contacts/pair) for when a provider is wired; until then the contacts screen
 * reports the feature as off, exactly as before.
 */
export function GET() {
  return json({ available: false })
}
