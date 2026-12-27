import { set } from './store'

/**
 * Loading is twelve real jobs, one for each wheel of the loading core.
 * Progress is finished work divided by total work. Weights are measured costs in milliseconds
 * (tools/probe.mjs prints them), so the drums move at a fairly even pace. Nothing here waits on a clock.
 */
export interface Job {
  id: string
  /** What the visitor reads while it runs. */
  label: string
  weight: number
}

/** In clock order. The first makes the loading core itself possible. Several of the others run at the same time. */
export const JOBS = [
  { id: 'letters', label: 'Cutting small letters', weight: 50 },
  { id: 'grime', label: 'Ageing the brass', weight: 120 },
  { id: 'rock', label: 'Breaking rock and ice', weight: 100 },
  { id: 'titles', label: 'Cutting the titles', weight: 180 },
  { id: 'drawings', label: 'Unrolling the drawings', weight: 80 },
  { id: 'frame', label: 'Raising the frame', weight: 100 },
  { id: 'wheels', label: 'Cutting the great wheels', weight: 400 },
  { id: 'worlds', label: 'Turning the planets', weight: 120 },
  { id: 'heart', label: 'Hanging the balance', weight: 100 },
  { id: 'assembly', label: 'Fitting the parts', weight: 80 },
  { id: 'shaders', label: 'Polishing', weight: 500 },
  { id: 'light', label: 'Trimming the lamp', weight: 300 },
] as const satisfies readonly Job[]

export type JobId = (typeof JOBS)[number]['id']

const total = JOBS.reduce((a, j) => a + j.weight, 0)
/** Finished share of each job, 0 to 1. */
const share = JOBS.map(() => 0)
const done = new Set<number>()
const listeners = new Set<(index: number) => void>()

/** Milliseconds each job really took, for tuning the weights. */
export const timings: Partial<Record<JobId, number>> = {}

export const isDone = (index: number) => done.has(index)

export function onJobDone(fn: (index: number) => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

const publish = () => set({ progress: done.size === JOBS.length ? 1 : JOBS.reduce((a, j, i) => a + share[i] * j.weight, 0) / total })

/** Runs one job. `part` reports real partial progress from 0 to 1. Jobs may overlap. */
export async function run<T>(id: JobId, work: (part: (fraction: number) => void) => Promise<T> | T): Promise<T> {
  const index = JOBS.findIndex((j) => j.id === id)
  set({ job: JOBS[index].label })
  const t0 = performance.now()
  const result = await work((f) => {
    share[index] = Math.max(share[index], Math.min(1, f))
    publish()
  })
  timings[id] = Math.round(performance.now() - t0)
  share[index] = 1
  done.add(index)
  publish()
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
