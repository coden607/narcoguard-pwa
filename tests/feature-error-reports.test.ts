import { strict as assert } from "node:assert"
import { test } from "node:test"
import {
  browserLabel,
  cleanReportText,
  isValidPagePath,
  validateErrorReport,
} from "../lib/error-reports"

test("report text is cleaned and capped; control characters are stripped", () => {
  assert.equal(cleanReportText("  The button did nothing  ", 1000), "The button did nothing")
  assert.equal(cleanReportText("line one\nline two", 1000), "line one\nline two")
  assert.equal(cleanReportText("a\u0007b", 1000), "ab")
  assert.equal(cleanReportText("", 1000), null)
  assert.equal(cleanReportText("x".repeat(1001), 1000), null)
  assert.equal(cleanReportText(42, 1000), null)
})

test("page paths are pathname-only: no query, hash, scheme or host", () => {
  assert.equal(isValidPagePath("/help"), true)
  assert.equal(isValidPagePath("/angel/life-compass"), true)
  assert.equal(isValidPagePath("/"), true)
  assert.equal(isValidPagePath("/help?x=1"), false)
  assert.equal(isValidPagePath("/help#top"), false)
  assert.equal(isValidPagePath("https://example.com/help"), false)
  assert.equal(isValidPagePath("/Help"), false)
  assert.equal(isValidPagePath(""), false)
  assert.equal(isValidPagePath(undefined), false)
})

test("browser labels are coarse; the raw user-agent string is never kept", () => {
  assert.equal(
    browserLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"),
    "Safari on iOS",
  )
  assert.equal(
    browserLabel("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36"),
    "Chrome on Android",
  )
  assert.equal(browserLabel(""), "Unknown browser on Unknown OS")
})

test("a report needs explicit consent and a description; nothing else is required", () => {
  const base = { message: "The save button did nothing.", pagePath: "/help", appVersion: "abc123", consent: true }
  const checked = validateErrorReport(base)
  assert.equal(checked.ok, true)
  if (checked.ok) {
    assert.equal(checked.report.message, "The save button did nothing.")
    assert.equal(checked.report.error_text, null)
    assert.equal(checked.report.browser, null)
  }
  assert.equal(validateErrorReport({ ...base, consent: false }).ok, false)
  assert.equal(validateErrorReport({ ...base, consent: undefined }).ok, false)
  assert.equal(validateErrorReport({ ...base, message: "  " }).ok, false)
  assert.equal(validateErrorReport({ ...base, pagePath: "/help?token=abc" }).ok, false)
  assert.equal(validateErrorReport({ ...base, appVersion: "" }).ok, false)
  assert.equal(validateErrorReport({ ...base, errorText: "x".repeat(2001) }).ok, false)
  assert.equal(validateErrorReport(null).ok, false)
  assert.equal(validateErrorReport("nope").ok, false)
})

test("optional fields pass through cleaned, and extra fields are dropped", () => {
  const checked = validateErrorReport({
    message: "Crash on open.",
    errorText: "TypeError: undefined",
    pagePath: "/stability",
    appVersion: "abc123",
    browser: "Chrome on Android",
    name: "Steve",
    location: "42.1,-75.9",
    consent: true,
  })
  assert.equal(checked.ok, true)
  if (checked.ok) {
    assert.equal(checked.report.error_text, "TypeError: undefined")
    assert.equal(checked.report.browser, "Chrome on Android")
    assert.equal("name" in checked.report, false)
    assert.equal("location" in checked.report, false)
  }
})
