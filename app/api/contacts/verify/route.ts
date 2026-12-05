import { json } from "@/lib/api-helpers"

/**
 * Contact-side consent. Off with the rest of text alerts: number verification needs an
 * SMS provider and none is configured, so no code can be sent or
 * checked. Invite and pairing-code signing still work (see /api/contacts/invite and
 * /api/contacts/pair); verification needs a provider to be wired first.
 */
export async function POST() {
  return json({ available: false, error: "Text alerts are not switched on yet." }, 503)
}
