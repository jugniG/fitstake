import { describe, expect, it } from 'vitest'
import { evaluatePushUp } from './push-up'
import { createRepCounter } from '../rep-counter'
import type { Landmark } from '../types'

function point(x: number, y: number, visibility = 0.9): Landmark {
  return { x, y, z: 0, visibility }
}

type Pose = {
  shoulder: Landmark
  elbow: Landmark
  wrist: Landmark
  hip: Landmark
  ankle: Landmark
  // The right arm, when a test needs both arms visible.
  right?: { elbow: Landmark; wrist: Landmark }
}

// Left side of the body only, unless `right` is given; every other landmark is untracked.
function pose(p: Pose): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 33 }, () => point(0.5, 0.5, 0))
  // Head just beyond the shoulder, as seen side-on.
  lm[0] = point(Math.max(0, p.shoulder.x - 0.1), p.shoulder.y)
  lm[11] = p.shoulder
  lm[13] = p.elbow
  lm[15] = p.wrist
  lm[23] = p.hip
  lm[27] = p.ankle
  if (p.right) {
    lm[12] = p.shoulder
    lm[14] = p.right.elbow
    lm[16] = p.right.wrist
    lm[24] = p.hip
    lm[28] = p.ankle
  }
  return lm
}

// Side view, body horizontal: shoulder -> hip -> ankle in a straight line.
const straightArm = { elbow: point(0.3, 0.6), wrist: point(0.3, 0.8) } // 180° at the elbow
const bentArm = { elbow: point(0.2, 0.6), wrist: point(0.2, 0.8) } // shoulder at (0.2,0.6) -> 90°
const UP = pose({
  shoulder: point(0.3, 0.4),
  ...straightArm,
  hip: point(0.6, 0.4),
  ankle: point(0.9, 0.4),
})
const DOWN = pose({
  shoulder: point(0.3, 0.6),
  elbow: point(0.45, 0.6),
  wrist: point(0.45, 0.8),
  hip: point(0.6, 0.6),
  ankle: point(0.9, 0.6),
})
const HALF = pose({
  shoulder: point(0.3, 0.5),
  elbow: point(0.4, 0.6),
  wrist: point(0.4, 0.8),
  hip: point(0.6, 0.5),
  ankle: point(0.9, 0.5),
}) // ~135° elbow, between the thresholds

function runFrames(frames: Landmark[][], stepMs = 100): number {
  const counter = createRepCounter({ evaluate: evaluatePushUp })
  frames.forEach((frame, i) => counter.onFrame(frame, i * stepMs))
  return counter.reps
}

describe('push-up evaluator', () => {
  it('reads extended arms as up and a 90° bend as down', () => {
    expect(evaluatePushUp(UP)).toMatchObject({ phase: 'a', visible: true })
    expect(evaluatePushUp(DOWN)).toMatchObject({ phase: 'b', visible: true })
    expect(evaluatePushUp(HALF)).toMatchObject({ phase: null, visible: true })
  })

  it('counts a full up -> down -> up rep', () => {
    expect(runFrames([UP, DOWN, DOWN, DOWN, DOWN, UP])).toBe(1)
  })

  it('does not count a shallow dip that never reaches the down threshold', () => {
    expect(runFrames([UP, HALF, HALF, HALF, HALF, UP])).toBe(0)
  })

  it('does not end a rep on jitter between the thresholds', () => {
    expect(runFrames([UP, DOWN, HALF, DOWN, HALF, DOWN, UP])).toBe(1)
  })

  it('does not count while holding downward dog, even if the arm angle jumps', () => {
    // Hips high: shoulder -> hip -> ankle is a sharp angle, not a plank.
    const dog = (arm: typeof straightArm, shoulder = point(0.3, 0.4)) =>
      pose({ shoulder, ...arm, hip: point(0.5, 0.1), ankle: point(0.7, 0.4) })
    const frames = [
      dog(straightArm),
      dog(bentArm, point(0.2, 0.6)),
      dog(bentArm, point(0.2, 0.6)),
      dog(bentArm, point(0.2, 0.6)),
      dog(straightArm),
      dog(bentArm, point(0.2, 0.6)),
      dog(bentArm, point(0.2, 0.6)),
      dog(bentArm, point(0.2, 0.6)),
      dog(straightArm),
    ]
    expect(evaluatePushUp(frames[0]).visible).toBe(false)
    expect(runFrames(frames)).toBe(0)
  })

  it('does not count a standing body, e.g. a skeleton fitted onto legs', () => {
    // Shoulder above hip above ankle: a vertical, straight line.
    const standing = (arm: typeof straightArm) =>
      pose({ shoulder: point(0.5, 0.2), ...arm, hip: point(0.5, 0.5), ankle: point(0.5, 0.9) })
    const curl = { elbow: point(0.5, 0.4), wrist: point(0.7, 0.4) } // 90° at the elbow
    expect(evaluatePushUp(standing(straightArm)).visible).toBe(false)
    expect(runFrames([UP, standing(curl), standing(curl), standing(curl), UP])).toBe(0)
  })

  it('needs the head in frame', () => {
    const noHead = DOWN.map((p, i) => (i === 0 ? point(p.x, 1.3) : p))
    expect(evaluatePushUp(noHead).visible).toBe(false)
  })

  it('does not count when one arm reads straight and the other bent', () => {
    const mixed = pose({
      shoulder: point(0.3, 0.4),
      ...straightArm,
      hip: point(0.6, 0.4),
      ankle: point(0.9, 0.4),
      right: { elbow: point(0.45, 0.4), wrist: point(0.45, 0.6) }, // 90°
    })
    expect(evaluatePushUp(mixed).phase).toBe(null)
    expect(runFrames([UP, mixed, mixed, mixed, mixed, UP])).toBe(0)
  })

  it('ignores a body whose hips and feet are out of frame (only the upper body visible)', () => {
    const noBody = DOWN.map((p, i) => (i === 23 || i === 27 ? point(p.x, 1.4) : p))
    expect(evaluatePushUp(noBody).visible).toBe(false)
  })

  it('ignores arms guessed outside the frame (only the head visible)', () => {
    const offscreen = (lm: Landmark[]) => lm.map((p) => point(p.x, p.y + 1, p.visibility))
    expect(evaluatePushUp(offscreen(DOWN)).visible).toBe(false)
    expect(runFrames([UP, DOWN, DOWN, DOWN, UP].map(offscreen))).toBe(0)
  })

  it('ignores points without a visibility score', () => {
    const noVisibility = (lm: Landmark[]) => lm.map((p) => ({ x: p.x, y: p.y, z: p.z }))
    expect(runFrames([UP, DOWN, DOWN, DOWN, UP].map(noVisibility))).toBe(0)
  })

  it('returns invisible with 0 confidence when landmarks are null', () => {
    expect(evaluatePushUp(null)).toMatchObject({ visible: false, confidence: 0 })
  })
})
