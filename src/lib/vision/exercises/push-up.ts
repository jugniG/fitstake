import { angleAt, bestTrackedSide } from '../geometry'
import type { FrameEval, Landmark } from '../types'

// Shoulder(11/12) -> elbow(13/14) -> wrist(15/16).
const SIDES: ReadonlyArray<readonly [number, number, number]> = [
  [11, 13, 15],
  [12, 14, 16],
]

// Down is looser than a strict 90° because a desk or floor webcam foreshortens the arm.
const DOWN_MAX_DEG = 110
const UP_MIN_DEG = 145

export function evaluatePushUp(lm: Landmark[] | null): FrameEval {
  if (!lm) return { phase: null, confidence: 0, visible: false }
  const side = bestTrackedSide(lm, SIDES)
  if (!side) return { phase: null, confidence: 0, visible: false }
  const angle = angleAt(...side.points)
  const phase = angle <= DOWN_MAX_DEG ? 'b' : angle >= UP_MIN_DEG ? 'a' : null
  return { phase, confidence: side.confidence, visible: true }
}
