import { set } from './store'

/**
 * Loading is twelve real jobs, one for each wheel of the loading core.
 * Progress is finished work divided by total work. Weights are measured costs in milliseconds
 * (see README), so the drums move at a fairly even pace. Nothing here waits on a clock.
 */
export interface Job {
  id: string
  /** What the visitor reads while it runs. */
  label: string
  weight: number
}

export const JOBS: readonly Job[] = [
  { id: 'letters', label: 'Cutting small letters', weight: 60 },
  { id: 'titles', label: 'Cutting the titles', weight: 60 },
  { id: 'drawings', label: 'Unrolling the drawings', weight: 120 },
  { id: 'grime', label: 'Ageing the brass', weight: 90 },
  { id: 'rock', label: 'Breaking rock and ice', weight: 90 },
  { id: 'frame', label: 'Raising the frame', weight: 260 },
  { id: 'wheels', label: 'Cutting the great wheels', weight: 320 },
  { id: 'worlds', label: 'Turning the planets', weight: 300 },
  { id: 'heart', label: 'Hanging the balance', weight: 220 },
  { id: 'assembly', label: 'Fitting the parts', weight: 300 },
  { id: 'shaders', label: 'Polishing', weight: 2600 },
  { id: 'light', label: 'Trimming the lamp', weight: 900 },
]

const total = JOBS.reduce((a, j) => a + j.weight, 0)
const done = new Set<string>()
const listeners = new Set<(index: number) => void>()

/** Milliseconds each job really took, for tuning the weights. */
export const timings: Record<string, number> = {}

export const isDone = (index: number) => done.has(JOBS[index].id)

export function onJobDone(fn: (index: number) => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

const finished = () => JOBS.reduce((a, j) => a + (done.has(j.id) ? j.weight : 0), 0)

/** Runs one job. `part` reports real partial progress from 0 to 1. */
export async function run<T>(id: string, work: (part: (fraction: number) => void) => Promise<T> | T): Promise<T> {
  const index = JOBS.findIndex((j) => j.id === id)
  const job = JOBS[index]
  const base = finished()
  set({ job: job.label, progress: base / total })
  const t0 = performance.now()
  const result = await work((f) => set({ progress: (base + job.weight * Math.min(1, f)) / total }))
  timings[id] = Math.round(performance.now() - t0)
  done.add(id)
  set({ progress: finished() / total })
  for (const fn of listeners) fn(index)
  return result
}

export const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/**
 * Runs builders in small steps and hands the thread back between them,
 * so the loading core keeps turning while geometry is generated.
 */
export async function inSlices(steps: readonly (() => void)[], part: (fraction: number) => void, budget = 9) {
  let t0 = performance.now()
  for (let i = 0; i < steps.length; i++) {
    steps[i]()
    if (performance.now() - t0 > budget) {
      part((i + 1) / steps.length)
      await frame()
      t0 = performance.now()
    }
  }
  part(1)
}
