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

export type TrackedAngle = {
  angle: number
  confidence: number
  points: [Landmark, Landmark, Landmark]
}

// The 2D angle at the middle point of every triplet whose three points are all tracked.
// Exercises require all of them to agree: picking the "best" side per frame let the choice
// flip between sides and count reps while the user held still.
export function trackedAngles(
  lm: Landmark[],
  triplets: ReadonlyArray<readonly [number, number, number]>,
): TrackedAngle[] {
  const angles: TrackedAngle[] = []
  for (const [i, j, k] of triplets) {
    const a = lm[i]
    const b = lm[j]
    const c = lm[k]
    if (!isTracked(a) || !isTracked(b) || !isTracked(c)) continue
    angles.push({
      angle: angleAt2D(a, b, c),
      confidence: Math.min(a.visibility ?? 0, b.visibility ?? 0, c.visibility ?? 0),
      points: [a, b, c],
    })
  }
  return angles
}

const NOSE = 0
const TORSOS = [
  [11, 23],
  [12, 24],
] as const

// MediaPipe will fit a whole skeleton onto whatever part of a person is in view (e.g. a
// standing user's legs, with "shoulders" at the belt) and report it as visible. Requiring the
// real head in frame rules out those partial views.
export function isHeadTracked(lm: Landmark[]): boolean {
  return isTracked(lm[NOSE])
}

// The shoulder -> hip line of every side where both are tracked, as image deltas.
function torsoLines(lm: Landmark[]): Array<{ dx: number; dy: number }> {
  const lines: Array<{ dx: number; dy: number }> = []
  for (const [s, h] of TORSOS) {
    const shoulder = lm[s]
    const hip = lm[h]
    if (!isTracked(shoulder) || !isTracked(hip)) continue
    lines.push({ dx: Math.abs(hip.x - shoulder.x), dy: Math.abs(hip.y - shoulder.y) })
  }
  return lines
}

// Lying or in a plank: the torso runs more side to side than top to bottom.
export function isTorsoHorizontal(lm: Landmark[]): boolean {
  const lines = torsoLines(lm)
  return lines.length > 0 && lines.every((l) => l.dx > l.dy)
}

// Standing: the torso runs mostly top to bottom. Allows a forward lean up to ~63° from
// vertical, because a deep squat leans the chest forward.
export function isTorsoUpright(lm: Landmark[]): boolean {
  const lines = torsoLines(lm)
  return lines.length > 0 && lines.every((l) => l.dy > l.dx * 0.5)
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
