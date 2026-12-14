"use client"

import { useEffect } from "react"
import { recoveryFragmentTarget } from "@/lib/auth-recovery"

/**
 * A password-reset link can land on the wrong page with its session in the
 * URL fragment — GoTrue falls back to site_url (the homepage) when a
 * redirect target is not allowlisted, and older emails may point elsewhere.
 * Without this, the person is stranded on that page with no reset form and
 * the tokens sitting in the address bar. Forward any recovery fragment to
 * the recovery route that completes it. Ordinary anchors are untouched.
 */
export function RecoveryFragmentRescue() {
  useEffect(() => {
    const target = recoveryFragmentTarget(window.location.hash, window.location.pathname)
    if (target) window.location.replace(target)
  }, [])
  return null
}
