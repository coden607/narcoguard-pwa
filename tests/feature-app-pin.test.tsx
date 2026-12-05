import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { renderToStaticMarkup } from "react-dom/server"
import React from "react"
import { clearAppPin, hasAppPin, isValidPin, setAppPin, verifyAppPin } from "../lib/app-pin"
import AppLockPage from "../app/app-lock/page"

const memory = () => {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) }
}

test("a PIN is 4–8 digits, nothing else", () => {
  assert.equal(isValidPin("1234"), true)
  assert.equal(isValidPin("12345678"), true)
  assert.equal(isValidPin("123"), false)
  assert.equal(isValidPin("123456789"), false)
  assert.equal(isValidPin("abcd"), false)
  assert.equal(isValidPin("12 34"), false)
  assert.equal(isValidPin(""), false)
})

test("setting a PIN stores a salted hash, never the PIN itself", async () => {
  const store = memory()
  assert.equal(await setAppPin(store, "1234"), true)
  assert.equal(hasAppPin(store), true)
  const raw = store.getItem("narcoguard.appPin.v1") ?? ""
  assert.doesNotMatch(raw, /1234/)
  assert.match(raw, /"salt": ?"[0-9a-f]{32}"/)
  assert.match(raw, /"hash": ?"[0-9a-f]{64}"/)
})

test("only the right PIN unlocks; a wrong PIN or no PIN does not", async () => {
  const store = memory()
  assert.equal(await verifyAppPin(store, "1234"), false)
  await setAppPin(store, "1234")
  assert.equal(await verifyAppPin(store, "1234"), true)
  assert.equal(await verifyAppPin(store, "0000"), false)
  assert.equal(await verifyAppPin(store, ""), false)
})

test("two phones with the same PIN get different hashes", async () => {
  const a = memory()
  const b = memory()
  await setAppPin(a, "1234")
  await setAppPin(b, "1234")
  assert.notEqual(a.getItem("narcoguard.appPin.v1"), b.getItem("narcoguard.appPin.v1"))
})

test("clearing the PIN removes the lock", async () => {
  const store = memory()
  await setAppPin(store, "1234")
  clearAppPin(store)
  assert.equal(hasAppPin(store), false)
  assert.equal(await verifyAppPin(store, "1234"), false)
})

test("the lock overlay never gates emergency pages and always offers a no-PIN way out", async () => {
  const source = await readFile(new URL("../components/app-pin-lock.tsx", import.meta.url), "utf8")
  assert.match(source, /isEmergencyPrimary\(pathname\)/)
  assert.match(source, /Emergency\? No PIN needed — open the 911 script/)
  assert.match(source, /href="\/911-script"/)
  assert.match(source, /role="dialog"/)
  const layout = await readFile(new URL("../app/layout.tsx", import.meta.url), "utf8")
  assert.match(layout, /<AppPinLock>/)
})

test("the app-lock page is honest about no recovery and never-locked emergency help", () => {
  const html = renderToStaticMarkup(<AppLockPage />)
  assert.match(html, /App lock/)
  assert.match(html, /Set a PIN/)
  assert.match(html, /never locks emergency help/i)
  assert.match(html, /no recovery/i)
  assert.match(html, /may flash briefly/i)
})
