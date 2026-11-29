import { angleAt2D, isTracked } from '../geometry'
import type { FrameEval, Landmark } from '../types'

// Shoulder(11/12) -> elbow(13/14) -> wrist(15/16).
const ARMS = [
  [11, 13, 15],
  [12, 14, 16],
] as const
// Shoulder -> hip(23/24) -> ankle(27/28), or knee(25/26) when the feet are out of frame.
const BODIES = [
  [11, 23, 27],
  [12, 24, 28],
  [11, 23, 25],
  [12, 24, 26],
] as const

// Down is looser than a strict 90° because a desk or floor webcam foreshortens the arm.
const DOWN_MAX_DEG = 110
const UP_MIN_DEG = 145
// A plank keeps shoulder, hip and ankle in a line. Downward dog or piking (~60-100°) isn't a
// push-up.
const STRAIGHT_BODY_MIN_DEG = 140

const NOT_VISIBLE: FrameEval = { phase: null, confidence: 0, visible: false }

type Joint = { angle: number; confidence: number }

function trackedJoints(lm: Landmark[], triplets: ReadonlyArray<readonly [number, number, number]>) {
  const joints: Joint[] = []
  for (const [i, j, k] of triplets) {
    const a = lm[i]
    const b = lm[j]
    const c = lm[k]
    if (!isTracked(a) || !isTracked(b) || !isTracked(c)) continue
    joints.push({
      angle: angleAt2D(a, b, c),
      confidence: Math.min(a.visibility ?? 0, b.visibility ?? 0, c.visibility ?? 0),
    })
  }
  return joints
}

export function evaluatePushUp(lm: Landmark[] | null): FrameEval {
  if (!lm) return NOT_VISIBLE
  const arms = trackedJoints(lm, ARMS)
  const bodies = trackedJoints(lm, BODIES)
  // Both the arms and the body line must be seen; the body check is what rejects other poses.
  if (arms.length === 0 || bodies.length === 0) return NOT_VISIBLE

  const confidence = Math.min(...arms.map((j) => j.confidence), ...bodies.map((j) => j.confidence))
  if (!bodies.every((j) => j.angle >= STRAIGHT_BODY_MIN_DEG)) {
    return { phase: null, confidence, visible: true }
  }

  // Every visible arm must agree. Picking the "best" arm per frame let the choice flip between
  // a straight and a half-hidden bent arm, which counted reps while the user held still.
  const phase = arms.every((j) => j.angle <= DOWN_MAX_DEG)
    ? 'b'
    : arms.every((j) => j.angle >= UP_MIN_DEG)
      ? 'a'
      : null
  return { phase, confidence, visible: true }
}
