import { describe, expect, it } from 'vitest'
import type { Landmark } from '../types'
import { createRepCounter } from '../rep-counter'
import { evaluateLegRaise } from './leg-raise'

function makeLandmark(x: number, y: number, visibility = 0.9): Landmark {
  return { x, y, z: 0, visibility }
}

// Left side only, plus the head beside the shoulder; everything else untracked.
function body(shoulder: Landmark, hip: Landmark, ankle: Landmark, head?: Landmark): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 33 }, () => makeLandmark(0, 0, 0))
  lm[0] = head ?? makeLandmark(Math.max(0, shoulder.x - 0.1), shoulder.y)
  lm[11] = shoulder
  lm[23] = hip
  lm[27] = ankle
  return lm
}

// Lying flat, seen from the side.
const DOWN = body(makeLandmark(0.3, 0.7), makeLandmark(0.5, 0.7), makeLandmark(0.8, 0.7))
const UP = body(makeLandmark(0.3, 0.7), makeLandmark(0.5, 0.7), makeLandmark(0.5, 0.3))

function runFrames(frames: Landmark[][], stepMs = 100): number {
  const counter = createRepCounter({ evaluate: evaluateLegRaise })
  frames.forEach((frame, i) => counter.onFrame(frame, i * stepMs))
  return counter.reps
}

describe('evaluateLegRaise', () => {
  it('returns not visible when landmarks are null', () => {
    const result = evaluateLegRaise(null)
    expect(result.visible).toBe(false)
    expect(result.phase).toBe(null)
  })

  it('detects phase a when legs are horizontal near the floor', () => {
    expect(evaluateLegRaise(DOWN)).toMatchObject({ visible: true, phase: 'a' })
  })

  it('detects phase b when legs are raised vertical to 90 degrees', () => {
    expect(evaluateLegRaise(UP)).toMatchObject({ visible: true, phase: 'b' })
  })

  it('counts a down -> up -> down rep', () => {
    expect(runFrames([DOWN, UP, UP, UP, UP, DOWN])).toBe(1)
  })

  it('does not count while standing and lifting a knee', () => {
    // Torso vertical: shoulder above hip.
    const standing = body(makeLandmark(0.5, 0.2), makeLandmark(0.5, 0.5), makeLandmark(0.5, 0.9))
    const kneeUp = body(makeLandmark(0.5, 0.2), makeLandmark(0.5, 0.5), makeLandmark(0.7, 0.5))
    expect(evaluateLegRaise(kneeUp).visible).toBe(false)
    expect(runFrames([standing, kneeUp, kneeUp, kneeUp, standing])).toBe(0)
  })

  it('needs the head in frame', () => {
    const noHead = body(
      makeLandmark(0.3, 0.7),
      makeLandmark(0.5, 0.7),
      makeLandmark(0.8, 0.7),
      makeLandmark(-0.2, 0.7),
    )
    expect(evaluateLegRaise(noHead).visible).toBe(false)
  })
})
