import type { Landmark } from './types'

export function distance(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

// Angle in degrees at point b, between rays b->a and b->c.
export function angleAt(a: Landmark, b: Landmark, c: Landmark): number {
  const ba = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
  const bc = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z }
  const dot = ba.x * bc.x + ba.y * bc.y + ba.z * bc.z
  const magBa = Math.hypot(ba.x, ba.y, ba.z)
  const magBc = Math.hypot(bc.x, bc.y, bc.z)
  if (magBa === 0 || magBc === 0) return 0
  const cos = Math.max(-1, Math.min(1, dot / (magBa * magBc)))
  return (Math.acos(cos) * 180) / Math.PI
}

// Angle at b in the image plane only. MediaPipe's z (depth) is a rough estimate and swings
// from frame to frame; for a side-on camera the x/y angle is the real joint angle.
export function angleAt2D(a: Landmark, b: Landmark, c: Landmark): number {
  return angleAt({ ...a, z: 0 }, { ...b, z: 0 }, { ...c, z: 0 })
}

export function visibilityOf(lm: Landmark | undefined): number {
  return lm?.visibility ?? 1
}

export const MIN_TRACKED_VISIBILITY = 0.6

// MediaPipe Pose returns all 33 landmarks even when most of the body is out of frame, guessing
// the missing points (often off-screen). A guess must never count, so a point is tracked only
// when it is inside the image and reports enough visibility; a missing score counts as unseen.
export function isTracked(
  point: Landmark | undefined,
  minVisibility = MIN_TRACKED_VISIBILITY,
): point is Landmark {
  if (!point) return false
  const inFrame = point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1
  return inFrame && (point.visibility ?? 0) >= minVisibility
}

// The body side whose three points are all tracked, preferring the most visible one.
export function bestTrackedSide(
  lm: Landmark[],
  sides: ReadonlyArray<readonly [number, number, number]>,
): { points: [Landmark, Landmark, Landmark]; confidence: number } | null {
  let best: { points: [Landmark, Landmark, Landmark]; confidence: number } | null = null
  for (const [i, j, k] of sides) {
    const a = lm[i]
    const b = lm[j]
    const c = lm[k]
    if (!isTracked(a) || !isTracked(b) || !isTracked(c)) continue
    const confidence = Math.min(a.visibility ?? 0, b.visibility ?? 0, c.visibility ?? 0)
    if (!best || confidence > best.confidence) best = { points: [a, b, c], confidence }
  }
  return best
}

// Pick the body side (left/right triplets) with the best landmark visibility.
export function bestSide(
  lm: Landmark[],
  sides: ReadonlyArray<readonly [number, number, number]>,
): readonly [number, number, number] | null {
  let best: readonly [number, number, number] | null = null
  let bestConf = 0
  for (const s of sides) {
    if (!lm[s[0]] || !lm[s[1]] || !lm[s[2]]) continue
    const conf = Math.min(visibilityOf(lm[s[0]]), visibilityOf(lm[s[1]]), visibilityOf(lm[s[2]]))
    if (conf > bestConf) {
      bestConf = conf
      best = s
    }
  }
  return best
}
