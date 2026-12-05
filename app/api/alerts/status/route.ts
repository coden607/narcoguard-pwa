import { json } from "@/lib/api-helpers"

/**
 * Delivery status for contact texts. Off with the rest of text alerts: no SMS provider
 * is configured, so no texts are sent and there is nothing to look up.
 */
export async function POST() {
  return json({ available: false, error: "Text alerts are not switched on yet." }, 503)
}
