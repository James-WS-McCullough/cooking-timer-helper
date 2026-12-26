// What's kept on the device, and how old copies of it are brought up to date.
// Parsing never throws and never drops data it can make sense of: a cook's
// presets should survive any update.

import type { TimeHistory } from './history'
import type { Note, Recipe, Run } from './recipe'
import type { AlertPlan, Timer } from './timer'

export type { Note } from './recipe'

export interface Preset {
  id: string
  name: string
  durationMs: number
  plans: AlertPlan[]
}

export interface Saved {
  version: number
  timers: Timer[]
  notes: Note[]
  runs: Run[]
  recipes: Recipe[]
  presets: Preset[]
  history: TimeHistory
}

/** The key's "v1" predates the version field below and stays put, so nobody's data is orphaned. */
export const STORAGE_KEY = 'sizzle:v1'

/**
 * Bump when the saved shape changes in a way old code or new code would trip
 * over, and add a step to MIGRATIONS that upgrades the previous version.
 *   1: timers + presets (no version field)
 *   2: + history; timers may carry prepped / sync fields; every timer and preset has a plan
 *   3: + notes, runs, recipes (chains of steps); a timer may carry a step ref
 *   4: a plan may be kind 'at' (once, atMs from the start or the end), and its label the cook's own; nothing older needs changing
 *   5: a timer, preset or timer step has a list of `plans` (was one `plan`, perhaps of kind 'none'); an alert says which it's from
 */
export const CURRENT_VERSION = 5

type Loose = Record<string, unknown>

/** The id given to the one plan an item had before version 5 (ids only need to differ within an item). */
const ONLY_PLAN = 'only'

const MIGRATIONS: Record<number, (data: Loose) => void> = {
  1: (data) => {
    data.history = {}
    for (const timer of data.timers as Loose[]) {
      timer.alerts ??= []
      timer.prepped ??= false
    }
  },
  2: (data) => {
    data.notes = []
    data.runs = []
    data.recipes = []
  },
  3: () => {},
  4: (data) => {
    const recipes = [...(data.recipes as Loose[]), ...(data.runs as Loose[]).map((r) => r.recipe as Loose)]
    const steps = recipes.flatMap((r) => (r.steps as Loose[]).filter((s) => s.kind === 'timer'))
    for (const item of [...(data.timers as Loose[]), ...(data.presets as Loose[]), ...steps]) {
      const { plan } = item
      item.plans = isRecord(plan) && plan.kind !== 'none' ? [{ ...plan, id: ONLY_PLAN }] : []
      delete item.plan
      if (Array.isArray(item.alerts)) for (const a of item.alerts) if (isRecord(a)) a.planId = ONLY_PLAN
    }
  },
}

const isRecord = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const usable = (item: unknown): item is Loose =>
  isRecord(item) && typeof item.id === 'string' && typeof item.durationMs === 'number' && item.durationMs > 0
const usableNote = (item: unknown): item is Loose =>
  isRecord(item) && typeof item.id === 'string' && typeof item.text === 'string' && isRecord(item.step)
const usableRecipe = (item: unknown): item is Loose =>
  isRecord(item) && typeof item.id === 'string' && Array.isArray(item.steps) && item.steps.every(isRecord)
const usableRun = (item: unknown): item is Loose =>
  isRecord(item) &&
  typeof item.id === 'string' &&
  usableRecipe(item.recipe) &&
  Array.isArray(item.done) &&
  Array.isArray(item.active)

export function emptySaved(): Saved {
  return { version: CURRENT_VERSION, timers: [], notes: [], runs: [], recipes: [], presets: [], history: {} }
}

export function parseSaved(raw: string | null): Saved {
  if (!raw) return emptySaved()
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return emptySaved()
  }
  if (!isRecord(data)) return emptySaved()

  // Anything that isn't a recognisable timer or preset is dropped on its own, not with the rest.
  data.timers = Array.isArray(data.timers) ? data.timers.filter(usable) : []
  data.presets = Array.isArray(data.presets) ? data.presets.filter(usable) : []
  data.notes = Array.isArray(data.notes) ? data.notes.filter(usableNote) : []
  data.recipes = Array.isArray(data.recipes) ? data.recipes.filter(usableRecipe) : []
  data.runs = Array.isArray(data.runs) ? data.runs.filter(usableRun) : []

  let version = typeof data.version === 'number' ? data.version : 1
  while (version < CURRENT_VERSION) {
    MIGRATIONS[version]?.(data)
    version++
  }

  return {
    // Written by a newer Sizzle (say, another tab mid-update): keep its version so we don't claim to have downgraded it.
    version: Math.max(version, CURRENT_VERSION),
    timers: data.timers as Timer[],
    notes: data.notes as Note[],
    runs: data.runs as Run[],
    recipes: data.recipes as Recipe[],
    presets: data.presets as Preset[],
    history: isRecord(data.history) ? (data.history as TimeHistory) : {},
  }
}

export function serialise(saved: Omit<Saved, 'version'>): string {
  return JSON.stringify({ version: CURRENT_VERSION, ...saved })
}
