import { json } from "@/lib/api-helpers"

/**
 * Contact text alerts are off: no SMS provider is configured.
 * This route stays so callers get an honest off-state instead of a 404. Invite and
 * pairing-code signing still work (see /api/contacts/invite and /api/contacts/pair);
 * sending needs a texting provider to be wired first.
 */
export async function POST() {
  return json({ available: false, error: "Text alerts are not switched on yet." }, 503)
}
