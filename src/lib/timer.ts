// Pure timer engine. Everything is derived from wall-clock timestamps rather
// than counted ticks, so timers stay correct through sleep, backgrounding and reloads.

import { isNote, type Note, type StepRef } from './recipe'

export type AlertKind = 'half' | 'every' | 'at'
export type AlertFrom = 'start' | 'end'

/** One line in the bell's list. A timer can have any number. */
export interface AlertPlan {
  id: string // an edited plan gets a new one, so its alerts are worked out afresh
  kind: AlertKind
  everyMs: number // only used when kind === 'every'
  label: string // "Flip", "Stir"…
  pause: boolean // hold the countdown until the alert is acknowledged
  own?: boolean // the label is the cook's own sentence ("Take it out to rest"): shown and said as written
  atMs?: number // only when kind === 'at': once, this long…
  from?: AlertFrom // …after the start, or before the end (which it then follows if time is added or taken)
}

export interface TimerAlert {
  id: string
  planId: string // the plan it comes from
  atMs: number // cooking time elapsed when this fires
  label: string
  pause: boolean
  own?: boolean // as in the plan
  state: 'pending' | 'firing' | 'seen' | 'done' // seen: the cook has noted a holding alert; the timer waits for Continue
  firedAt: number | null // wall-clock moment it went off
}

export interface Timer {
  id: string
  name: string
  durationMs: number
  plans: AlertPlan[]
  alerts: TimerAlert[]
  elapsedMs: number // cooking time banked before the current run
  runningSince: number | null // wall-clock of the last resume; null while stopped
  pausedBy: 'user' | 'alert' | 'all' | null // 'all' = stopped by Pause all, so Resume all knows to restart it
  finishedAt: number | null
  createdAt: number
  prepped?: boolean // set up in advance, waiting for its first press of play
  // Sync Finish: a prepped timer with a pre-timer in front of it. When the wall
  // clock reaches startAt the cook is told to put it on, and confirms with Start.
  syncedAt?: number | null
  startAt?: number | null
  due?: boolean // pre-timer has run out; waiting for that confirmation
  waitLeftMs?: number | null // pre-timer frozen by Pause all, with this much still to go
  step?: StepRef // one step of a recipe being cooked (recipe.ts); Done brings up the next
}

export type TimerStatus = 'prepped' | 'waiting' | 'due' | 'running' | 'paused' | 'held' | 'alert' | 'finished'

export const NO_ALERTS: AlertPlan[] = []

let seq = 0
export function uid(): string {
  return `${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

function alertTimes(durationMs: number, plan: AlertPlan): number[] {
  if (plan.kind === 'half') return [Math.round(durationMs / 2)]
  if (plan.kind === 'every' && plan.everyMs > 0) {
    const times: number[] = []
    for (let at = plan.everyMs; at < durationMs; at += plan.everyMs) times.push(at)
    return times
  }
  if (plan.kind === 'at' && plan.atMs) {
    const at = plan.from === 'end' ? durationMs - plan.atMs : plan.atMs
    return at > 0 && at < durationMs ? [at] : []
  }
  return []
}

function alertsOf(durationMs: number, plan: AlertPlan): TimerAlert[] {
  return alertTimes(durationMs, plan).map((atMs) => ({
    id: uid(),
    planId: plan.id,
    atMs,
    label: plan.label,
    pause: plan.pause,
    ...(plan.own && { own: true }),
    state: 'pending',
    firedAt: null,
  }))
}

/** At the same moment, one that holds the clock goes last: stopping it first would keep the others from going off. */
const inOrder = (alerts: TimerAlert[]) => alerts.sort((a, b) => a.atMs - b.atMs || Number(a.pause) - Number(b.pause))

export function buildAlerts(durationMs: number, plans: AlertPlan[]): TimerAlert[] {
  return inOrder(plans.flatMap((p) => alertsOf(durationMs, p)))
}

/** A prepped timer is fully set up but doesn't start counting until resume() is called on it. */
export function createTimer(name: string, durationMs: number, plans: AlertPlan[], now: number, prepped = false): Timer {
  return {
    id: uid(),
    name,
    durationMs,
    plans: plans.map((p) => ({ ...p })),
    alerts: buildAlerts(durationMs, plans),
    elapsedMs: 0,
    runningSince: prepped ? null : now,
    pausedBy: prepped ? 'user' : null,
    finishedAt: null,
    createdAt: now,
    prepped,
  }
}

export function elapsedMs(t: Timer, now: number): number {
  const live = t.runningSince === null ? 0 : Math.max(0, now - t.runningSince)
  return Math.min(t.durationMs, t.elapsedMs + live)
}

export function remainingMs(t: Timer, now: number): number {
  return t.durationMs - elapsedMs(t, now)
}

/** The one the card asks about. With several waiting, the earliest: Done moves on to the next. */
export function firingAlert(t: Timer): TimerAlert | undefined {
  return t.alerts.find((a) => a.state === 'firing')
}

/** What went off last: usually one, but two alerts can share a moment. */
export function justFired(t: Timer): TimerAlert[] {
  const firing = t.alerts.filter((a) => a.state === 'firing')
  const latest = Math.max(...firing.map((a) => a.firedAt ?? 0))
  return firing.filter((a) => (a.firedAt ?? 0) === latest)
}

export function nextAlert(t: Timer): TimerAlert | undefined {
  return t.alerts.find((a) => a.state === 'pending')
}

export function statusOf(t: Timer): TimerStatus {
  if (t.prepped) return t.startAt == null ? 'prepped' : t.due ? 'due' : 'waiting'
  if (t.finishedAt !== null) return 'finished'
  if (firingAlert(t)) return 'alert'
  if (t.runningSince === null) return t.pausedBy === 'alert' ? 'held' : 'paused'
  return 'running'
}

/** Something new that needs the cook: a mid-way alert fired, the timer finished, or it's time to put a synced dish on. */
export type TimerEvent = 'alert' | 'finished' | 'due'

/**
 * Bring a timer up to date with the clock: fire due alerts, finish if time is up.
 * Handles any amount of missed time in one call (e.g. after the phone slept).
 * Returns what newly needs attention, if anything; finishing outranks an alert.
 */
export function advance(t: Timer, now: number): TimerEvent | null {
  if (t.prepped) {
    if (t.startAt == null || t.due || t.waitLeftMs != null || now < t.startAt) return null
    t.due = true
    return 'due'
  }
  let event: TimerEvent | null = null
  while (t.runningSince !== null) {
    const elapsed = t.elapsedMs + (now - t.runningSince)
    const next = nextAlert(t)

    if (next && next.atMs <= elapsed && next.atMs < t.durationMs) {
      // A repeat replaces the one before it, if the cook never got to that. A different alert
      // doesn't: "baste" mustn't make "flip" disappear.
      for (const a of t.alerts) if (a.state === 'firing' && a.planId === next.planId) a.state = 'done'
      next.state = 'firing'
      next.firedAt = t.runningSince + (next.atMs - t.elapsedMs)
      if (next.pause) {
        t.elapsedMs = next.atMs
        t.runningSince = null
        t.pausedBy = 'alert'
      }
      event = 'alert'
      continue
    }

    if (elapsed >= t.durationMs) {
      t.finishedAt = t.runningSince + (t.durationMs - t.elapsedMs)
      t.elapsedMs = t.durationMs
      t.runningSince = null
      t.pausedBy = null
      for (const a of t.alerts) a.state = 'done'
      event = 'finished'
    }
    break
  }
  return event
}

/**
 * Confirm the firing alert ("Flipped"). If the alert was holding the countdown, the first Done
 * only marks it seen (the reminders stop, the timer stays held: status 'held'); resuming is
 * the next press (Continue). An alert that wasn't holding is done in one. With several
 * waiting, each gets its own Done.
 */
export function acknowledge(t: Timer, now: number): void {
  const firing = firingAlert(t)
  if (firing) {
    firing.state = firing.pause && t.pausedBy === 'alert' ? 'seen' : 'done'
    return
  }
  for (const a of t.alerts) if (a.state === 'seen') a.state = 'done'
  if (t.pausedBy === 'alert') {
    t.pausedBy = null
    t.runningSince = now
  }
}

/** The alert a held timer is waiting on (seen, not yet continued). */
export function heldAlert(t: Timer): TimerAlert | undefined {
  return t.alerts.find((a) => a.state === 'seen')
}

export function pause(t: Timer, now: number): void {
  if (t.runningSince === null) return
  t.elapsedMs = elapsedMs(t, now)
  t.runningSince = null
  t.pausedBy = 'user'
}

export function resume(t: Timer, now: number): void {
  if (t.finishedAt !== null || t.runningSince !== null) return
  t.prepped = false
  t.syncedAt = t.startAt = t.waitLeftMs = null
  t.due = false
  t.pausedBy = null
  t.runningSince = now
}

/** The end has moved: alerts set before it move along, or are due now if their moment is already behind. */
function followEnd(t: Timer, elapsed: number): void {
  for (const p of t.plans) {
    if (p.kind !== 'at' || p.from !== 'end' || !p.atMs) continue
    const at = Math.max(elapsed, t.durationMs - p.atMs)
    for (const a of t.alerts) if (a.planId === p.id && a.state === 'pending') a.atMs = at
  }
  inOrder(t.alerts)
}

/**
 * Take cooking time off what's left. If that's all of it, the timer finishes now, through the
 * usual finish (the next advance() reports it, with its sound), even from paused: that's how a
 * step is skipped. Alerts that would now fall after the end are dropped.
 */
export function removeTime(t: Timer, ms: number, now: number): void {
  if (t.finishedAt !== null || t.prepped) return
  const elapsed = elapsedMs(t, now)
  t.durationMs = Math.max(elapsed, t.durationMs - ms)
  followEnd(t, elapsed)
  t.alerts = t.alerts.filter((a) => a.state !== 'pending' || a.atMs < t.durationMs)
  if (t.durationMs <= elapsed) {
    // Out of time: let advance() finish it now, paused or not.
    t.elapsedMs = elapsed
    t.runningSince = now
    t.pausedBy = null
    for (const a of t.alerts) if (a.state === 'firing' || a.state === 'seen') a.state = 'done'
  }
}

/** Add cooking time. A finished timer starts running again ("needs another minute"). */
export function addTime(t: Timer, ms: number, now: number): void {
  const before = elapsedMs(t, now)
  t.durationMs += ms
  if (t.finishedAt !== null) {
    t.finishedAt = null
    t.runningSince = now
  }
  followEnd(t, before)
  // Repeating alerts keep repeating through the added time.
  for (const p of t.plans) {
    if (p.kind !== 'every') continue
    const known = new Set(t.alerts.filter((a) => a.planId === p.id).map((a) => a.atMs))
    t.alerts.push(...alertsOf(t.durationMs, p).filter((a) => a.atMs > before && !known.has(a.atMs)))
  }
  inOrder(t.alerts)
}

/**
 * Change a timer's mid-way alerts at any point, including while it runs. Plans it already
 * had are left exactly as they are (one that has gone off doesn't come back). A new plan's
 * times that have already gone by are kept as history (so the bar still shows them) but
 * won't fire. An alert that is firing right now stays until it's confirmed, even if its plan goes.
 */
export function setPlans(t: Timer, plans: AlertPlan[], now: number): void {
  const elapsed = elapsedMs(t, now)
  const had = new Set(t.plans.map((p) => p.id))
  const has = new Set(plans.map((p) => p.id))
  // A held clock must still be releasable.
  const kept = t.alerts.filter((a) => has.has(a.planId) || a.state === 'firing' || a.state === 'seen')
  const fresh = plans.filter((p) => !had.has(p.id)).flatMap((p) => alertsOf(t.durationMs, p))
  for (const a of fresh) if (a.atMs <= elapsed) a.state = 'done'
  t.plans = plans.map((p) => ({ ...p }))
  t.alerts = inOrder([...kept, ...fresh])
}

/** Waiting on the cook: a flip to confirm, a finished timer to dismiss, or a synced dish to put on. */
export function isPending(t: Timer): boolean {
  const status = statusOf(t)
  return status === 'alert' || status === 'finished' || status === 'due'
}

/**
 * How long until something next needs the cook: the soonest finish, flip or synced start
 * across every timer, 0 if something already does, Infinity if nothing ever will (all paused
 * or prepped). The audio uses it to get ready a few seconds before an alarm.
 */
export function msUntilNeeded(timers: Timer[], now: number): number {
  let soonest = Number.POSITIVE_INFINITY
  for (const t of timers) {
    if (isPending(t)) return 0
    const status = statusOf(t)
    if (status === 'waiting') soonest = Math.min(soonest, waitRemainingMs(t, now))
    if (status !== 'running') continue
    const next = nextAlert(t)
    const elapsed = elapsedMs(t, now)
    soonest = Math.min(soonest, next ? next.atMs - elapsed : t.durationMs - elapsed)
  }
  return Math.max(0, soonest)
}

// ---- Sync Finish ----

/** Prepped timers that haven't been given a start time yet: the ones Sync Finish works on. A recipe step isn't: its recipe decides when it goes on. */
export function syncable(timers: Timer[]): Timer[] {
  return timers.filter((t) => statusOf(t) === 'prepped' && !t.step)
}

/**
 * To finish together, everything is timed backwards from the longest dish: it
 * goes on now, and each shorter one waits out the difference first.
 * Returned longest-first, i.e. in the order things go on.
 */
export function syncPlan(timers: Timer[]): { timer: Timer; delayMs: number }[] {
  const group = syncable(timers)
  const longest = Math.max(0, ...group.map((t) => t.durationMs))
  return group
    .map((timer) => ({ timer, delayMs: longest - timer.durationMs }))
    .sort((a, b) => a.delayMs - b.delayMs || a.timer.createdAt - b.timer.createdAt)
}

export function syncFinish(timers: Timer[], now: number): void {
  for (const { timer, delayMs } of syncPlan(timers)) {
    if (delayMs === 0) resume(timer, now)
    else {
      timer.syncedAt = now
      timer.startAt = now + delayMs
      timer.due = false
    }
  }
}

/** How long until a waiting timer's dish goes on. */
export function waitRemainingMs(t: Timer, now: number): number {
  return t.waitLeftMs ?? Math.max(0, (t.startAt ?? now) - now)
}

/** How far through its pre-timer a waiting timer is, 0–1. */
export function waitProgress(t: Timer, now: number): number {
  if (t.startAt == null || t.syncedAt == null || t.startAt <= t.syncedAt) return 1
  return Math.min(1, Math.max(0, 1 - waitRemainingMs(t, now) / (t.startAt - t.syncedAt)))
}

// ---- Pause all ----
// Everything that is counting stops together and later restarts together, which
// is the simple, legible way to keep a synced meal lined up when the kitchen
// falls behind: nothing depends on anything else, the whole plan just shifts.

const isCounting = (t: Timer) => statusOf(t) === 'running' || (statusOf(t) === 'waiting' && t.waitLeftMs == null)
const stoppedByAll = (t: Timer) => t.pausedBy === 'all' || t.waitLeftMs != null

export function countingTimers(timers: Timer[]): number {
  return timers.filter(isCounting).length
}

export function anyPausedByAll(timers: Timer[]): boolean {
  return timers.some(stoppedByAll)
}

export function pauseAll(timers: Timer[], now: number): void {
  for (const t of timers) {
    if (!isCounting(t)) continue
    if (t.prepped) t.waitLeftMs = waitRemainingMs(t, now)
    else {
      pause(t, now)
      t.pausedBy = 'all'
    }
  }
}

/** Restarts only what Pause all stopped; a timer the cook paused by hand stays paused. */
export function resumeAll(timers: Timer[], now: number): void {
  for (const t of timers) {
    if (t.prepped && t.waitLeftMs != null) {
      const whole = (t.startAt ?? now) - (t.syncedAt ?? now)
      t.startAt = now + t.waitLeftMs
      t.syncedAt = t.startAt - whole // keeps its progress bar where it was
      t.waitLeftMs = null
    } else if (t.pausedBy === 'all') resume(t, now)
  }
}

/** Anything in the list: a timer, or an instruction from a recipe. */
export type Card = Timer | Note

/**
 * Display order: whatever needs hands first (a finished timer; a flip, a synced dish or a
 * recipe's next step to put on, an instruction to follow), then whatever is ready soonest,
 * then synced timers by when they go on, then prepped timers in the order they were set up.
 * Running timers all drain at the same rate, so this only changes on real
 * events (time added, pause, an alert firing).
 */
export function displayOrder<C extends Card>(cards: C[], now: number): C[] {
  const rank = (c: Card) => {
    if (isNote(c)) return 1
    const status = statusOf(c)
    if (status === 'prepped' && c.step) return 1
    return { finished: 0, alert: 1, due: 1, running: 2, paused: 2, held: 2, waiting: 3, prepped: 4 }[status]
  }
  const left = (c: Card) => (isNote(c) ? 0 : c.prepped ? (c.startAt ?? 0) : remainingMs(c, now))
  return [...cards].sort((a, b) => rank(a) - rank(b) || left(a) - left(b) || a.createdAt - b.createdAt)
}
