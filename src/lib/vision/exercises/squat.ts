import { angleAt2D, isHeadTracked, isTorsoUpright, isTracked } from '../geometry'
import type { FrameEval, Landmark } from '../types'

// Hip(23/24) -> knee(25/26) -> ankle(27/28), with the same-side shoulder(11/12).
const SIDES = [
  { shoulder: 11, hip: 23, knee: 25, ankle: 27 },
  { shoulder: 12, hip: 24, knee: 26, ankle: 28 },
] as const

const SQUAT_MAX_KNEE_DEG = 110
const STANDING_MIN_KNEE_DEG = 150

const NOT_VISIBLE: FrameEval = { phase: null, confidence: 0, visible: false }

type Leg = { kneeAngle: number; squatting: boolean; confidence: number }

/**
 * Squat position. Rejects false positives from leaning forward or reaching for a desk:
 * 1. Deep knee flexion (<= 110°).
 * 2. Real hip descent (hips drop toward the knees relative to the shins).
 * 3. A torso-only bend (acute hip angle with straight knees) is not a squat.
 * Every visible leg must agree, the head must be in frame and the torso upright, so a skeleton
 * MediaPipe fits onto part of the body (or a user lying down) can't count.
 */
export function evaluateSquat(lm: Landmark[] | null): FrameEval {
  if (!lm) return NOT_VISIBLE
  if (!isHeadTracked(lm) || !isTorsoUpright(lm)) return NOT_VISIBLE

  const legs: Leg[] = []
  for (const side of SIDES) {
    const hip = lm[side.hip]
    const knee = lm[side.knee]
    if (!isTracked(hip) || !isTracked(knee)) continue
    const hipKneeConfidence = Math.min(hip.visibility ?? 0, knee.visibility ?? 0)

    // Close range: at 3-4 ft from a laptop the feet can slip below the frame. Then anchor the
    // ankle straight below the knee so squats still register, at reduced confidence.
    let ankle = lm[side.ankle]
    let confidence = Math.min(hipKneeConfidence, ankle.visibility ?? 0)
    if (!isTracked(ankle) || ankle.y >= 0.95) {
      ankle = { x: knee.x, y: Math.max(0.98, knee.y + 0.25), z: knee.z, visibility: 0.7 }
      confidence = hipKneeConfidence * 0.85
    }

    const kneeAngle = angleAt2D(hip, knee, ankle)
    // Standing: the hip is well above the knee. Squatting: the thigh's vertical height shrinks.
    const thighHeight = knee.y - hip.y
    const shinHeight = Math.max(0.05, ankle.y - knee.y)
    const shoulder = lm[side.shoulder]
    const isForwardBendOnly =
      isTracked(shoulder) && angleAt2D(shoulder, hip, knee) < 90 && kneeAngle > 115

    legs.push({
      kneeAngle,
      squatting:
        kneeAngle <= SQUAT_MAX_KNEE_DEG && thighHeight / shinHeight < 0.65 && !isForwardBendOnly,
      confidence,
    })
  }
  if (legs.length === 0) return NOT_VISIBLE

  const phase = legs.every((leg) => leg.squatting)
    ? 'b'
    : legs.every((leg) => leg.kneeAngle >= STANDING_MIN_KNEE_DEG)
      ? 'a'
      : null
  return { phase, confidence: Math.min(...legs.map((leg) => leg.confidence)), visible: true }
}
