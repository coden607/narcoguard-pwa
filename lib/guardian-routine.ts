import { PATTERN_SUMMARY_MIN_ANSWERED, type CheckIn } from "@/lib/guardian-stability"

/**
 * Routine anchors (25-08). The shape of the person's usual day, read from
 * their own log over the last 4 weeks: the 30-minute window they most often
 * wake in, the weekdays they usually work, and how often they shower.
 * Descriptive counts with denominators only — no prediction, no probability,
 * no population statistics, and nothing leaves the browser. A field needs at
 * least 5 answered days before it says anything at all.
 */

export interface WakeAnchor {
  /** Half-hour window, e.g. "7:00–7:30". */
  label: string
  count: number
  answered: number
}

export interface WorkWeekday {
  day: string
  worked: number
  answered: number
}

export interface RoutineAnchors {
  usualWake: WakeAnchor | null
  workDays: WorkWeekday[]
  shower: { yes: number; answered: number } | null
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

const WEEKDAY = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()

/** "07:42" -> "7:00–7:30"; invalid values are dropped, never guessed. */
export function wakeBucket(wokeAt: string | undefined): string | null {
  if (typeof wokeAt !== "string") return null
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(wokeAt)
  if (!match) return null
  const hour = Number(match[1])
  const half = Number(match[2]) < 30 ? "00" : "30"
  const endHour = half === "00" ? hour : hour + 1
  const end = half === "00" ? `${hour}:30` : `${endHour % 24}:00`
  return `${hour}:${half}–${end}`
}

export function routineAnchors(entries: CheckIn[], windowDays = 28): RoutineAnchors | null {
  const cutoff = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const unique = [...new Map(entries.map((entry) => [entry.date, entry])).values()]
  const recent = unique.filter((entry) => entry.date >= cutoff)
  if (recent.length === 0) return null

  // Most common wake window; ties go to the earliest window.
  const wakeCounts = new Map<string, { count: number; startMinutes: number }>()
  for (const entry of recent) {
    const bucket = wakeBucket(entry.wokeAt)
    if (!bucket) continue
    const [hour, minute] = bucket.split("–")[0].split(":").map(Number)
    const found = wakeCounts.get(bucket) ?? { count: 0, startMinutes: hour * 60 + minute }
    found.count++
    wakeCounts.set(bucket, found)
  }
  const wokeAnswered = [...wakeCounts.values()].reduce((sum, { count }) => sum + count, 0)
  let usualWake: WakeAnchor | null = null
  if (wokeAnswered >= PATTERN_SUMMARY_MIN_ANSWERED) {
    const [label, { count }] = [...wakeCounts.entries()].sort(
      ([, a], [, b]) => b.count - a.count || a.startMinutes - b.startMinutes,
    )[0]
    usualWake = { label, count, answered: wokeAnswered }
  }

  // Weekdays the person usually works: worked on most answered days that
  // weekday, with at least 2 answered days for that weekday.
  const byWeekday = new Map<number, { worked: number; answered: number }>()
  for (const entry of recent) {
    if (typeof entry.worked !== "boolean") continue
    const day = WEEKDAY(entry.date)
    const counts = byWeekday.get(day) ?? { worked: 0, answered: 0 }
    counts.answered++
    if (entry.worked) counts.worked++
    byWeekday.set(day, counts)
  }
  const workDays = [...byWeekday.entries()]
    .filter(([, counts]) => counts.answered >= 2 && counts.worked * 2 > counts.answered)
    .sort(([a], [b]) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
    .map(([day, counts]) => ({ day: WEEKDAYS[day], worked: counts.worked, answered: counts.answered }))

  const showerAnswered = recent.filter((entry) => typeof entry.showered === "boolean")
  const shower = showerAnswered.length >= PATTERN_SUMMARY_MIN_ANSWERED
    ? { yes: showerAnswered.filter((entry) => entry.showered === true).length, answered: showerAnswered.length }
    : null

  return { usualWake, workDays, shower }
}
