"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { useWakeLock } from "@/lib/hooks/use-wake-lock"
import {
  CHECK_DURATIONS_MIN,
  DEFAULT_DURATION_MIN,
  NEVER_USE_ALONE,
  SESSION_STORAGE_KEY,
  checkInSession,
  formatRemaining,
  parseSession,
  phaseAt,
  remainingMs,
  serializeSession,
  startSession,
  type CheckSession,
} from "@/lib/check-on-me"

type AudioCtor = typeof AudioContext

const nowMs = () => Date.now()

/** A loud two-tone siren from WebAudio. Needs the AudioContext created from a tap (Start). */
function startSiren(context: AudioContext): () => void {
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = "square"
  gain.gain.value = 0.9
  oscillator.connect(gain).connect(context.destination)
  const now = context.currentTime
  for (let i = 0; i < 600; i++) oscillator.frequency.setValueAtTime(i % 2 ? 660 : 960, now + i * 0.5)
  oscillator.start()
  return () => { try { oscillator.stop() } catch { /* already stopped */ } oscillator.disconnect() }
}

// Session lives in localStorage so a reload does not silently kill the alarm. A tiny
// external store keeps React in sync with writes; server snapshot is always null.
const sessionListeners = new Set<() => void>()
let memoryRaw: string | null = null

function readSessionRaw(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY)
  } catch {
    return memoryRaw
  }
}

function subscribeSession(listener: () => void): () => void {
  sessionListeners.add(listener)
  return () => sessionListeners.delete(listener)
}

function saveSession(session: CheckSession | null) {
  memoryRaw = serializeSession(session)
  try {
    if (memoryRaw === null) localStorage.removeItem(SESSION_STORAGE_KEY)
    else localStorage.setItem(SESSION_STORAGE_KEY, memoryRaw)
  } catch {
    // Storage blocked: the session still runs for this visit from memory.
  }
  sessionListeners.forEach((listener) => listener())
}

export function CheckOnMeTimer() {
  const [minutes, setMinutes] = useState<number>(DEFAULT_DURATION_MIN)
  const sessionRaw = useSyncExternalStore(subscribeSession, readSessionRaw, () => null)
  const session = parseSession(sessionRaw)
  const [now, setNow] = useState(0)
  const [confirmingEnd, setConfirmingEnd] = useState(false)
  // True only when the browser has actually unlocked audio (a tap created/resumed
  // the AudioContext). After a reload or app kill this starts false, so the UI can
  // ask for one tap instead of silently showing an alarm with no siren.
  const [audioReady, setAudioReady] = useState(false)
  const audioRef = useRef<AudioContext | null>(null)
  const stopSirenRef = useRef<(() => void) | null>(null)
  const notifiedRef = useRef(false)
  const endsAt = session?.endsAt ?? null
  const phase = phaseAt(endsAt, now)
  const wakeLocked = useWakeLock(session !== null)

  useEffect(() => {
    if (session === null) return
    const tick = () => setNow(nowMs())
    tick()
    const id = window.setInterval(tick, 500)
    document.addEventListener("visibilitychange", tick)
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", tick) }
  }, [session])

  const ensureAudio = useCallback(() => {
    try {
      const Ctor = (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext)
      if (Ctor && !audioRef.current) audioRef.current = new Ctor()
      const context = audioRef.current
      if (!context) return
      void context.resume().then(() => setAudioReady(context.state === "running"))
      setAudioReady(context.state === "running")
    } catch { setAudioReady(false) }
  }, [])

  // Any tap/keypress while a session runs (re)unlocks audio, and returning to the
  // app re-arms it. This covers reload/app-kill, where no tap created the context.
  useEffect(() => {
    if (session === null) return
    const unlock = () => ensureAudio()
    const onVisible = () => { if (document.visibilityState === "visible") ensureAudio() }
    window.addEventListener("pointerdown", unlock)
    window.addEventListener("touchend", unlock)
    window.addEventListener("keydown", unlock)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      window.removeEventListener("pointerdown", unlock)
      window.removeEventListener("touchend", unlock)
      window.removeEventListener("keydown", unlock)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [session, ensureAudio])

  useEffect(() => {
    if (phase !== "alarm") return
    ensureAudio()
    if (audioRef.current && audioRef.current.state === "running" && !stopSirenRef.current) {
      stopSirenRef.current = startSiren(audioRef.current)
    }
    if (!notifiedRef.current) {
      notifiedRef.current = true
      try {
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("Check-on-me alarm", { body: "No check-in was received. If this is not you, call 911 and give naloxone." })
        }
      } catch { /* notifications are best-effort only */ }
    }
    const buzz = () => { if ("vibrate" in navigator) navigator.vibrate([800, 300, 800, 300, 800]) }
    buzz()
    const id = window.setInterval(buzz, 3000)
    return () => window.clearInterval(id)
  }, [phase, ensureAudio, audioReady])

  const stopAlarm = useCallback(() => {
    stopSirenRef.current?.()
    stopSirenRef.current = null
    notifiedRef.current = false
    if ("vibrate" in navigator) navigator.vibrate(0)
  }, [])

  useEffect(() => () => { stopAlarm(); void audioRef.current?.close() }, [stopAlarm])

  const applySession = (next: CheckSession | null) => {
    saveSession(next)
    setConfirmingEnd(false)
  }

  const start = () => {
    ensureAudio()
    try {
      if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission()
    } catch { /* optional */ }
    const startMs = nowMs()
    setNow(startMs)
    applySession(startSession(startMs, minutes))
  }
  const imOkay = () => {
    if (!session) return
    stopAlarm()
    const startMs = nowMs()
    setNow(startMs)
    applySession(checkInSession(session, startMs))
  }
  // The session ends only by explicit confirmation that the person is done and okay.
  const endSession = () => { stopAlarm(); applySession(null) }

  if (phase === "alarm") {
    return (
      <section role="alertdialog" aria-labelledby="alarm-title" className="alarm-overlay fixed inset-0 z-[90] flex flex-col items-center justify-center gap-5 overflow-y-auto bg-red-700 text-center text-white" data-testid="check-on-me-alarm">
        <h2 id="alarm-title" className="text-4xl font-black">This person may be overdosing</h2>
        <p className="max-w-md text-lg">They set this alarm and didn&apos;t answer it. Call 911, then follow the steps.</p>
        {!audioReady && (
          <button type="button" onClick={ensureAudio} className="w-full max-w-sm rounded-2xl bg-yellow-300 px-6 py-4 text-xl font-black text-red-800">
            Tap here to turn on the alarm sound
          </button>
        )}
        <a href="tel:911" className="w-full max-w-sm rounded-2xl bg-white px-6 py-5 text-2xl font-black text-red-700">Call 911</a>
        <Link href="/ar" className="w-full max-w-sm rounded-2xl border-2 border-white px-6 py-4 text-xl font-bold">Give naloxone: step by step</Link>
        <a href={`tel:${NEVER_USE_ALONE.tel}`} className="w-full max-w-sm rounded-2xl border-2 border-white px-6 py-4 text-xl font-bold">Call {NEVER_USE_ALONE.name}: {NEVER_USE_ALONE.display}</a>
        <p className="max-w-md text-sm">This alarm contacts no one automatically. Contact text alerts are not switched on yet, and NarcoGuard is not a monitored dispatch service.</p>
        <Button type="button" variant="outline" className="min-h-12 border-white bg-transparent text-white" onClick={imOkay}>I&apos;m okay, check in and keep the session going</Button>
        {confirmingEnd ? (
          <div className="space-y-2">
            <p className="font-semibold">End the session? Only do this if you are done and okay.</p>
            <Button type="button" className="min-h-12 bg-white text-red-700" onClick={endSession}>Yes, I&apos;m done and okay. End session</Button>
            <button type="button" className="block min-h-11 w-full underline" onClick={() => setConfirmingEnd(false)}>Keep the session going</button>
          </div>
        ) : (
          <button type="button" className="min-h-11 underline" onClick={() => setConfirmingEnd(true)}>End session</button>
        )}
      </section>
    )
  }

  if (session !== null) {
    return (
      <div className={`space-y-4 rounded-2xl border-2 p-6 text-center ${phase === "warning" ? "border-amber-400" : "border-primary/50"}`} data-testid="check-on-me-running">
        <p className="text-6xl font-black tabular-nums" aria-live="off">{formatRemaining(remainingMs(endsAt, now))}</p>
        <p role="status">{phase === "warning" ? "Less than a minute. Tap I'm okay or the alarm will sound." : "Tap I'm okay before the time runs out."}</p>
        <p className="text-sm text-muted-foreground">Never-use-alone session running. Check-ins so far: {session.checkIns}. The session keeps going until you explicitly end it.</p>
        <Button type="button" className="min-h-14 w-full text-xl" onClick={imOkay}>I&apos;m okay</Button>
        {confirmingEnd ? (
          <div className="space-y-2">
            <p className="font-semibold">End the session? Only do this if you are done and okay.</p>
            <Button type="button" variant="outline" className="min-h-12 w-full" onClick={endSession}>Yes, I&apos;m done and okay. End session</Button>
            <button type="button" className="min-h-11 text-sm underline" onClick={() => setConfirmingEnd(false)}>Keep the session going</button>
          </div>
        ) : (
          <button type="button" className="min-h-11 text-sm underline" onClick={() => setConfirmingEnd(true)}>End session</button>
        )}
        {!audioReady && (
          <button type="button" onClick={ensureAudio} className="min-h-12 w-full rounded-xl border-2 border-amber-400 px-4 font-bold">
            Tap to enable the alarm sound — it is not armed yet
          </button>
        )}
        <p className="text-xs text-muted-foreground">{wakeLocked ? "Screen will stay on." : "Keep this screen open and the phone unlocked, with the volume up."} If you miss a check-in, this phone sounds a loud alarm and shows anyone nearby what to do. It contacts no one automatically. On iPhone, if iOS suspends or closes this app, nothing fires until it is reopened — keep it open on screen. Without notification permission the alarm is screen-and-sound only on this phone.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4 rounded-2xl border p-6">
      <fieldset className="space-y-2">
        <legend className="font-semibold">Check on me every</legend>
        <div className="flex flex-wrap gap-2">
          {CHECK_DURATIONS_MIN.map((option) => (
            <button key={option} type="button" aria-pressed={minutes === option} onClick={() => setMinutes(option)}
              className={`min-h-11 rounded-lg border px-4 ${minutes === option ? "border-primary bg-primary text-primary-foreground" : "hover:bg-primary/10"}`}>
              {option} min
            </button>
          ))}
        </div>
      </fieldset>
      <Button type="button" className="min-h-14 w-full text-xl" onClick={start}>Start never-use-alone session</Button>
      <p className="text-sm text-muted-foreground">The session asks you to tap &quot;I&apos;m okay&quot; every {minutes} minutes and keeps going until you explicitly end it. If you don&apos;t answer in time, this phone plays a loud alarm and shows anyone nearby what to do, including calling 911 and giving naloxone. It doesn&apos;t call or message anyone: contact text alerts are not switched on yet, and this is not a monitored dispatch service. No one is guaranteed to respond. On iPhone, keep this app open on screen with the volume up: if iOS suspends or closes it, the alarm cannot fire until the app is reopened.</p>
      <p className="text-sm">Safest is another person present with naloxone in reach. Want a real person to check on you? Call <a className="text-primary underline" href={`tel:${NEVER_USE_ALONE.tel}`}>{NEVER_USE_ALONE.name}, {NEVER_USE_ALONE.display}</a>. They stay on the line and send help if you stop responding.</p>
    </div>
  )
}
