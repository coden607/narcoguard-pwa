import { expect, test } from "@playwright/test"
import "./accessibility-update.spec"
import "./auth-recovery.spec"
import "./planning.spec"
import "./offline-pending.spec"
import "./emergency-layout.spec"
import "./resource-discovery.spec"
import "./resource-governance.spec"
import "./emergency-offline.spec"
import "./life-compass-browser.spec"
import "./functional-setup.spec"
import "./theme-showcase.spec"

test.describe("PWA production flow", () => {
  test("serves a valid install manifest and icons", async ({ page, request }) => {
    await page.goto("/")

    const manifestHref = await page.locator('link[rel="manifest"]').getAttribute("href")
    expect(manifestHref).toBe("/manifest.webmanifest")

    const response = await request.get(manifestHref!)
    expect(response.ok()).toBeTruthy()
    expect(response.headers()["content-type"]).toContain("application/manifest+json")

    const manifest = await response.json()
    expect(manifest.start_url).toBe("/")
    expect(manifest.display).toBe("standalone")
    expect(manifest.shortcuts.map((shortcut: { url: string }) => shortcut.url)).toEqual(["/ar", "/help", "/calm"])
    expect(manifest.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ src: "/icon-192.png?v=9", sizes: "192x192" }),
        expect.objectContaining({ src: "/icon-512.png?v=9", sizes: "512x512" }),
      ]),
    )

    for (const icon of manifest.icons) {
      const iconResponse = await request.get(icon.src)
      expect(iconResponse.ok(), `${icon.src} should load`).toBeTruthy()
      expect(iconResponse.headers()["content-type"]).toContain("image/png")
    }
  })

  test("registers and activates the root service worker", async ({ page }) => {
    await page.goto("/")
    const registration = await page.evaluate(async () => {
      const timeoutPromise: Promise<never> = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Service worker registration timeout")), 10000),
      )
      try {
        const ready = (await Promise.race([navigator.serviceWorker.ready, timeoutPromise])) as ServiceWorkerRegistration
        return { scope: ready.scope, scriptURL: ready.active?.scriptURL }
      } catch (error) {
        console.error("Service worker error:", error)
        const registrations = await navigator.serviceWorker.getRegistrations()
        console.error("Registrations found:", registrations.length)
        throw error
      }
    })

    expect(registration.scope).toMatch(/^https?:\/\/[^/]+\/$/)
    expect(registration.scriptURL).toMatch(/^https?:\/\/[^/]+\/sw\.js$/)
  })

  test("serves the offline fallback after installation", async ({ page, context }) => {
    await page.goto("/")
    await page.evaluate(async () => {
      const timeoutPromise: Promise<never> = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Service worker registration timeout")), 10000),
      )
      try {
        await Promise.race([navigator.serviceWorker.ready, timeoutPromise])
      } catch (error) {
        console.error("Service worker error:", error)
        const registrations = await navigator.serviceWorker.getRegistrations()
        console.error("Registrations found:", registrations.length)
        throw error
      }
    })
    await page.reload()
    // A ready registration can exist before this page is controlled by it.
    await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith("/sw.js"))
    expect(await page.evaluate(async () => Boolean(await caches.match("/offline.html")))).toBe(true)

    await context.setOffline(true)
    await page.goto("/offline-check")
    await expect(page.getByRole("heading", { name: "You're Offline" })).toBeVisible()
    await context.setOffline(false)
  })

  test("Guardian needs planner requires consent and can be paused and erased", async ({ page }) => {
    await page.goto("/stability")
    await expect(page.getByRole("heading", { name: "Guardian Stability" })).toBeVisible()
    await expect(page.getByLabel("Food status")).toHaveCount(0)

    await page.getByRole("button", { name: "Enable my private planner" }).click()
    await page.getByLabel("Food status").selectOption("needs-help")
    await page.getByLabel("Hours slept last night").fill("7")
    await expect(page.getByRole("link", { name: "Find local help through 211", exact: true }).first()).toBeVisible()
    await page.getByLabel("Task or appointment").fill("Visit pantry")
    await page.getByLabel("Plan time").fill("09:00")
    await page.getByLabel("Plan location").fill("Community pantry")
    await page.getByLabel("Plan need").selectOption("food")
    await page.getByRole("button", { name: "Add to plan" }).click()
    await expect(page.getByText(/Tomorrow: Visit pantry at 09:00\./)).toBeVisible()
    await expect(page.getByText(/appointment at/)).toBeVisible()

    await page.getByRole("button", { name: "Pause" }).click()
    await expect(page.getByLabel("Food status")).toBeDisabled()
    await page.reload()
    await expect(page.getByLabel("Food status")).toBeDisabled()
    await page.getByRole("button", { name: "Resume" }).click()
    await expect(page.getByLabel("Food status")).toHaveValue("needs-help")

    page.once("dialog", (dialog) => dialog.accept())
    await page.getByRole("button", { name: "Erase all Guardian data" }).click()
    await expect(page.getByRole("button", { name: "Enable my private planner" })).toBeVisible()
  })
})

test('watch, account and support reflow on narrow zoomed displays', async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 720 })
  for (const path of ['/auth', '/account', '/watch', '/fund']) {
    await page.goto(path)
    const width = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }))
    expect(width.page, `${path} should fit the viewport`).toBeLessThanOrEqual(width.viewport + 1)
    await expect(page.getByRole('button', { name: 'Toggle navigation' })).toBeInViewport()
  }
  const image = page.locator('img[src*="ng-rev5-hero-titanium"]').first()
  await expect(image).toBeVisible()
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
})

test('the complete primary watch board retains its full aspect ratio on iPhone widths', async ({ page }) => {
  for (const width of [280, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/watch')
    const board = page.getByTestId('rev5-primary-visuals').locator('img').first()
    await expect(board).toBeVisible()
    const dimensions = await board.evaluate((img: HTMLImageElement) => ({
      width: img.getBoundingClientRect().width,
      height: img.getBoundingClientRect().height,
      parentHeight: img.parentElement!.getBoundingClientRect().height,
    }))
    expect(dimensions.height / dimensions.width).toBeCloseTo(720 / 1280, 2)
    expect(dimensions.parentHeight).toBeGreaterThanOrEqual(dimensions.height)
    await expect(page.getByRole('link', { name: 'Open full-size concept render' })).toHaveAttribute('href', /rev=titanium-solar-2026-11-18/)
  }
})

test('the public watch page shows no engineering figures', async ({ page }) => {
  await page.goto('/watch')
  await expect(page.getByRole('heading', { name: 'Two size concepts' })).toBeVisible()
  const text = await page.locator('main').innerText()
  expect(text).not.toMatch(/\bmAh\b|\b\d+(\.\d+)? ?mm\b|part number|bill of materials|\bBOM\b/i)
  await expect(page.locator('img[src*="rev5-blueprint"]')).toHaveCount(0)
})

test("an unknown page still offers Call 911 and the overdose steps (#296)", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist")
  expect(response?.status()).toBe(404)
  await expect(page.getByTestId("fallback-911")).toHaveAttribute("href", "tel:911")
  await expect(page.getByText("Give naloxone (Narcan)", { exact: false }).first()).toBeVisible()
})
