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

const NOSE = 0

// Down is looser than a strict 90° because a desk or floor webcam foreshortens the arm.
const DOWN_MAX_DEG = 110
const UP_MIN_DEG = 145
// A plank keeps shoulder, hip and ankle in a line. Downward dog or piking (~60-100°) isn't a
// push-up.
const STRAIGHT_BODY_MIN_DEG = 140

// Any frame that isn't a plank seen side-on. The rep counter treats it like an empty frame,
// so holding some other pose can't advance or keep a rep.
const NOT_VISIBLE: FrameEval = { phase: null, confidence: 0, visible: false }

// MediaPipe will fit a whole skeleton onto whatever part of a person is in view (e.g. a
// standing user's legs, with "shoulders" at the belt) and report it as visible. A standing
// body runs top to bottom; a plank runs side to side. Requiring the shoulder -> foot line to be
// more horizontal than vertical rejects both.
function isHorizontal(lm: Landmark[], shoulder: number, foot: number): boolean {
  const a = lm[shoulder]
  const b = lm[foot]
  return Math.abs(b.x - a.x) > Math.abs(b.y - a.y)
}

// from/to: the triplet's end landmarks (shoulder and wrist, or shoulder and foot).
type Joint = { angle: number; confidence: number; from: number; to: number }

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
      from: i,
      to: k,
    })
  }
  return joints
}

export function evaluatePushUp(lm: Landmark[] | null): FrameEval {
  if (!lm) return NOT_VISIBLE
  // The head must really be in frame; this rules out legs-only views.
  if (!isTracked(lm[NOSE])) return NOT_VISIBLE
  const arms = trackedJoints(lm, ARMS)
  const bodies = trackedJoints(lm, BODIES)
  // Both the arms and the body line must be seen; the body checks reject other poses.
  if (arms.length === 0 || bodies.length === 0) return NOT_VISIBLE
  if (!bodies.every((j) => j.angle >= STRAIGHT_BODY_MIN_DEG && isHorizontal(lm, j.from, j.to))) {
    return NOT_VISIBLE
  }

  const confidence = Math.min(...arms.map((j) => j.confidence), ...bodies.map((j) => j.confidence))

  // Every visible arm must agree. Picking the "best" arm per frame let the choice flip between
  // a straight and a half-hidden bent arm, which counted reps while the user held still.
  const phase = arms.every((j) => j.angle <= DOWN_MAX_DEG)
    ? 'b'
    : arms.every((j) => j.angle >= UP_MIN_DEG)
      ? 'a'
      : null
  return { phase, confidence, visible: true }
}
