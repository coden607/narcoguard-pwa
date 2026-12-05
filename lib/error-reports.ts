// Consent-based error reports. Nothing is captured automatically: a report is
// sent only when the person opens the form, ticks consent, and presses send.
// The payload is deliberately small — words, error text, page path (no query),
// app version, coarse browser label — and never names, health, location,
// contacts or anything that identifies the person.

export const ERROR_REPORT_MESSAGE_MAX = 1000
export const ERROR_REPORT_TEXT_MAX = 2000

/** Plain text, control characters stripped (newlines kept), capped at max. */
export function cleanReportText(input: unknown, max: number): string | null {
  if (typeof input !== "string") return null
  const text = input
    .replace(/[^\P{C}\n\t]/gu, "")
    .replace(/[ \t]+/g, " ")
    .trim()
  if (!text || text.length > max) return null
  return text
}

/** Pathname only: no query string, hash, scheme or host, so no personal data can ride along. */
export function isValidPagePath(value: unknown): value is string {
  return typeof value === "string" && /^\/[a-z0-9/_-]{0,200}$/.test(value)
}

/** Coarse browser label from a user-agent string; the raw string is never sent. */
export function browserLabel(userAgent: string): string {
  const ua = userAgent || ""
  const os = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "Unknown OS"
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : /Firefox\//.test(ua)
            ? "Firefox"
            : "Unknown browser"
  return `${browser} on ${os}`
}

export type ErrorReport = {
  message: string
  error_text: string | null
  page_path: string
  app_version: string
  browser: string | null
}

export function validateErrorReport(
  body: unknown,
): { ok: true; report: ErrorReport } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Provide a report to send." }
  const input = body as Record<string, unknown>
  if (input.consent !== true) return { ok: false, error: "Tick the consent box to send an error report." }
  const message = cleanReportText(input.message, ERROR_REPORT_MESSAGE_MAX)
  if (!message) return { ok: false, error: "Describe what went wrong in a few words." }
  const errorText = input.errorText === undefined || input.errorText === null || input.errorText === ""
    ? null
    : cleanReportText(input.errorText, ERROR_REPORT_TEXT_MAX)
  if (input.errorText !== undefined && input.errorText !== null && input.errorText !== "" && !errorText) {
    return { ok: false, error: "Keep the error text under 2000 characters." }
  }
  if (!isValidPagePath(input.pagePath)) return { ok: false, error: "The page could not be identified." }
  const appVersion = cleanReportText(input.appVersion, 128)
  if (!appVersion) return { ok: false, error: "The app version could not be identified." }
  const browser = input.browser === undefined || input.browser === null || input.browser === ""
    ? null
    : cleanReportText(input.browser, 120)
  if (input.browser !== undefined && input.browser !== null && input.browser !== "" && !browser) {
    return { ok: false, error: "The browser could not be identified." }
  }
  return { ok: true, report: { message, error_text: errorText, page_path: input.pagePath as string, app_version: appVersion, browser } }
}
