import { distance, isHeadTracked, isTorsoUpright, isTracked } from '../geometry'
import type { FrameEval, Landmark } from '../types'

// Shoulders, wrists, ankles (left/right).
const POINTS = [11, 12, 15, 16, 27, 28] as const

// Open = wrists above shoulders (smaller y is higher) AND ankles spread wider than shoulders.
// Closed = wrists below shoulders AND ankles roughly together. Anything else is in between.
export function evaluateJumpingJack(lm: Landmark[] | null): FrameEval {
  if (!lm) return { phase: null, confidence: 0, visible: false }
  // Standing with the head in frame, so a skeleton fitted onto part of the body can't count.
  if (!isHeadTracked(lm) || !isTorsoUpright(lm)) {
    return { phase: null, confidence: 0, visible: false }
  }
  const points = POINTS.map((i) => lm.at(i))
  if (!points.every((p): p is Landmark => isTracked(p))) {
    return { phase: null, confidence: 0, visible: false }
  }
  const [leftShoulder, rightShoulder, leftWrist, rightWrist, leftAnkle, rightAnkle] = points

  const confidence = Math.min(...points.map((p) => p.visibility ?? 0))
  const shoulderWidth = distance(leftShoulder, rightShoulder) || 0.0001
  const ankleGap = distance(leftAnkle, rightAnkle)

  const armsUp = leftWrist.y < leftShoulder.y - 0.1 && rightWrist.y < rightShoulder.y - 0.1
  const armsDown = leftWrist.y > leftShoulder.y && rightWrist.y > rightShoulder.y
  const legsSpread = ankleGap > shoulderWidth * 1.3
  const legsTogether = ankleGap < shoulderWidth * 1.1

  const phase = armsUp && legsSpread ? 'b' : armsDown && legsTogether ? 'a' : null
  return { phase, confidence, visible: true }
}
