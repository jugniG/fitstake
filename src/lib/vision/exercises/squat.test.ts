import { describe, expect, it } from 'vitest'
import type { Landmark } from '../types'
import { evaluateSquat } from './squat'

function buildLandmarks(overrides: Partial<Record<number, Partial<Landmark>>> = {}): Landmark[] {
  // Unset landmarks are untracked, so only the left side counts unless a test adds the right.
  const landmarks: Landmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0,
  }))

  // Default: standing upright, head in frame
  landmarks[0] = { x: 0.5, y: 0.1, z: 0, visibility: 0.95 }
  // Shoulder (left: 11)
  landmarks[11] = { x: 0.5, y: 0.2, z: 0, visibility: 0.95 }
  // Hip (left: 23)
  landmarks[23] = { x: 0.5, y: 0.5, z: 0, visibility: 0.95 }
  // Knee (left: 25)
  landmarks[25] = { x: 0.5, y: 0.72, z: 0, visibility: 0.95 }
  // Ankle (left: 27)
  landmarks[27] = { x: 0.5, y: 0.92, z: 0, visibility: 0.95 }

  for (const [idxStr, point] of Object.entries(overrides)) {
    const idx = Number(idxStr)
    landmarks[idx] = { ...landmarks[idx], ...point }
  }

  return landmarks
}

describe('evaluateSquat', () => {
  it('identifies standing position as baseline (phase a)', () => {
    const standing = buildLandmarks()
    const result = evaluateSquat(standing)
    expect(result.phase).toBe('a')
    expect(result.visible).toBe(true)
  })

  it('rejects bending forward at the waist (e.g. typing or reaching for laptop)', () => {
    // User bends torso forward towards laptop desk:
    // Shoulder moves forward and lower
    // Hips push back slightly but DO NOT drop toward knees
    // Knees soften slightly (e.g. angle ~140°)
    const laptopBend = buildLandmarks({
      11: { x: 0.5, y: 0.42, z: -0.25, visibility: 0.95 }, // shoulder dropped forward
      23: { x: 0.5, y: 0.5, z: 0.15, visibility: 0.95 }, // hip still at y=0.5
      25: { x: 0.5, y: 0.72, z: 0.05, visibility: 0.95 }, // knee
      27: { x: 0.5, y: 0.92, z: 0, visibility: 0.95 }, // ankle
    })

    const result = evaluateSquat(laptopBend)
    // Must remain phase 'a' - must NOT count as a squat!
    expect(result.phase).toBe('a')
  })

  it('identifies a genuine deep squat with knee flexion and hip descent as phase b', () => {
    // In a squat, hips drop down close to knee level (y=0.69 vs knee y=0.72)
    // and knee angle closes to ~90°-105°
    const deepSquat = buildLandmarks({
      11: { x: 0.5, y: 0.42, z: 0, visibility: 0.95 },
      23: { x: 0.4, y: 0.69, z: -0.1, visibility: 0.95 }, // hip descended
      25: { x: 0.6, y: 0.72, z: 0.1, visibility: 0.95 }, // knee pushed forward
      27: { x: 0.45, y: 0.92, z: 0, visibility: 0.95 }, // ankle
    })

    const result = evaluateSquat(deepSquat)
    expect(result.phase).toBe('b')
  })

  it('tolerates close-range positioning where ankles are below the camera frame', () => {
    // User is standing close (~3 ft away): hips and knees are visible, but ankles are off-screen (visibility 0.1)
    const closeDeepSquat = buildLandmarks({
      11: { x: 0.5, y: 0.35, z: 0, visibility: 0.95 },
      23: { x: 0.4, y: 0.69, z: -0.1, visibility: 0.95 }, // hip descended
      25: { x: 0.6, y: 0.72, z: 0.1, visibility: 0.95 }, // knee pushed forward
      27: { x: 0.45, y: 0.98, z: 0, visibility: 0.1 }, // ankle cut off at bottom
    })

    const result = evaluateSquat(closeDeepSquat)
    expect(result.phase).toBe('b')
    expect(result.visible).toBe(true)
  })

  it('does not count a squat-like leg bend while lying down', () => {
    // Torso horizontal: shoulder and hip at the same height.
    const lying = buildLandmarks({
      11: { x: 0.2, y: 0.7 },
      23: { x: 0.5, y: 0.7 },
      25: { x: 0.6, y: 0.5 },
      27: { x: 0.75, y: 0.7 },
    })
    expect(evaluateSquat(lying).visible).toBe(false)
  })

  it('needs the head in frame (e.g. a skeleton fitted onto the legs)', () => {
    const noHead = buildLandmarks({ 0: { y: 1.3 } })
    expect(evaluateSquat(noHead).visible).toBe(false)
  })

  it('does not go down when only one of two visible legs is bent', () => {
    const oneLegBent = buildLandmarks({
      11: { x: 0.5, y: 0.42 },
      23: { x: 0.4, y: 0.69 },
      25: { x: 0.6, y: 0.72 },
      27: { x: 0.45, y: 0.92 },
      // Right leg straight.
      12: { x: 0.55, y: 0.2, visibility: 0.95 },
      24: { x: 0.55, y: 0.5, visibility: 0.95 },
      26: { x: 0.55, y: 0.72, visibility: 0.95 },
      28: { x: 0.55, y: 0.92, visibility: 0.95 },
    })
    expect(evaluateSquat(oneLegBent).phase).not.toBe('b')
  })

  it('handles missing or low-visibility landmarks safely', () => {
    expect(evaluateSquat(null)).toEqual({ phase: null, confidence: 0, visible: false })

    const occluded = buildLandmarks({
      25: { visibility: 0.1 },
      26: { visibility: 0.1 },
    })
    const result = evaluateSquat(occluded)
    expect(result.visible).toBe(false)
  })
})
