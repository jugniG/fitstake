import { angleAt, isTracked } from '../geometry'
import type { FrameEval, Landmark } from '../types'

// Hip(23/24) -> knee(25/26) -> ankle(27/28), with the same-side shoulder(11/12).
const SIDES = [
  { shoulder: 11, hip: 23, knee: 25, ankle: 27 },
  { shoulder: 12, hip: 24, knee: 26, ankle: 28 },
] as const

const SQUAT_MAX_KNEE_DEG = 110
const STANDING_MIN_KNEE_DEG = 150

/**
 * Squat position. Rejects false positives from leaning forward or reaching for a desk:
 * 1. Deep knee flexion (<= 110°).
 * 2. Real hip descent (hips drop toward the knees relative to the shins).
 * 3. A torso-only bend (acute hip angle with straight knees) is not a squat.
 */
export function evaluateSquat(lm: Landmark[] | null): FrameEval {
  if (!lm) return { phase: null, confidence: 0, visible: false }

  // Hips and knees must really be in frame; guessed off-screen points never count.
  let side: (typeof SIDES)[number] | null = null
  let sideConfidence = 0
  for (const candidate of SIDES) {
    const hip = lm[candidate.hip]
    const knee = lm[candidate.knee]
    if (!isTracked(hip) || !isTracked(knee)) continue
    const confidence = Math.min(hip.visibility ?? 0, knee.visibility ?? 0)
    if (confidence > sideConfidence) {
      side = candidate
      sideConfidence = confidence
    }
  }
  if (!side) return { phase: null, confidence: 0, visible: false }

  const hipLm = lm[side.hip]
  const kneeLm = lm[side.knee]
  let ankleLm = lm[side.ankle]
  let confidence = Math.min(sideConfidence, ankleLm.visibility ?? 0)

  // Close range: at 3-4 ft from a laptop the feet can slip below the frame. Then anchor the
  // ankle straight below the knee so squats still register, at reduced confidence.
  if (!isTracked(ankleLm) || ankleLm.y >= 0.95) {
    ankleLm = { x: kneeLm.x, y: Math.max(0.98, kneeLm.y + 0.25), z: kneeLm.z, visibility: 0.7 }
    confidence = sideConfidence * 0.85
  }

  const kneeAngle = angleAt(hipLm, kneeLm, ankleLm)

  // Standing: the hip is well above the knee. Squatting: the thigh's vertical height shrinks.
  const thighHeight = kneeLm.y - hipLm.y
  const shinHeight = Math.max(0.05, ankleLm.y - kneeLm.y)
  const thighToShinRatio = thighHeight / shinHeight

  const shoulderLm = lm[side.shoulder]
  const isForwardBendOnly =
    isTracked(shoulderLm) && angleAt(shoulderLm, hipLm, kneeLm) < 90 && kneeAngle > 115

  const isSquatting =
    kneeAngle <= SQUAT_MAX_KNEE_DEG && thighToShinRatio < 0.65 && !isForwardBendOnly
  const phase = isSquatting ? 'b' : kneeAngle >= STANDING_MIN_KNEE_DEG ? 'a' : null
  return { phase, confidence, visible: true }
}
