import { isHeadTracked, isTorsoHorizontal, trackedAngles } from '../geometry'
import type { FrameEval, Landmark } from '../types'

// Shoulder(11/12) -> Hip(23/24) -> Ankle(27/28)
const SIDES = [
  [11, 23, 27],
  [12, 24, 28],
] as const

const UP_MAX_DEG = 115
const DOWN_MIN_DEG = 145
// In normalized coords smaller y is higher; ankles this far above the hips count as raised.
const ELEVATED_BY = 0.15

const NOT_VISIBLE: FrameEval = { phase: null, confidence: 0, visible: false }

/**
 * Lying leg raises, user supine on a mat.
 * - 'a' (down): legs extended near the floor.
 * - 'b' (up): legs raised towards vertical.
 * The user must be lying down (torso horizontal) with the head in frame, and every visible
 * leg must agree. Standing and lifting a knee, or a skeleton fitted onto the legs, can't count.
 */
export function evaluateLegRaise(lm: Landmark[] | null): FrameEval {
  if (!lm) return NOT_VISIBLE
  if (!isHeadTracked(lm) || !isTorsoHorizontal(lm)) return NOT_VISIBLE
  const legs = trackedAngles(lm, SIDES)
  if (legs.length === 0) return NOT_VISIBLE

  const isUp = (leg: (typeof legs)[number]) => {
    const [, hip, ankle] = leg.points
    return leg.angle <= UP_MAX_DEG || ankle.y < hip.y - ELEVATED_BY
  }
  const isDown = (leg: (typeof legs)[number]) => !isUp(leg) && leg.angle >= DOWN_MIN_DEG

  const phase = legs.every(isUp) ? 'b' : legs.every(isDown) ? 'a' : null
  return { phase, confidence: Math.min(...legs.map((leg) => leg.confidence)), visible: true }
}
