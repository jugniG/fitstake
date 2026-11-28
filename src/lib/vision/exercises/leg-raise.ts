import { angleAt, bestTrackedSide } from '../geometry'
import type { FrameEval, Landmark } from '../types'

// Shoulder(11/12) -> Hip(23/24) -> Ankle(27/28)
const SIDES: ReadonlyArray<readonly [number, number, number]> = [
  [11, 23, 27],
  [12, 24, 28],
]

const UP_MAX_DEG = 115
const DOWN_MIN_DEG = 145
// In normalized coords smaller y is higher; ankles this far above the hips count as raised.
const ELEVATED_BY = 0.15

/**
 * Lying leg raises, user supine on a mat.
 * - 'a' (down): legs extended near the floor.
 * - 'b' (up): legs raised towards vertical.
 */
export function evaluateLegRaise(lm: Landmark[] | null): FrameEval {
  if (!lm) return { phase: null, confidence: 0, visible: false }
  const side = bestTrackedSide(lm, SIDES)
  if (!side) return { phase: null, confidence: 0, visible: false }

  const [shoulder, hip, ankle] = side.points
  const angle = angleAt(shoulder, hip, ankle)
  const anklesElevated = ankle.y < hip.y - ELEVATED_BY
  const phase = angle <= UP_MAX_DEG || anklesElevated ? 'b' : angle >= DOWN_MIN_DEG ? 'a' : null
  return { phase, confidence: side.confidence, visible: true }
}
