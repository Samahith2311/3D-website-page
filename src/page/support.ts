/** Checks for WebGL 2 before anything heavy is loaded. */
export function canDraw(): boolean {
  if (new URLSearchParams(location.search).has('nowebgl')) return false
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: false })
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}
