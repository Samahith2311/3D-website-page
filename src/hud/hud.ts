import { Group } from 'three'
import { director } from '../core/director'
import { END_S } from '../core/stations'
import type { Chapter, Plan } from '../world/chapter'
import { astrolabe, astrolabeSteps } from './astrolabe'
import { dock, dockSteps } from './dock'
import { horn, hornSteps } from './horn'
import { labels, labelSteps } from './labels'

/** The instruments that travel with the visitor: astrolabe, horn, and the labels of an open planet. */
function assemble(): Chapter {
  const root = new Group()
  root.matrixAutoUpdate = false
  const kit = [labels(), horn(), astrolabe(), dock()]
  for (const k of kit) root.add(k.root)
  return {
    root,
    seen: [[-1.2, END_S + 1]],
    update(dt, time) {
      root.matrix.copy(director.camera.matrixWorld)
      root.matrixWorldNeedsUpdate = true
      for (const k of kit) k.update(dt, time)
    },
  }
}

export const hud: Plan = { steps: [...astrolabeSteps, ...hornSteps, ...labelSteps, ...dockSteps], assemble }
