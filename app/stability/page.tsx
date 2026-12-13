"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  clearGuardianState, defaultGuardianState, earlyWarning, NEEDS, patternInsights, saveGuardianState,
  summarizeRecentDays, PATTERN_SUMMARY_MIN_ANSWERED,
  type GuardianState, type Need, type NeedStatus,
} from "@/lib/guardian-stability"
import { normalizePostalCode, resourcesForNeed } from "@/lib/guardian-resources"
import { analyzePreventionPatterns, suggestedNeeds } from "@/lib/prevention-engine"
import { learnedNeedSuggestions, neuralNeedForecasts } from "@/lib/adaptive-guardian"
import { AdaptiveGuardianPanel } from "@/components/guardian/adaptive-guardian-panel"
import { GuardianRewardsPanel } from "@/components/guardian/guardian-rewards-panel"
import { GuardianAchievementJournal } from "@/components/guardian/guardian-achievement-journal"
import { GuardianPreparednessPlan } from "@/components/guardian/guardian-preparedness-plan"
import { GuardianGentlePrompts } from "@/components/guardian/guardian-gentle-prompts"
import { InterventionOutcomePanel } from "@/components/guardian/intervention-outcome-panel"
import { anticipateResourceNeeds, questionsForUnknowns } from "@/lib/proactive-resource-needs"
import { CalmingAudio } from "@/components/calming-audio"
import { MealLogSection } from "@/components/guardian/meal-log-section"
import { MaslowResourceAutomation } from "@/components/guardian/maslow-resource-automation"
import { PredictedResourceWatchPanel } from "@/components/resources/predicted-resource-watch-panel"
import { notifyGuardianChange, useGuardianState, useLocalDate } from "@/lib/hooks/use-guardian-state"
import { nextRouteAwarePlan } from "@/lib/route-aware-planning"
import { buildBriefing } from "@/lib/guardian-briefing"
import { breakWindow } from "@/lib/guardian-breaks"
import { budgetFoodOptions, foodBudgetLabel, WALK_MINUTES_PER_MILE_EACH_WAY } from "@/lib/guardian-food-budget"
import { cravingSummary, cravingSupport } from "@/lib/guardian-cravings"
import { lastTimeChain } from "@/lib/guardian-last-time"
import { streaks } from "@/lib/guardian-streaks"
import { routineAnchors } from "@/lib/guardian-routine"
import { cravingDayPatterns } from "@/lib/guardian-craving-patterns"
import { RouteAwareResourcePlanner } from "@/components/guardian/route-aware-resource-planner"

const names: Record<Need, string> = {
  food: "Food", water: "Water", sleep: "Sleep", hygiene: "Shower / hygiene",
  laundry: "Laundry", safePlace: "Safe place", connection: "Connection", treatment: "Treatment support",
}
const localDate = (dayOffset = 0) => {
  const date = new Date()
  date.setDate(date.getDate() + dayOffset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export default function StabilityPage() {
  const state = useGuardianState()
  const [goal, setGoal] = useState("")
  const [planTitle, setPlanTitle] = useState("")
  const [planDate, setPlanDate] = useState("")
  const [planTime, setPlanTime] = useState("")
  const [planLocation, setPlanLocation] = useState("")
  const [planNeed, setPlanNeed] = useState<Need | "">("")
  const now = useLocalDate()
  const [clockTime, setClockTime] = useState("00:00")

  useEffect(() => {
    const updateClock = () => setClockTime(new Date().toTimeString().slice(0, 5))
    updateClock()
    const timer = window.setInterval(updateClock, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const update = (next: GuardianState) => {
    saveGuardianState(window.localStorage, next)
    notifyGuardianChange()
  }
  if (!state || !now) return <main className="p-6" role="status">Loading your planner…</main>

  const today = state.entries.find((item) => item.date === now) ?? { date: now, needs: {} }
  const patterns = patternInsights(state.entries).slice(0, 5)
  const recentDays = summarizeRecentDays(state.entries)
  const warning = earlyWarning(today, state.escalationThreshold)
  const prevention = analyzePreventionPatterns(state.entries, today)
  const suggested = suggestedNeeds(prevention)
  const needsHelp = NEEDS.filter((need) => today.needs[need] === "needs-help")
  const proactive = anticipateResourceNeeds({ entries: state.entries, today, plan: state.plan, now: { date: now, time: clockTime } })
  const pendingQuestions = questionsForUnknowns(today, proactive)
  const proactiveNeeds = proactive.map((cue) => cue.need)
  const learnedSuggestions = state.adaptiveLearningEnabled ? learnedNeedSuggestions(state.entries, today, state.alertNeeds) : []
  const learnedNeeds = learnedSuggestions.map((cue) => cue.need)
  const neuralForecasts = state.adaptiveLearningEnabled ? neuralNeedForecasts(state.entries, today, state.alertNeeds) : []
  const neuralNeeds = neuralForecasts.filter((forecast) => forecast.score >= 65).map((forecast) => forecast.need)
  const predictedWatchNeeds = [...new Set([...learnedNeeds, ...neuralNeeds])]
  const resourceNeeds = [...new Set([...needsHelp, ...suggested, ...proactiveNeeds, ...learnedNeeds, ...neuralNeeds])]
  const telephone = state.supportPhone.replace(/[^\d+]/g, "")
  const routeAwarePlan = nextRouteAwarePlan(state.plan, { date: now, time: clockTime })
  const briefing = buildBriefing(state.entries, state.plan, { date: now, time: clockTime })
  const breaks = breakWindow(state.plan, { date: now, time: clockTime })
  const budgetOptions = budgetFoodOptions(state.postalCode)
  const cravings = cravingSummary(state.entries, { date: now })
  const cravingHelp = cravingSupport(today, state.plan, state.supportPhone, { date: now })
  const lastTime = lastTimeChain(state.entries, { date: now })
  const streakCounts = streaks(state.entries, state.plan, { date: now })
  const routine = routineAnchors(state.entries)
  const cravingPatterns = cravingDayPatterns(state.entries)

  const updateCheckIn = (need: Need, status: NeedStatus | undefined) => {
    const needs = { ...today.needs }
    if (status) needs[need] = status
    else delete needs[need]
    update({ ...state, entries: [...state.entries.filter((item) => item.date !== now), { ...today, needs }] })
  }

  return <main className="max-w-4xl mx-auto p-4 sm:p-8 space-y-8">
    <nav><Link href="/" className="underline text-primary">← NarcoGuard dashboard</Link></nav>
    <header className="space-y-2">
      <h1 className="text-3xl font-bold">Guardian Stability</h1>
      <p className="text-muted-foreground">A private, optional place to plan around what matters to you. You choose what to record and which next step to take.</p>
    </header>
    {!state.enabled ? <section className="border rounded-xl p-6 space-y-4">
      <h2 className="text-xl font-semibold">Start on your terms</h2>
      <p>Your check-ins, sleep, goals and plans stay in this browser. Anyone with access to this browser may see them. Clearing browser data will erase them. This tool does not detect emergencies or guarantee that a service is available.</p>
      <Button onClick={() => update({ ...defaultGuardianState(), enabled: true })}>Enable my private planner</Button>
    </section> : <>
      <section className="border rounded-xl p-5 flex flex-wrap gap-3 items-center justify-between">
        <p className="font-medium">{state.paused ? "Tracking paused. Your existing entries remain here." : "Tracking on. Entries are saved only when you choose to record them."}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => update({ ...state, paused: !state.paused })}>{state.paused ? "Resume" : "Pause"}</Button>
          <Button variant="destructive" onClick={() => { if (window.confirm("Erase all Guardian check-ins, goals, plans and support contact from this browser?")) { clearGuardianState(window.localStorage); notifyGuardianChange() } }}>Erase all Guardian data</Button>
        </div>
      </section>
      <section className="border rounded-xl p-5 space-y-3" aria-live="polite" data-testid="guardian-briefing">
        <h2 className="text-xl font-semibold">{briefing.heading}</h2>
        <ul className="space-y-2">{briefing.lines.map((line, index) => <li key={index} className="rounded-lg border p-3">
          <span>{line.text}</span>
          <span className="block text-xs text-muted-foreground mt-1">From {line.source.toLowerCase()}.</span>
        </li>)}</ul>
        <p className="text-xs text-muted-foreground">This briefing only repeats what you logged and planned. Unanswered means unknown — nothing here is a prediction.</p>
      </section>
      {breaks && <section className="border rounded-xl p-5 space-y-3" aria-live="polite" data-testid="guardian-breaks">
        <h2 className="text-xl font-semibold">{breaks.isBreak ? `Your break is in about ${breaks.minutesUntil} minutes` : `Next up: ${breaks.nextItem.title}`}</h2>
        <p>{breaks.isBreak
          ? `Your plan has ${breaks.nextItem.title} at ${breaks.nextItem.time}.`
          : `${breaks.nextItem.title} is at ${breaks.nextItem.time} — about ${breaks.minutesUntil} minutes from now.`}</p>
        <p className="font-medium">What could fit in that time:</p>
        <ul className="list-disc pl-5 space-y-1">{breaks.fits.map((fit) => <li key={fit}>{fit}</li>)}</ul>
        <p className="text-xs text-muted-foreground">Times come from your plan. NarcoGuard doesn’t know travel times — check before you go.</p>
      </section>}
      <section className="border rounded-xl p-5 space-y-4">
        <h2 className="text-xl font-semibold">Today’s check-in</h2>
        <p className="text-sm text-muted-foreground">Unanswered means unknown. “Need help” opens resource paths below.</p>
        <div className="grid sm:grid-cols-2 gap-3">{NEEDS.map((need) => <label key={need} className="flex items-center justify-between gap-2 border rounded-lg p-3">
          <span>{names[need]}</span>
          <select disabled={state.paused} aria-label={`${names[need]} status`} className="bg-background border rounded p-1 max-w-[50%]" value={today.needs[need] ?? ""} onChange={(event) => updateCheckIn(need, event.target.value as NeedStatus || undefined)}>
            <option value="">Unknown</option><option value="met">Met</option><option value="needs-help">Need help</option>
          </select>
        </label>)}</div>
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="flex flex-col gap-1">Mood (optional)<select disabled={state.paused} className="block bg-background border rounded p-2 w-full" value={today.mood ?? ""} onChange={(event) => update({ ...state, entries: [...state.entries.filter((item) => item.date !== now), { ...today, mood: (event.target.value || undefined) as typeof today.mood }] })}><option value="">Unknown</option><option value="good">Good</option><option value="okay">Okay</option><option value="low">Low</option></select></label>
          <label className="flex flex-col gap-1">Craving (optional)<select disabled={state.paused} className="block bg-background border rounded p-2 w-full" value={today.craving ?? ""} onChange={(event) => update({ ...state, entries: [...state.entries.filter((item) => item.date !== now), { ...today, craving: (event.target.value || undefined) as typeof today.craving }] })}><option value="">Unknown</option><option value="none">None</option><option value="some">Some</option><option value="strong">Strong</option></select></label>
          <label className="flex flex-col gap-1">Connection (optional)<select disabled={state.paused} className="block bg-background border rounded p-2 w-full" value={today.isolated === undefined ? "" : today.isolated ? "isolated" : "connected"} onChange={(event) => update({ ...state, entries: [...state.entries.filter((item) => item.date !== now), { ...today, isolated: event.target.value === "" ? undefined : event.target.value === "isolated" }] })}><option value="">Unknown</option><option value="connected">Feeling connected</option><option value="isolated">Feeling isolated</option></select></label>
        </div>
        <label className="flex flex-col gap-1">Hours slept last night (optional, your estimate)
          <input disabled={state.paused} type="number" min="0" max="24" step="0.5" className="block bg-background border rounded p-2 w-28" value={today.sleepHours ?? ""} onChange={(event) => {
            const value = event.target.value
            update({ ...state, entries: [...state.entries.filter((item) => item.date !== now), { ...today, sleepHours: value === "" ? undefined : Number(value) }] })
          }} />
        </label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">What time did you wake up? (optional)
            <input disabled={state.paused} type="time" className="block bg-background border rounded p-2 w-40" value={today.wokeAt ?? ""} onChange={(event) => {
              const value = event.target.value
              update({ ...state, entries: [...state.entries.filter((item) => item.date !== now), { ...today, wokeAt: value === "" ? undefined : value }] })
            }} />
          </label>
          <label className="flex flex-col gap-1">Showered today? (optional)
            <select disabled={state.paused} className="block bg-background border rounded p-2 w-full" value={today.showered === undefined ? "" : today.showered ? "yes" : "no"} onChange={(event) => update({ ...state, entries: [...state.entries.filter((item) => item.date !== now), { ...today, showered: event.target.value === "" ? undefined : event.target.value === "yes" }] })}>
              <option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">Worked today? (optional)
            <select disabled={state.paused} className="block bg-background border rounded p-2 w-full" value={today.worked === undefined ? "" : today.worked ? "yes" : "no"} onChange={(event) => update({ ...state, entries: [...state.entries.filter((item) => item.date !== now), { ...today, worked: event.target.value === "" ? undefined : event.target.value === "yes" }] })}>
              <option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">Money spent today, $ (optional)
            <input disabled={state.paused} type="number" min="0" max="1000" step="0.01" className="block bg-background border rounded p-2 w-40" value={today.spentCents === undefined ? "" : (today.spentCents / 100).toFixed(2)} onChange={(event) => {
              const value = event.target.value
              update({ ...state, entries: [...state.entries.filter((item) => item.date !== now), { ...today, spentCents: value === "" ? undefined : Math.round(Number(value) * 100) }] })
            }} />
          </label>
        </div>
      </section>
      {recentDays && (
        <section className="border rounded-xl p-5 space-y-3" aria-label="Your recent days">
          <h2 className="text-xl font-semibold">Your recent days</h2>
          <p className="text-sm text-muted-foreground">From your own logged check-ins in the last 14 days ({recentDays.days} {recentDays.days === 1 ? "day" : "days"} logged). Unanswered days are unknown, not “no” — and nothing here is a prediction.</p>
          <ul className="space-y-1 text-sm">
            <li>Showered: {recentDays.showeredAnswered >= PATTERN_SUMMARY_MIN_ANSWERED ? `${recentDays.showeredYes} of ${recentDays.showeredAnswered} answered days` : "Not enough logged days yet to say."}</li>
            <li>Worked: {recentDays.workedAnswered >= PATTERN_SUMMARY_MIN_ANSWERED ? `${recentDays.workedYes} of ${recentDays.workedAnswered} answered days` : "Not enough logged days yet to say."}</li>
            <li>Spent: {recentDays.spentAnswered >= PATTERN_SUMMARY_MIN_ANSWERED ? `$${(recentDays.spentTotalCents / 100).toFixed(2)} across ${recentDays.spentAnswered} answered days` : "Not enough logged days yet to say."}</li>
            <li>Woke up: {recentDays.wokeAnswered >= PATTERN_SUMMARY_MIN_ANSWERED && recentDays.earliestWake && recentDays.latestWake ? `earliest ${recentDays.earliestWake}, latest ${recentDays.latestWake}, across ${recentDays.wokeAnswered} answered days` : "Not enough logged days yet to say."}</li>
          </ul>
        </section>
      )}
      <section className="border rounded-xl p-5 space-y-3" data-testid="guardian-cravings">
        <h2 className="text-xl font-semibold">Craving check-ins</h2>
        {cravings.checkedDays === 0
          ? <p className="text-muted-foreground">No craving answers yet — the check-in above has an optional Craving field.</p>
          : <p>Craving was strong on {cravings.strongDays} of the {cravings.checkedDays} {cravings.checkedDays === 1 ? "day" : "days"} you answered in the last 7 days.</p>}
        {cravingHelp && <div className="space-y-2">
          <p className="font-medium">{cravingHelp.headline}</p>
          {cravingHelp.planItem && <p>One thing from your plan you could do now: {cravingHelp.planItem.title}{cravingHelp.planItem.time ? ` at ${cravingHelp.planItem.time}` : ""}.</p>}
          {cravingHelp.supportPhone && <p><a href={`tel:${cravingHelp.supportPhone.replace(/[^\d+]/g, "")}`} className="underline text-primary">Call your support contact</a></p>}
          <p className="text-xs text-muted-foreground">This comes from your own answers, not medical advice.</p>
        </div>}
      </section>
      <section className="border rounded-xl p-5 space-y-3" data-testid="guardian-last-time">
        <h2 className="text-xl font-semibold">What happened last time</h2>
        {lastTime
          ? <>
            <p>On {lastTime.triggerDate} — {lastTime.triggerLabel}. The next day you checked in ({lastTime.nextDate}) you logged: {lastTime.nextLines.join("; ")}.</p>
            <p className="text-xs text-muted-foreground">This describes your entries; it doesn’t prove one thing caused the other.</p>
          </>
          : <p className="text-muted-foreground">Not enough history yet — log a few check-ins and this card will show what happened the day after a hard day.</p>}
      </section>
      <section className="border rounded-xl p-5 space-y-3" data-testid="guardian-streaks">
        <h2 className="text-xl font-semibold">Streaks</h2>
        <ul className="space-y-1">
          <li>Check-ins: {streakCounts.checkInDays === 0 ? "no streak yet" : `${streakCounts.checkInDays} ${streakCounts.checkInDays === 1 ? "day" : "days"} in a row`}</li>
          <li>Breakfast logged: {streakCounts.breakfastDays === 0 ? "no streak yet" : `${streakCounts.breakfastDays} ${streakCounts.breakfastDays === 1 ? "day" : "days"} in a row`}</li>
          <li>Plan items done: {streakCounts.planDoneDays === 0 ? "no streak yet" : `${streakCounts.planDoneDays} ${streakCounts.planDoneDays === 1 ? "day" : "days"} in a row`}</li>
        </ul>
        <p className="text-xs text-muted-foreground">Counts from your own log. A missed day just ends the count — it isn’t a failure.</p>
      </section>
      <section className="border rounded-xl p-5 space-y-3" data-testid="guardian-routine">
        <h2 className="text-xl font-semibold">Your usual day</h2>
        {routine
          ? <ul className="space-y-1">
            <li>Wake: {routine.usualWake ? `usually up around ${routine.usualWake.label} (${routine.usualWake.count} of ${routine.usualWake.answered} logged mornings)` : "not enough logged mornings yet to say"}</li>
            <li>Shower: {routine.shower ? `showered ${routine.shower.yes} of ${routine.shower.answered} logged days` : "not enough logged days yet to say"}</li>
            <li>Work: {routine.workDays.length > 0 ? `usually works ${routine.workDays.map((day) => `${day.day} (${day.worked} of ${day.answered} logged)`).join(", ")}` : "no usual work days yet"}</li>
          </ul>
          : <p className="text-muted-foreground">Not enough history yet — log a few check-ins and this will show the shape of your usual day.</p>}
        <p className="text-xs text-muted-foreground">Counts from your own log over the last 4 weeks. This describes what you logged; it doesn’t predict tomorrow.</p>
      </section>
      <section className="border rounded-xl p-5 space-y-3" data-testid="guardian-craving-patterns">
        <h2 className="text-xl font-semibold">On days you craved</h2>
        {cravingPatterns
          ? <>
            <p className="text-sm text-muted-foreground">What else you logged on the {cravingPatterns.cravingDays} days you logged a craving, next to the {cravingPatterns.plainDays} days you logged no craving — over the last 4 weeks.</p>
            <ul className="space-y-1">
              {cravingPatterns.factors.map((factor) => <li key={factor.label}>
                {factor.label}: {factor.cravingYes} of {factor.cravingAnswered} craving days, and {factor.plainYes} of {factor.plainAnswered} days without a craving.
              </li>)}
            </ul>
            <p className="text-xs text-muted-foreground">This describes what you logged; it doesn’t prove one thing caused the other.</p>
          </>
          : <p className="text-muted-foreground">Not enough history yet — log a few check-ins with the craving field answered and this will compare craving days with days you logged no craving.</p>}
      </section>
      <GuardianPreparednessPlan state={state} onChange={update} />
      <GuardianGentlePrompts state={state} today={today} now={{ date: now, time: clockTime }} onChange={update} />
      <AdaptiveGuardianPanel state={state} today={today} onChange={update} />
      <GuardianRewardsPanel state={state} onChange={update} />
      <GuardianAchievementJournal state={state} onChange={update} today={now} />
      <MealLogSection
        today={today}
        entries={state.entries}
        paused={state.paused}
        postalCode={state.postalCode}
        onChange={(entry) => update({ ...state, entries: [...state.entries.filter((item) => item.date !== now), entry] })}
      />
      <section className="border rounded-xl p-5 space-y-4">
        <h2 className="text-xl font-semibold">Your goals and tomorrow’s plan</h2>
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (goal.trim()) { update({ ...state, goals: [...state.goals, goal.trim().slice(0, 160)] }); setGoal("") } }}>
          <input aria-label="New goal" disabled={state.paused} maxLength={160} className="bg-background border rounded p-2 flex-1 min-w-0" placeholder="A goal you choose" value={goal} onChange={(event) => setGoal(event.target.value)} />
          <Button disabled={state.paused} type="submit">Add goal</Button>
        </form>

        <ul className="space-y-2">{state.goals.map((item, index) => <li key={`${index}-${item}`} className="flex justify-between gap-2">{item}<button disabled={state.paused} className="underline" onClick={() => update({ ...state, goals: state.goals.filter((_, i) => i !== index) })}>Remove</button></li>)}</ul>
        <p className="text-sm text-muted-foreground">Plan a task or an appointment. NarcoGuard does not book, confirm, or change appointments; verify details with the provider. Include a 5-digit ZIP in the location if you want NarcoGuard to preload resources near that appointment without tracking your route. If you tag a plan with the need it supports and later mark it complete, NarcoGuard can locally learn descriptive next-check-in outcome patterns after enough comparable examples.</p>
        <form className="grid gap-2 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); if (planTitle.trim()) { update({ ...state, plan: [...state.plan, { id: crypto.randomUUID(), date: planDate || localDate(1), title: planTitle.trim().slice(0, 160), done: false, kind: planTime ? "appointment" : "task", ...(planTime ? { time: planTime } : {}), ...(planLocation.trim() ? { location: planLocation.trim().slice(0, 160) } : {}), ...(planNeed ? { need: planNeed } : {}) }] }); setPlanTitle(""); setPlanDate(""); setPlanTime(""); setPlanLocation(""); setPlanNeed("") } }}>
          <input aria-label="Task or appointment" disabled={state.paused} maxLength={160} className="bg-background border rounded p-2 sm:col-span-2" placeholder="Task or appointment name" value={planTitle} onChange={(event) => setPlanTitle(event.target.value)} />
          <label className="text-sm">Date<input aria-label="Plan date" disabled={state.paused} type="date" min={now} className="block bg-background border rounded p-2 w-full" value={planDate || localDate(1)} onChange={(event) => setPlanDate(event.target.value)} /></label>
          <label className="text-sm">Time (optional; adding one makes it an appointment)<input aria-label="Plan time" disabled={state.paused} type="time" className="block bg-background border rounded p-2 w-full" value={planTime} onChange={(event) => setPlanTime(event.target.value)} /></label>
          <label className="text-sm">Location or ZIP / call details (optional)<input aria-label="Plan location" disabled={state.paused} maxLength={160} className="block bg-background border rounded p-2 w-full" value={planLocation} onChange={(event) => setPlanLocation(event.target.value)} /></label>
          <label className="text-sm">Need this supports (optional)<select aria-label="Plan need" disabled={state.paused} className="block bg-background border rounded p-2 w-full" value={planNeed} onChange={(event) => setPlanNeed(event.target.value as Need | "")}><option value="">Choose a need</option>{NEEDS.map((need) => <option key={need} value={need}>{names[need]}</option>)}</select></label>
          <Button disabled={state.paused} type="submit" className="sm:col-span-2">Add to plan</Button>
        </form>
        {today.needs.food === "needs-help" && <p className="text-sm">Planning ahead could help: consider finding a pantry or meal for tomorrow. Check availability before you go.</p>}
        <ul className="space-y-2">{state.plan.filter((item) => item.date >= now).map((item) => <li key={item.id} className="flex flex-wrap items-center gap-3">
          <input aria-label={`Mark ${item.title} complete`} disabled={state.paused} type="checkbox" checked={item.done} onChange={() => update({ ...state, plan: state.plan.map((candidate) => candidate.id === item.id ? { ...candidate, done: !candidate.done } : candidate) })} />
          <span className={item.done ? "line-through" : ""}>{item.date}{item.kind === "appointment" ? ` · appointment${item.time ? ` at ${item.time}` : ""}` : ""}: {item.title}{item.location ? ` · ${item.location}` : ""}{item.need ? ` · support: ${names[item.need]}` : ""}</span>
          <button disabled={state.paused} className="underline ml-auto" onClick={() => update({ ...state, plan: state.plan.filter((candidate) => candidate.id !== item.id) })}>Remove</button>
        </li>)}</ul>
      </section>
      <InterventionOutcomePanel state={state} />
      {neuralForecasts.length > 0 && <section className="border rounded-xl p-5 space-y-4" aria-live="polite" data-testid="neural-maslow-forecast">
        <h2 className="text-xl font-semibold">Neural Maslow forecast</h2>
        <p className="text-sm text-muted-foreground">These experimental local models learn which needs tended to appear on your next recorded check-in after combinations like missed meals, isolation, low mood, sleep loss, or other needs. Scores are pattern scores, not probabilities or diagnoses.</p>
        <ul className="space-y-2">{neuralForecasts.slice(0, 5).map((forecast) => <li key={forecast.need} className="rounded-lg border p-3">
          <strong>{names[forecast.need]}</strong>
          <span className="block text-sm">Next-check-in pattern score: {forecast.score}/100</span>
          <span className="block text-xs text-muted-foreground">Learned from {forecast.trainingPairs} comparable transitions ({forecast.positivePairs} where this need appeared, {forecast.negativePairs} where it did not). {forecast.score >= 65 ? "NarcoGuard is preloading matching resources below." : "Below the early-sourcing threshold for now."}</span>
        </li>)}</ul>
      </section>}
      <PredictedResourceWatchPanel predictedNeeds={predictedWatchNeeds} />
      {proactive.length > 0 && <section className="border rounded-xl p-5 space-y-4" aria-live="polite">
        <h2 className="text-xl font-semibold">Plan ahead before a need becomes urgent</h2>
        <p className="text-sm text-muted-foreground">These cues use only information you chose to record. NarcoGuard can search early, but it does not turn missing logs into facts.</p>
        <ul className="space-y-3">{proactive.map((cue) => <li key={cue.id} className="rounded-lg border p-3">
          <strong>{cue.title}</strong>
          <span className="block text-sm">{cue.detail}</span>
          <span className="block text-xs text-muted-foreground mt-1">Planning horizon: {cue.horizon} · Resource category: {names[cue.need]}</span>
        </li>)}</ul>
        {pendingQuestions.length > 0 && <div className="space-y-3">
          <h3 className="font-semibold">Confirm anything uncertain</h3>
          {pendingQuestions.map((item) => <div key={item.id} className="rounded-lg border p-3">
            <p>{item.question}</p>
            <p className="text-xs text-muted-foreground">{item.reason}</p>
            <div className="flex gap-2 mt-2">
              <Button disabled={state.paused} variant="outline" onClick={() => updateCheckIn(item.need, "met")}>Yes, met</Button>
              <Button disabled={state.paused} variant="outline" onClick={() => updateCheckIn(item.need, "needs-help")}>No, find help</Button>
            </div>
          </div>)}
        </div>}
      </section>}
      <section className="border rounded-xl p-5 space-y-4" aria-live="polite">
        <h2 className="text-xl font-semibold">Pre-warning & next action</h2>
        {prevention.level === "steady" ? <p>No change that needs attention is visible in the information you chose to record today. Unknown answers stay unknown.</p> : <>
          <p className="font-medium">{prevention.level === "support" ? "Several things you recorded today may deserve support." : "One or more things you recorded today may deserve attention."}</p>
          <ul className="list-disc pl-5 space-y-2">{prevention.signals.map((signal) => <li key={signal.id}><strong>{signal.label}.</strong> {signal.detail}</li>)}</ul>
          <p className="text-sm text-muted-foreground">This compares your voluntary entries with your own recent records. It is not a relapse probability, diagnosis, or proof that one event causes another.</p>
          {suggested.length > 0 && <p>Choose a small next step below for {suggested.map((need) => names[need]).join(", ")}. You remain in control of what happens next.</p>}
        </>}
        <CalmingAudio />
      </section>
      <section className="border rounded-xl p-5 space-y-4">
        <h2 className="text-xl font-semibold">Find a next step</h2>
        <label className="block">Your ZIP code (optional; used to look up nearby public resources)
          <input disabled={state.paused} inputMode="numeric" maxLength={10} className="block bg-background border rounded p-2" value={state.postalCode} onChange={(event) => update({ ...state, postalCode: event.target.value })} placeholder="ZIP code" />
        </label>
        {state.postalCode && !normalizePostalCode(state.postalCode) && <p className="text-sm">Enter a five-digit US ZIP code, or leave it blank.</p>}
        <div className="border rounded-xl p-5 space-y-3" data-testid="guardian-food-budget">
          <h3 className="font-semibold">Food budget for today</h3>
          <p className="text-sm">{foodBudgetLabel(state.foodBudgetCents)}</p>
          <label className="block text-sm">Food budget (optional, whole dollars)
            <input disabled={state.paused} type="number" min="0" max="1000" step="1" className="block bg-background border rounded p-2 w-28" value={state.foodBudgetCents === undefined ? "" : Math.round(state.foodBudgetCents / 100)} onChange={(event) => {
              const value = event.target.value
              update({ ...state, foodBudgetCents: value === "" ? undefined : Math.min(1000, Math.max(0, Math.round(Number(value)))) * 100 })
            }} />
          </label>
          <ul className="space-y-2">{budgetOptions.map((option) => <li key={option.url}>
            <a href={option.url} target="_blank" rel="noopener noreferrer" className="underline text-primary">{option.title} ↗</a>
            {option.free && <span className="ml-2 text-xs font-medium text-green-400">Free</span>}
            <span className="block text-sm text-muted-foreground">{option.description}</span>
          </li>)}</ul>
          <p className="text-xs text-muted-foreground">Walking is about {WALK_MINUTES_PER_MILE_EACH_WAY} minutes a mile each way — a place a mile away is about a 40-minute round trip. Distances on the listings below come from the directory; check prices before you buy.</p>
        </div>
        {needsHelp.length === 0 && <p className="text-muted-foreground">Mark a need above to see relevant starting points.</p>}
        <RouteAwareResourcePlanner plan={routeAwarePlan} />
      <MaslowResourceAutomation needs={resourceNeeds} postalCode={state.postalCode} signals={{ cravingStrong: today.craving === "strong", sleepHours: today.sleepHours }} />
        {needsHelp.map((need) => <div key={need} className="space-y-2"><h3 className="font-semibold">{names[need]}</h3>{resourcesForNeed(need, normalizePostalCode(state.postalCode)).map((link) => <p key={link.url}><a href={link.url} target="_blank" rel="noopener noreferrer" className="underline text-primary">{link.title} ↗</a><span className="block text-sm text-muted-foreground">{link.description}</span></p>)}</div>)}
      </section>
      <section className="border rounded-xl p-5 space-y-3">
        <h2 className="text-xl font-semibold">Your patterns and support</h2>
        <p>Current pre-warning: {warning.level}. Based only on the signals you chose to enter today ({warning.score}); this is non-diagnostic and not a probability.</p>
        {patterns.length > 0 ? <ul>{patterns.map((item) => <li key={`${item.trigger}-${item.companion}`}>{names[item.trigger]} + {names[item.companion]}: {item.observed}/{item.answered} answered check-ins ({item.percent}%). This describes your entries; it does not prove cause.</li>)}</ul> : <p>Not enough answered check-ins for a personal pattern yet.</p>}
        <label className="flex items-center gap-2">
          <input disabled={state.paused} type="checkbox" checked={state.escalationEnabled} onChange={(event) => update({ ...state, escalationEnabled: event.target.checked })} />
          Offer my chosen support option when my threshold is reached
        </label>
        <label className="block text-sm">Support threshold
          <select disabled={state.paused || !state.escalationEnabled} className="ml-2 bg-background border rounded p-1" value={state.escalationThreshold} onChange={(event) => update({ ...state, escalationThreshold: Number(event.target.value) })}>
            {[2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value} signals</option>)}
          </select>
        </label>
        {state.escalationEnabled && warning.level === "support" && <p className="text-sm">Your chosen threshold is reached. You decide whether to use the support option below; NarcoGuard does not contact anyone automatically.</p>}
        <label className="block">Someone you choose to call (optional)
          <input disabled={state.paused} type="tel" maxLength={30} className="block bg-background border rounded p-2" value={state.supportPhone} onChange={(event) => update({ ...state, supportPhone: event.target.value })} placeholder="Phone number" />
        </label>
        {telephone.length >= 7 && <div className="flex flex-wrap gap-4"><a href={`tel:${telephone}`} className="underline text-primary">Call my support person</a><a href={`sms:${telephone}?body=${encodeURIComponent("Could you check in with me when you can? I would like some support.")}`} className="underline text-primary">Draft a check-in text</a></div>}
        <p className="text-sm text-muted-foreground">NarcoGuard never sends this message automatically. The text link only opens your phone's composer so you can review and choose whether to send it. No relapse risk score or emergency detection is provided here.</p>
      </section>
    </>}
  </main>
}
