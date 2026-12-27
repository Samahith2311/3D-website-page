import { gsap } from 'gsap'
import { controls } from './controls'
import { director } from './director'
import { timings } from './jobs'
import { lights } from '../world/lights'
import { mood } from './moods'
import { anchors } from '../world/planet'
import { sound } from '../sound/engine'
import { get, set } from './store'

/** Hooks for the tools in the tools folder. Loaded only with ?probe in the address. */
declare global {
  interface Window {
    __orrery?: object
  }
}

window.__orrery = { director, controls, get, set, gsap, timings, lights, mood, anchors, sound }
