/**
 * App PIN (#209): an optional device lock. The PIN is stored on this phone only
 * as a salted SHA-256 hash — never the PIN itself, never on a server, and it
 * works without an account. The lock engages after the app loads and unlocks
 * for the session only; closing or reloading the app locks it again. Emergency
 * paths are never gated: the lock overlay always offers a no-PIN way to the
 * 911 script, and it never appears on emergency-primary pages at all.
 */

export const APP_PIN_KEY = "narcoguard.appPin.v1"
export const APP_PIN_MIN_LENGTH = 4
export const APP_PIN_MAX_LENGTH = 8

export interface AppPinRecord {
  salt: string
  hash: string
}

export type AppPinStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">

export function isValidPin(pin: string): boolean {
  return /^\d{4,8}$/.test(pin)
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

function randomSalt(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

/** Stores a new PIN as a salted hash. Returns false when the PIN is not 4–8 digits. */
export async function setAppPin(storage: AppPinStorage, pin: string): Promise<boolean> {
  if (!isValidPin(pin)) return false
  const salt = randomSalt()
  const hash = await sha256Hex(`${salt}:${pin}`)
  storage.setItem(APP_PIN_KEY, JSON.stringify({ salt, hash } satisfies AppPinRecord))
  return true
}

export function hasAppPin(storage: AppPinStorage): boolean {
  try {
    const raw = storage.getItem(APP_PIN_KEY)
    if (!raw) return false
    const record = JSON.parse(raw) as Partial<AppPinRecord>
    return typeof record.salt === "string" && typeof record.hash === "string"
  } catch {
    return false
  }
}

export async function verifyAppPin(storage: AppPinStorage, pin: string): Promise<boolean> {
  try {
    const raw = storage.getItem(APP_PIN_KEY)
    if (!raw) return false
    const record = JSON.parse(raw) as Partial<AppPinRecord>
    if (typeof record.salt !== "string" || typeof record.hash !== "string") return false
    return (await sha256Hex(`${record.salt}:${pin}`)) === record.hash
  } catch {
    return false
  }
}

export function clearAppPin(storage: AppPinStorage): void {
  storage.removeItem(APP_PIN_KEY)
}
