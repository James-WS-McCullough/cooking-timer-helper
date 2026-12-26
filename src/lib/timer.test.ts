import { describe, expect, it } from 'vitest'
import { formatClock, formatDuration, tidyName } from './format'
import {
  type AlertPlan,
  acknowledge,
  addTime,
  advance,
  anyPausedByAll,
  buildAlerts,
  countingTimers,
  createTimer,
  displayOrder,
  firingAlert,
  isPending,
  justFired,
  msUntilNeeded,
  NO_ALERTS,
  pause,
  pauseAll,
  remainingMs,
  removeTime,
  resume,
  resumeAll,
  setPlans,
  statusOf,
  syncable,
  syncFinish,
  syncPlan,
  waitProgress,
  waitRemainingMs,
} from './timer'

const MIN = 60_000
const T0 = 1_000_000

const half = (pause: boolean): AlertPlan[] => [{ id: 'half', kind: 'half', everyMs: 0, label: 'Flip', pause }]
const every = (min: number, pause = false): AlertPlan[] => [
  { id: 'every', kind: 'every', everyMs: min * MIN, label: 'Flip', pause },
]

describe('buildAlerts', () => {
  it('puts a single alert at the halfway point', () => {
    expect(buildAlerts(40 * MIN, half(true)).map((a) => a.atMs)).toEqual([20 * MIN])
  })

  it('repeats every N minutes but never on the finish line', () => {
    expect(buildAlerts(6 * MIN, every(2)).map((a) => a.atMs)).toEqual([2 * MIN, 4 * MIN])
    expect(buildAlerts(5 * MIN, every(2)).map((a) => a.atMs)).toEqual([2 * MIN, 4 * MIN])
  })

  it('has none for a plain timer', () => {
    expect(buildAlerts(10 * MIN, NO_ALERTS)).toEqual([])
  })
})

describe('plain timer', () => {
  it('counts down and finishes at the exact moment, even if checked late', () => {
    const t = createTimer('Rice', 10 * MIN, NO_ALERTS, T0)
    expect(remainingMs(t, T0 + 4 * MIN)).toBe(6 * MIN)
    advance(t, T0 + 25 * MIN) // phone was asleep
    expect(statusOf(t)).toBe('finished')
    expect(t.finishedAt).toBe(T0 + 10 * MIN)
    expect(remainingMs(t, T0 + 25 * MIN)).toBe(0)
  })

  it('pauses and resumes without losing time', () => {
    const t = createTimer('', 10 * MIN, NO_ALERTS, T0)
    pause(t, T0 + 3 * MIN)
    expect(statusOf(t)).toBe('paused')
    expect(remainingMs(t, T0 + 8 * MIN)).toBe(7 * MIN)
    resume(t, T0 + 8 * MIN)
    advance(t, T0 + 15 * MIN)
    expect(t.finishedAt).toBe(T0 + 15 * MIN)
  })
})

describe('pausing flip alert (oven)', () => {
  it('holds the countdown at the flip point until acknowledged', () => {
    const t = createTimer('Potatoes', 40 * MIN, half(true), T0)
    advance(t, T0 + 21 * MIN)
    expect(statusOf(t)).toBe('alert')
    expect(t.pausedBy).toBe('alert')
    expect(t.alerts[0].firedAt).toBe(T0 + 20 * MIN)
    expect(remainingMs(t, T0 + 23 * MIN)).toBe(20 * MIN) // held, not draining

    acknowledge(t, T0 + 22 * MIN) // seen: quiet, still held
    expect(statusOf(t)).toBe('held')
    expect(remainingMs(t, T0 + 23 * MIN)).toBe(20 * MIN)
    acknowledge(t, T0 + 23 * MIN) // continue
    expect(statusOf(t)).toBe('running')
    advance(t, T0 + 43 * MIN)
    expect(t.finishedAt).toBe(T0 + 43 * MIN)
  })
})

describe('non-pausing repeat alerts (pan)', () => {
  it('keeps the clock running while an alert is firing', () => {
    const t = createTimer('Fry', 6 * MIN, every(2), T0)
    advance(t, T0 + 2 * MIN + 5000)
    expect(statusOf(t)).toBe('alert')
    expect(remainingMs(t, T0 + 2 * MIN + 5000)).toBe(4 * MIN - 5000)
    acknowledge(t, T0 + 2 * MIN + 6000)
    expect(statusOf(t)).toBe('running')
  })

  it('collapses missed alerts into the latest one', () => {
    const t = createTimer('Fry', 6 * MIN, every(2), T0)
    advance(t, T0 + 5 * MIN)
    expect(t.alerts.map((a) => a.state)).toEqual(['done', 'firing'])
    expect(t.alerts[1].firedAt).toBe(T0 + 4 * MIN)
  })

  it('finishing clears an unacknowledged alert', () => {
    const t = createTimer('Fry', 6 * MIN, every(2), T0)
    advance(t, T0 + 7 * MIN)
    expect(statusOf(t)).toBe('finished')
    expect(t.alerts.every((a) => a.state === 'done')).toBe(true)
  })
})

describe('addTime', () => {
  it('restarts a finished timer for the extra time', () => {
    const t = createTimer('', 5 * MIN, NO_ALERTS, T0)
    advance(t, T0 + 6 * MIN)
    addTime(t, MIN, T0 + 6 * MIN)
    expect(statusOf(t)).toBe('running')
    expect(remainingMs(t, T0 + 6 * MIN)).toBe(MIN)
    advance(t, T0 + 7 * MIN)
    expect(t.finishedAt).toBe(T0 + 7 * MIN)
  })

  it('extends repeating alerts into the added time', () => {
    const t = createTimer('Fry', 6 * MIN, every(2), T0)
    advance(t, T0 + 1 * MIN)
    addTime(t, 3 * MIN, T0 + 1 * MIN)
    expect(t.alerts.map((a) => a.atMs)).toEqual([2 * MIN, 4 * MIN, 6 * MIN, 8 * MIN])
  })
})

describe('events', () => {
  it('reports each new thing that needs the cook, once', () => {
    const t = createTimer('Fry', 6 * MIN, every(2), T0)
    expect(advance(t, T0 + MIN)).toBeNull()
    expect(isPending(t)).toBe(false)
    expect(advance(t, T0 + 2 * MIN)).toBe('alert')
    expect(isPending(t)).toBe(true)
    expect(advance(t, T0 + 2 * MIN + 500)).toBeNull()
    expect(advance(t, T0 + 4 * MIN)).toBe('alert')
    expect(advance(t, T0 + 6 * MIN)).toBe('finished')
    expect(advance(t, T0 + 7 * MIN)).toBeNull()
    expect(isPending(t)).toBe(true)
  })

  it('reports only the finish when an alert and the finish were both missed', () => {
    const t = createTimer('Fry', 6 * MIN, every(2), T0)
    expect(advance(t, T0 + 10 * MIN)).toBe('finished')
  })
})

describe('several alerts on one timer', () => {
  const plan = (id: string, minutes: number, pause = false, from: 'start' | 'end' = 'start'): AlertPlan => ({
    id,
    kind: 'at',
    everyMs: 0,
    atMs: minutes * MIN,
    from,
    label: id,
    pause,
  })
  const firing = (t: ReturnType<typeof createTimer>) => firingAlert(t)?.label

  it('go off in order of time, whatever order they were added in', () => {
    const t = createTimer('Beef', 60 * MIN, [plan('rest', 10, false, 'end'), ...half(true), plan('baste', 15)], T0)
    expect(t.alerts.map((a) => a.atMs / MIN)).toEqual([15, 30, 50])
  })

  it('one the cook has not got to is not replaced by a different one: each gets its Done', () => {
    const t = createTimer('Beef', 60 * MIN, [plan('flip', 10), plan('baste', 11)], T0)
    advance(t, T0 + 10 * MIN)
    advance(t, T0 + 11 * MIN)
    expect(justFired(t).map((a) => a.label)).toEqual(['baste']) // what's new is what's announced
    expect(firing(t)).toBe('flip')
    acknowledge(t, T0 + 12 * MIN)
    expect(firing(t)).toBe('baste')
    acknowledge(t, T0 + 12 * MIN)
    expect(statusOf(t)).toBe('running')
  })

  it('at the same moment, both are asked for, and a hold still needs its Continue', () => {
    const t = createTimer('Beef', 60 * MIN, [...half(true), plan('baste', 30)], T0) // whichever was added first
    expect(advance(t, T0 + 30 * MIN)).toBe('alert')
    expect(justFired(t).map((a) => a.label)).toEqual(['baste', 'Flip'])
    acknowledge(t, T0 + 31 * MIN)
    expect(firing(t)).toBe('Flip')
    acknowledge(t, T0 + 32 * MIN)
    expect(statusOf(t)).toBe('held')
    expect(remainingMs(t, T0 + 33 * MIN)).toBe(30 * MIN)
    acknowledge(t, T0 + 33 * MIN)
    expect(statusOf(t)).toBe('running')
  })

  it('two holds at the same moment are taken one after the other', () => {
    const t = createTimer('Beef', 60 * MIN, [plan('one', 30, true), plan('two', 30, true)], T0)
    advance(t, T0 + 30 * MIN)
    acknowledge(t, T0 + 31 * MIN)
    acknowledge(t, T0 + 31 * MIN)
    expect(advance(t, T0 + 31 * MIN)).toBe('alert')
    expect(firing(t)).toBe('two')
    expect(remainingMs(t, T0 + 40 * MIN)).toBe(30 * MIN)
  })

  it('adding one leaves the others be: one that has gone off does not come back', () => {
    const rest = plan('rest', 10, false, 'end')
    const t = createTimer('Beef', 60 * MIN, [rest], T0)
    advance(t, T0 + 50 * MIN)
    acknowledge(t, T0 + 50 * MIN)
    addTime(t, 10 * MIN, T0 + 51 * MIN) // 10 from the end is now ahead again
    setPlans(t, [rest, plan('baste', 55)], T0 + 51 * MIN)
    expect(t.alerts.map((a) => [a.label, a.state])).toEqual([
      ['rest', 'done'],
      ['baste', 'pending'],
    ])
  })

  it('added time carries on the repeats and moves only what is set from the end', () => {
    const t = createTimer('Beef', 6 * MIN, [...every(2), plan('rest', 1, false, 'end'), plan('baste', 3)], T0)
    addTime(t, 3 * MIN, T0 + MIN)
    expect(t.alerts.map((a) => a.atMs / MIN)).toEqual([2, 3, 4, 6, 8, 8])
  })
})

describe('setPlans (the bell on a card)', () => {
  it('adds alerts to a timer that is already running; only future ones fire', () => {
    const t = createTimer('Fry', 10 * MIN, NO_ALERTS, T0)
    setPlans(t, every(3), T0 + 4 * MIN)
    expect(t.alerts.map((a) => [a.atMs / MIN, a.state])).toEqual([
      [3, 'done'],
      [6, 'pending'],
      [9, 'pending'],
    ])
    expect(advance(t, T0 + 5 * MIN)).toBeNull()
    expect(advance(t, T0 + 6 * MIN)).toBe('alert')
  })

  it('removes alerts', () => {
    const t = createTimer('Fry', 10 * MIN, every(3), T0)
    setPlans(t, NO_ALERTS, T0 + MIN)
    expect(t.alerts).toEqual([])
    expect(advance(t, T0 + 5 * MIN)).toBeNull()
  })

  it('keeps an alert that is firing, so a held clock can still be released', () => {
    const t = createTimer('Potatoes', 10 * MIN, half(true), T0)
    advance(t, T0 + 5 * MIN)
    setPlans(t, NO_ALERTS, T0 + 6 * MIN)
    expect(statusOf(t)).toBe('alert')
    acknowledge(t, T0 + 6 * MIN)
    expect(statusOf(t)).toBe('held')
    acknowledge(t, T0 + 6 * MIN)
    expect(statusOf(t)).toBe('running')
  })

  it('works on a prepped timer before it starts', () => {
    const t = createTimer('Potatoes', 40 * MIN, NO_ALERTS, T0, true)
    setPlans(t, half(true), T0 + 30 * MIN)
    resume(t, T0 + 60 * MIN)
    expect(advance(t, T0 + 80 * MIN)).toBe('alert')
  })
})

describe('prepped timers', () => {
  it('wait at full time until started, however long that takes', () => {
    const t = createTimer('Potatoes', 40 * MIN, half(true), T0, true)
    expect(statusOf(t)).toBe('prepped')
    expect(advance(t, T0 + 90 * MIN)).toBeNull()
    expect(remainingMs(t, T0 + 90 * MIN)).toBe(40 * MIN)
    expect(isPending(t)).toBe(false)

    resume(t, T0 + 90 * MIN)
    expect(statusOf(t)).toBe('running')
    expect(advance(t, T0 + 111 * MIN)).toBe('alert')
    expect(t.alerts[0].firedAt).toBe(T0 + 110 * MIN)
  })

  it('queue below everything that is already cooking', () => {
    const prepA = createTimer('Prep A', 2 * MIN, NO_ALERTS, T0, true)
    const rice = createTimer('Rice', 10 * MIN, NO_ALERTS, T0 + 1)
    const prepB = createTimer('Prep B', 1 * MIN, NO_ALERTS, T0 + 2, true)
    expect(displayOrder([prepA, rice, prepB], T0 + MIN).map((t) => t.name)).toEqual(['Rice', 'Prep A', 'Prep B'])
  })
})

describe('Sync Finish', () => {
  const meal = () => [
    createTimer('Veg', 8 * MIN, NO_ALERTS, T0, true),
    createTimer('Roast', 40 * MIN, NO_ALERTS, T0 + 1, true),
    createTimer('Chicken', 25 * MIN, NO_ALERTS, T0 + 2, true),
  ]

  it('plans backwards from the longest dish', () => {
    expect(syncPlan(meal()).map((p) => [p.timer.name, p.delayMs / MIN])).toEqual([
      ['Roast', 0],
      ['Chicken', 15],
      ['Veg', 32],
    ])
  })

  it('starts the longest now and gives the rest a pre-timer', () => {
    const [veg, roast, chicken] = meal()
    syncFinish([veg, roast, chicken], T0)
    expect(statusOf(roast)).toBe('running')
    expect(statusOf(chicken)).toBe('waiting')
    expect(chicken.startAt).toBe(T0 + 15 * MIN)
    expect(waitProgress(veg, T0 + 16 * MIN)).toBe(0.5)
    expect(syncable([veg, roast, chicken])).toEqual([])
  })

  it('asks for the dish to go on when its pre-timer ends, once, and waits for Start', () => {
    const [veg, roast, chicken] = meal()
    syncFinish([veg, roast, chicken], T0)
    expect(advance(chicken, T0 + 14 * MIN)).toBeNull()
    expect(advance(chicken, T0 + 15 * MIN)).toBe('due')
    expect(advance(chicken, T0 + 16 * MIN)).toBeNull()
    expect(statusOf(chicken)).toBe('due')
    expect(isPending(chicken)).toBe(true)
    expect(remainingMs(chicken, T0 + 20 * MIN)).toBe(25 * MIN) // not cooking until confirmed

    resume(chicken, T0 + 16 * MIN)
    expect(statusOf(chicken)).toBe('running')
    advance(chicken, T0 + 41 * MIN)
    expect(chicken.finishedAt).toBe(T0 + 41 * MIN)
  })

  it('leaves running timers and already-synced ones alone, and lets a dish go on early', () => {
    const [veg, roast, chicken] = meal()
    const rice = createTimer('Rice', 60 * MIN, NO_ALERTS, T0)
    syncFinish([veg, roast, chicken, rice], T0)
    expect(veg.startAt).toBe(T0 + 32 * MIN) // measured against the roast, not the rice
    resume(veg, T0 + 5 * MIN)
    expect(statusOf(veg)).toBe('running')
    expect(veg.startAt).toBeNull()
  })

  it('orders: due with the other pending cards, waiting by start time, unsynced prep last', () => {
    const [veg, roast, chicken] = meal()
    syncFinish([veg, roast, chicken], T0)
    const later = createTimer('Gravy', 5 * MIN, NO_ALERTS, T0 + 3, true)
    const names = (now: number) => displayOrder([later, veg, roast, chicken], now).map((t) => t.name)
    expect(names(T0 + MIN)).toEqual(['Roast', 'Chicken', 'Veg', 'Gravy'])
    advance(chicken, T0 + 15 * MIN)
    expect(names(T0 + 15 * MIN)).toEqual(['Chicken', 'Roast', 'Veg', 'Gravy'])
  })
})

describe('Pause all / Resume all', () => {
  it('stops and restarts running timers together, leaving hand-paused ones alone', () => {
    const rice = createTimer('Rice', 10 * MIN, NO_ALERTS, T0)
    const eggs = createTimer('Eggs', 6 * MIN, NO_ALERTS, T0)
    const mine = createTimer('Mine', 8 * MIN, NO_ALERTS, T0)
    pause(mine, T0 + MIN)
    expect(countingTimers([rice, eggs, mine])).toBe(2)

    pauseAll([rice, eggs, mine], T0 + 2 * MIN)
    expect([rice, eggs].map(statusOf)).toEqual(['paused', 'paused'])
    expect(anyPausedByAll([rice, eggs, mine])).toBe(true)
    expect(remainingMs(rice, T0 + 30 * MIN)).toBe(8 * MIN)

    resumeAll([rice, eggs, mine], T0 + 30 * MIN)
    expect([rice, eggs, mine].map(statusOf)).toEqual(['running', 'running', 'paused'])
    expect(anyPausedByAll([rice, eggs, mine])).toBe(false)
    advance(rice, T0 + 38 * MIN)
    expect(rice.finishedAt).toBe(T0 + 38 * MIN)
  })

  it('freezes Sync pre-timers too, so a synced meal shifts as one block', () => {
    const roast = createTimer('Roast', 40 * MIN, NO_ALERTS, T0, true)
    const veg = createTimer('Veg', 10 * MIN, NO_ALERTS, T0 + 1, true)
    syncFinish([roast, veg], T0)
    pauseAll([roast, veg], T0 + 10 * MIN)
    expect(waitRemainingMs(veg, T0 + 25 * MIN)).toBe(20 * MIN)
    expect(advance(veg, T0 + 60 * MIN)).toBeNull() // doesn't come due while frozen

    resumeAll([roast, veg], T0 + 25 * MIN)
    expect(veg.startAt).toBe(T0 + 45 * MIN)
    expect(waitProgress(veg, T0 + 25 * MIN)).toBeCloseTo(1 / 3)
    expect(advance(veg, T0 + 45 * MIN)).toBe('due')
    // both still land together: roast has 30 left at 25 → 55; veg on at 45 + 10 → 55
    expect(remainingMs(roast, T0 + 25 * MIN)).toBe(30 * MIN)
  })

  it('leaves pending, finished and plain prepped timers untouched', () => {
    const done = createTimer('Done', MIN, NO_ALERTS, T0)
    advance(done, T0 + 2 * MIN)
    const prepped = createTimer('Later', 5 * MIN, NO_ALERTS, T0, true)
    pauseAll([done, prepped], T0 + 3 * MIN)
    expect([done, prepped].map(statusOf)).toEqual(['finished', 'prepped'])
    expect(anyPausedByAll([done, prepped])).toBe(false)
  })
})

describe('displayOrder', () => {
  it('puts pending cards first, then soonest to finish', () => {
    const rice = createTimer('Rice', 10 * MIN, NO_ALERTS, T0)
    const eggs = createTimer('Eggs', 4 * MIN, NO_ALERTS, T0 + 1)
    const fry = createTimer('Fry', 20 * MIN, every(2), T0 + 2)
    const names = (now: number) => displayOrder([rice, eggs, fry], now).map((t) => t.name)
    expect(names(T0 + MIN)).toEqual(['Eggs', 'Rice', 'Fry'])

    advance(fry, T0 + 2 * MIN + 2)
    expect(names(T0 + 2 * MIN + 2)).toEqual(['Fry', 'Eggs', 'Rice'])

    acknowledge(fry, T0 + 2 * MIN + 2)
    addTime(eggs, 7 * MIN, T0 + 3 * MIN)
    expect(names(T0 + 3 * MIN)).toEqual(['Rice', 'Eggs', 'Fry'])
  })
})

describe('format', () => {
  it('formats clocks', () => {
    expect(formatClock(20 * MIN)).toBe('20:00')
    expect(formatClock(59_001)).toBe('1:00')
    expect(formatClock(65 * MIN)).toBe('1:05:00')
    expect(formatDuration(90_000)).toBe('1 min 30 s')
  })

  it('capitalises names typed entirely in lowercase, and nothing else', () => {
    expect(tidyName('garlic bread')).toBe('Garlic bread')
    expect(tidyName('  nanas   secret thing ')).toBe('Nanas secret thing')
    expect(tidyName('BBQ ribs')).toBe('BBQ ribs')
    expect(tidyName('mac n Cheese')).toBe('mac n Cheese')
    expect(tidyName('élan')).toBe('Élan')
    expect(tidyName('2 eggs')).toBe('2 eggs')
    expect(tidyName('')).toBe('')
  })
})

describe('msUntilNeeded', () => {
  it('is the soonest finish, flip or synced start; 0 once something is waiting; never for nothing running', () => {
    const now = 1_000_000
    const rice = createTimer('Rice', 10 * MIN, NO_ALERTS, now)
    const eggs = createTimer('Eggs', 6 * MIN, [{ id: 'p', kind: 'half', everyMs: 0, label: 'Flip', pause: false }], now)
    expect(msUntilNeeded([rice, eggs], now)).toBe(3 * MIN) // the eggs' halfway flip
    expect(msUntilNeeded([rice, eggs], now + 3 * MIN + 1000)).toBe(0) // it's due
    advance(eggs, now + 3 * MIN + 1000) // fires it
    expect(msUntilNeeded([rice, eggs], now + 3 * MIN + 1000)).toBe(0) // waiting on the cook
    acknowledge(eggs, now + 3 * MIN + 1000)
    expect(msUntilNeeded([rice, eggs], now + 4 * MIN)).toBe(2 * MIN) // the eggs finish before the rice
    const prepped = createTimer('Later', 5 * MIN, NO_ALERTS, now, true)
    expect(msUntilNeeded([prepped], now)).toBe(Number.POSITIVE_INFINITY)
    pause(rice, now + 4 * MIN)
    expect(msUntilNeeded([rice, prepped], now + 4 * MIN)).toBe(Number.POSITIVE_INFINITY)
  })
})

describe('a holding alert takes two presses: seen, then continue', () => {
  it('the first Done stops it needing the cook but keeps the clock held; the second resumes', () => {
    const now = 1_000_000
    const t = createTimer(
      'Potatoes',
      20 * MIN,
      [{ id: 'p', kind: 'half', everyMs: 0, label: 'Flip', pause: true }],
      now,
    )
    expect(advance(t, now + 10 * MIN + 1000)).toBe('alert')
    expect(statusOf(t)).toBe('alert')
    expect(isPending(t)).toBe(true)
    acknowledge(t, now + 11 * MIN)
    expect(statusOf(t)).toBe('held')
    expect(isPending(t)).toBe(false) // no more reminders
    expect(remainingMs(t, now + 15 * MIN)).toBe(10 * MIN) // still held at halfway
    acknowledge(t, now + 15 * MIN)
    expect(statusOf(t)).toBe('running')
    expect(remainingMs(t, now + 16 * MIN)).toBe(9 * MIN)
    expect(t.alerts[0]?.state).toBe('done')
  })

  it('an alert that does not hold is done in one press', () => {
    const now = 1_000_000
    const t = createTimer(
      'Sauce',
      10 * MIN,
      [{ id: 'p', kind: 'every', everyMs: 2 * MIN, label: 'Stir', pause: false }],
      now,
    )
    advance(t, now + 2 * MIN + 1000)
    acknowledge(t, now + 2 * MIN + 1000)
    expect(statusOf(t)).toBe('running')
    expect(t.alerts[0]?.state).toBe('done')
  })
})

describe('removeTime (−30s)', () => {
  it('takes time off what is left, and drops alerts that would now fall after the end', () => {
    const now = 1_000_000
    const t = createTimer(
      'Rice',
      10 * MIN,
      [{ id: 'p', kind: 'every', everyMs: 3 * MIN, label: 'Stir', pause: false }],
      now,
    )
    removeTime(t, 30_000, now + MIN)
    expect(remainingMs(t, now + MIN)).toBe(8.5 * MIN)
    removeTime(t, 2 * MIN, now + MIN)
    expect(t.durationMs).toBe(7.5 * MIN)
    expect(t.alerts.map((a) => a.atMs)).toEqual([3 * MIN, 6 * MIN])
  })

  it('with less than that left, the timer finishes now, through the usual finish, even when paused', () => {
    const now = 1_000_000
    const t = createTimer('Eggs', MIN, NO_ALERTS, now)
    pause(t, now + 40_000)
    removeTime(t, 30_000, now + 50_000)
    expect(advance(t, now + 50_000)).toBe('finished')
    expect(t.finishedAt).toBe(now + 50_000)
    expect(statusOf(t)).toBe('finished')
  })

  it('does nothing to a finished or prepped timer', () => {
    const now = 1_000_000
    const p = createTimer('Later', 5 * MIN, NO_ALERTS, now, true)
    removeTime(p, 30_000, now)
    expect(p.durationMs).toBe(5 * MIN)
  })
})

describe('an alert at a set time', () => {
  const at = (minutes: number, from: 'start' | 'end', pause = false) => [
    { id: 'at', kind: 'at' as const, everyMs: 0, atMs: minutes * MIN, from, label: 'Take out', pause },
  ]
  const times = (t: ReturnType<typeof createTimer>) => t.alerts.map((a) => a.atMs / MIN)

  it('is counted from the start or the end, and must fall inside the timer', () => {
    expect(times(createTimer('Beef', 60 * MIN, at(10, 'start'), T0))).toEqual([10])
    expect(times(createTimer('Beef', 60 * MIN, at(10, 'end'), T0))).toEqual([50])
    expect(times(createTimer('Beef', 10 * MIN, at(10, 'start'), T0))).toEqual([])
    expect(times(createTimer('Beef', 10 * MIN, at(10, 'end'), T0))).toEqual([])
  })

  it("carries the mark of a label in the cook's own words", () => {
    const own = at(10, 'end').map((p) => ({ ...p, label: 'Take it out to rest', own: true }))
    expect(createTimer('Beef', 60 * MIN, own, T0).alerts[0]).toMatchObject({ label: 'Take it out to rest', own: true })
    expect(createTimer('Beef', 60 * MIN, at(10, 'end'), T0).alerts[0]?.own).toBeUndefined()
  })

  it('holds the clock only if asked to', () => {
    const rests = createTimer('Beef', 60 * MIN, at(10, 'end'), T0)
    expect(advance(rests, T0 + 50 * MIN)).toBe('alert')
    expect(remainingMs(rests, T0 + 52 * MIN)).toBe(8 * MIN)
    const holds = createTimer('Beef', 60 * MIN, at(10, 'end', true), T0)
    advance(holds, T0 + 51 * MIN)
    expect(remainingMs(holds, T0 + 55 * MIN)).toBe(10 * MIN)
  })

  it('set from the end, it follows the end when time is added or taken; from the start, it stays', () => {
    const end = createTimer('Beef', 60 * MIN, at(10, 'end'), T0)
    addTime(end, 5 * MIN, T0 + MIN)
    expect(times(end)).toEqual([55])
    removeTime(end, 15 * MIN, T0 + MIN)
    expect(times(end)).toEqual([40])
    const start = createTimer('Beef', 60 * MIN, at(10, 'start'), T0)
    addTime(start, 5 * MIN, T0 + MIN)
    expect(times(start)).toEqual([10])
  })

  it('goes off at once, without winding the clock back, if taking time off jumps past its moment', () => {
    const t = createTimer('Beef', 60 * MIN, at(10, 'end', true), T0)
    removeTime(t, 5 * MIN, T0 + 48 * MIN)
    expect(advance(t, T0 + 48 * MIN)).toBe('alert')
    expect(remainingMs(t, T0 + 48 * MIN)).toBe(7 * MIN)
  })

  it('does not go off again when time is added after it', () => {
    const t = createTimer('Beef', 60 * MIN, at(10, 'end'), T0)
    advance(t, T0 + 50 * MIN)
    acknowledge(t, T0 + 50 * MIN)
    addTime(t, 5 * MIN, T0 + 51 * MIN)
    expect(advance(t, T0 + 56 * MIN)).toBeNull()
  })
})
