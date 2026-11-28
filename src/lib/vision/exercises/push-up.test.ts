import { describe, expect, it } from 'vitest'
import { evaluatePushUp } from './push-up'
import { createRepCounter } from '../rep-counter'
import type { Landmark } from '../types'

function point(x: number, y: number, visibility = 0.9): Landmark {
  return { x, y, z: 0, visibility }
}

// Left arm only; every other landmark is untracked.
function arm(shoulder: Landmark, elbow: Landmark, wrist: Landmark): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 33 }, () => point(0.5, 0.5, 0))
  lm[11] = shoulder
  lm[13] = elbow
  lm[15] = wrist
  return lm
}

const UP = arm(point(0.3, 0.4), point(0.3, 0.6), point(0.3, 0.8)) // 180°
const DOWN = arm(point(0.3, 0.6), point(0.45, 0.6), point(0.45, 0.8)) // 90°
const HALF = arm(point(0.3, 0.5), point(0.4, 0.6), point(0.4, 0.8)) // ~135°, between thresholds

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

  it('ignores arms guessed outside the frame (only the head visible)', () => {
    const offscreenUp = arm(point(0.3, 1.2), point(0.3, 1.5), point(0.3, 1.8))
    const offscreenDown = arm(point(0.3, 1.3), point(0.45, 1.3), point(0.45, 1.5))
    expect(evaluatePushUp(offscreenDown).visible).toBe(false)
    expect(runFrames([offscreenUp, offscreenDown, offscreenDown, offscreenDown, offscreenUp])).toBe(
      0,
    )
  })

  it('ignores arm points without a visibility score', () => {
    const noVisibility = (lm: Landmark[]) => lm.map((p) => ({ x: p.x, y: p.y, z: p.z }))
    expect(runFrames([UP, DOWN, DOWN, DOWN, UP].map(noVisibility))).toBe(0)
  })

  it('returns invisible with 0 confidence when landmarks are null', () => {
    expect(evaluatePushUp(null)).toMatchObject({ visible: false, confidence: 0 })
  })
})
