import assert from "node:assert/strict"
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

// Feature audit (Dec 2026): /emergency was linked from the password-reset and
// resource-review screens but no such route existed, so "Emergency help without
// an account" landed on the 404 page. These tests keep every internal link
// pointed at a real route (or a configured redirect) so that class of break
// cannot come back silently.

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (/\.(tsx|ts)$/.test(entry)) out.push(path)
  }
  return out
}

function pageRoutes(): Set<string> {
  const routes = new Set<string>()
  const visit = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry)
      if (statSync(path).isDirectory()) visit(path)
      else if (entry === "page.tsx") routes.add(dir === "app" ? "/" : `/${dir.slice(4)}`)
    }
  }
  visit("app")
  return routes
}

test("every internal href points at a real page route or a configured redirect", () => {
  const routes = pageRoutes()
  const config = readFileSync("next.config.mjs", "utf8")
  const redirectSources = new Set([...config.matchAll(/source:\s*"([^"]+)"/g)].map((m) => m[1]))
  const broken: string[] = []
  for (const file of [...walk("app"), ...walk("components")]) {
    const source = readFileSync(file, "utf8")
    for (const match of source.matchAll(/href=(?:\{`|\{?"|")(\/[^"`\s${}]*)/g)) {
      const target = match[1].split("?")[0].split("#")[0].replace(/\/$/, "") || "/"
      if (target.startsWith("/api/") || target.startsWith("/images/")) continue
      if (/\.[a-z0-9]+$/i.test(target)) {
        if (!existsSync(join("public", target))) broken.push(`${file} -> ${target} (missing public file)`)
        continue
      }
      if (!routes.has(target) && !redirectSources.has(target)) broken.push(`${file} -> ${target}`)
    }
  }
  assert.deepEqual(broken, [])
})

test("old /emergency and /resources names redirect instead of 404ing", () => {
  const config = readFileSync("next.config.mjs", "utf8")
  assert.match(config, /source:\s*"\/emergency",\s*destination:\s*"\/bystander"/)
  assert.match(config, /source:\s*"\/resources",\s*destination:\s*"\/help"/)
  const reset = readFileSync("app/auth/reset/page.tsx", "utf8")
  assert.match(reset, /href="\/bystander">Emergency help without an account/)
  const review = readFileSync("components/resources/review-panel.tsx", "utf8")
  assert.match(review, /href="\/bystander"[^>]*>Open emergency guidance/)
})

test("auth page honestly labels switched-off providers and accounts", () => {
  const source = readFileSync("app/auth/page.tsx", "utf8")
  // Buttons stay hidden until credentials exist (server-gated), and the page
  // now says so in plain words instead of silently omitting them.
  assert.match(source, /Google and Apple sign-in are not switched on yet\. Use email below\./)
  assert.match(source, /Accounts are not switched on yet, so sign-in and sign-up cannot work right now\./)
  assert.match(source, /setAccountsAvailable\(data\.available !== false\)/)
  // The form cannot be submitted into a 503 when accounts are off.
  assert.match(source, /disabled=\{!online \|\| busy \|\| !accountsAvailable/)
  // The apple-off notice no longer sends people to a Google button that may not exist.
  assert.doesNotMatch(source, /Apple sign-in is not switched on yet\. Use Google/)
})
