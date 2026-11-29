import { describe, expect, it } from 'vitest'
import { createRepCounter } from './rep-counter'
import type { FrameEval, Landmark } from './types'

function queuedEval(queue: FrameEval[]) {
  let i = 0
  return () => queue[i++]
}

const DUMMY: Landmark[] = []

describe('rep counter state machine', () => {
  it('counts one rep on a baseline -> flexed -> baseline cycle held long enough', () => {
    const queue: FrameEval[] = [
      { phase: 'a', confidence: 1, visible: true },
      { phase: 'a', confidence: 1, visible: true },
      { phase: 'b', confidence: 1, visible: true },
      { phase: 'b', confidence: 1, visible: true },
      { phase: 'b', confidence: 1, visible: true },
      { phase: 'a', confidence: 1, visible: true },
    ]
    const nows = [0, 100, 200, 300, 500, 700]
    const rc = createRepCounter({ evaluate: queuedEval(queue), minPhaseMs: 200 })
    for (let i = 0; i < queue.length; i += 1) rc.onFrame(DUMMY, nows[i])
    expect(rc.reps).toBe(1)
  })

  it('rejects a rep when the flexed phase was too short (rep-too-fast)', () => {
    const queue: FrameEval[] = [
      { phase: 'a', confidence: 1, visible: true },
      { phase: 'b', confidence: 1, visible: true },
      { phase: 'a', confidence: 1, visible: true },
    ]
    const nows = [0, 100, 200]
    const rc = createRepCounter({ evaluate: queuedEval(queue), minPhaseMs: 200 })
    for (let i = 0; i < queue.length; i += 1) rc.onFrame(DUMMY, nows[i])
    expect(rc.reps).toBe(0)
  })

  it('ignores low-confidence frames and does not advance state', () => {
    const queue: FrameEval[] = [
      { phase: 'a', confidence: 1, visible: true },
      { phase: 'b', confidence: 0.2, visible: true },
      { phase: 'a', confidence: 1, visible: true },
    ]
    const nows = [0, 100, 1000]
    const rc = createRepCounter({
      evaluate: queuedEval(queue),
      minPhaseMs: 200,
      minConfidence: 0.5,
    })
    for (let i = 0; i < queue.length; i += 1) rc.onFrame(DUMMY, nows[i])
    expect(rc.reps).toBe(0)
  })

  it('does not count until it has seen the start position', () => {
    const queue: FrameEval[] = ['b', 'b', 'b', 'a'].map((phase) => ({
      phase: phase as 'a' | 'b',
      confidence: 1,
      visible: true,
    }))
    const nows = [0, 300, 600, 900]
    const rc = createRepCounter({ evaluate: queuedEval(queue), minPhaseMs: 200 })
    const results = queue.map((_, i) => rc.onFrame(DUMMY, nows[i]))
    expect(results[0].warning).toBe('not-ready')
    expect(rc.reps).toBe(0)
  })

  it('drops a rep in progress when the body is unseen for over a second', () => {
    const seen = (phase: 'a' | 'b'): FrameEval => ({ phase, confidence: 1, visible: true })
    const unseen: FrameEval = { phase: null, confidence: 0, visible: false }
    // Up, down, leave the frame for 1.5 s, come back up: not a rep.
    const queue = [seen('a'), seen('b'), seen('b'), unseen, unseen, seen('a')]
    const nows = [0, 200, 500, 1000, 2000, 2100]
    const rc = createRepCounter({ evaluate: queuedEval(queue), minPhaseMs: 200 })
    for (let i = 0; i < queue.length; i += 1) rc.onFrame(DUMMY, nows[i])
    expect(rc.reps).toBe(0)
  })

  it('keeps a rep in progress across a short tracking blip', () => {
    const seen = (phase: 'a' | 'b'): FrameEval => ({ phase, confidence: 1, visible: true })
    const unseen: FrameEval = { phase: null, confidence: 0, visible: false }
    const queue = [seen('a'), seen('b'), seen('b'), unseen, seen('b'), seen('a')]
    const nows = [0, 200, 500, 700, 900, 1100]
    const rc = createRepCounter({ evaluate: queuedEval(queue), minPhaseMs: 200 })
    for (let i = 0; i < queue.length; i += 1) rc.onFrame(DUMMY, nows[i])
    expect(rc.reps).toBe(1)
  })

  it('counts multiple reps across separate cycles', () => {
    const queue: FrameEval[] = [
      'a',
      'b',
      'b',
      'a', // rep 1
      'b',
      'b',
      'a', // rep 2
    ].map((phase) => ({ phase: phase as 'a' | 'b', confidence: 1, visible: true }))
    const nows = [0, 200, 500, 700, 900, 1200, 1400]
    const rc = createRepCounter({ evaluate: queuedEval(queue), minPhaseMs: 200 })
    for (let i = 0; i < queue.length; i += 1) rc.onFrame(DUMMY, nows[i])
    expect(rc.reps).toBe(2)
  })
})
