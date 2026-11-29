import type { FrameEval, Landmark, Phase, RepCounter, RepResult } from './types'

export type RepCounterOptions = {
  evaluate: (landmarks: Landmark[] | null) => FrameEval
  minPhaseMs?: number
  minConfidence?: number
  // Longest gap without a valid frame before the counter must see the start position again.
  maxUnseenMs?: number
}

// Generic rep state machine: a rep is a baseline -> flexed -> baseline cycle.
// - The counter starts not ready and only arms on a real baseline frame, so a user who appears
//   already in the flexed position (or a skeleton guessed onto something else) can't score.
// - The flexed phase must be held for minPhaseMs before a return to baseline counts, which
//   rejects impossibly fast / bouncing reps.
// - Low-confidence or invisible frames never advance state. If no valid frame arrives for
//   maxUnseenMs, the rep in progress is dropped and the counter waits for the start position
//   again, so leaving the frame mid-rep can't complete one. Counted reps are kept.
export function createRepCounter(opts: RepCounterOptions): RepCounter {
  const minPhaseMs = opts.minPhaseMs ?? 250
  const minConfidence = opts.minConfidence ?? 0.5
  const maxUnseenMs = opts.maxUnseenMs ?? 1000

  let reps = 0
  let armed = false
  let lastSeenMs: number | null = null
  let phase: Phase = 'a'
  let phaseEnteredMs = 0
  let sawFlexed = false

  function disarm() {
    armed = false
    phase = 'a'
    sawFlexed = false
  }

  function disarmIfUnseen(nowMs: number) {
    if (armed && lastSeenMs !== null && nowMs - lastSeenMs > maxUnseenMs) disarm()
  }

  function onFrame(landmarks: Landmark[] | null, nowMs: number): RepResult {
    if (landmarks == null) {
      disarmIfUnseen(nowMs)
      return { phase, reps, repCounted: false, warning: 'no-body', confidence: 0 }
    }

    const result = opts.evaluate(landmarks)
    if (!result.visible || result.confidence < minConfidence) {
      disarmIfUnseen(nowMs)
      return {
        phase,
        reps,
        repCounted: false,
        warning: !result.visible ? 'no-body' : 'low-confidence',
        confidence: result.confidence,
      }
    }

    // Frames can also simply stop arriving (tab throttled); the same gap rule applies.
    disarmIfUnseen(nowMs)
    lastSeenMs = nowMs

    if (!armed) {
      if (result.phase !== 'a') {
        return {
          phase,
          reps,
          repCounted: false,
          warning: 'not-ready',
          confidence: result.confidence,
        }
      }
      armed = true
      phase = 'a'
      phaseEnteredMs = nowMs
      sawFlexed = false
      return { phase, reps, repCounted: false, warning: null, confidence: result.confidence }
    }

    const framePhase = result.phase ?? phase
    if (framePhase === phase) {
      if (phase === 'b' && nowMs - phaseEnteredMs >= minPhaseMs) sawFlexed = true
      return { phase, reps, repCounted: false, warning: null, confidence: result.confidence }
    }

    if (framePhase === 'b' && phase === 'a') {
      phase = 'b'
      phaseEnteredMs = nowMs
      sawFlexed = false
      return { phase, reps, repCounted: false, warning: null, confidence: result.confidence }
    }

    // framePhase === 'a' && phase === 'b'
    const counted = sawFlexed
    phase = 'a'
    phaseEnteredMs = nowMs
    sawFlexed = false
    if (counted) {
      reps += 1
      return { phase, reps, repCounted: true, warning: null, confidence: result.confidence }
    }
    return {
      phase,
      reps,
      repCounted: false,
      warning: 'rep-too-fast',
      confidence: result.confidence,
    }
  }

  return {
    onFrame,
    get reps() {
      return reps
    },
    reset() {
      reps = 0
      lastSeenMs = null
      phaseEnteredMs = 0
      disarm()
    },
  }
}
