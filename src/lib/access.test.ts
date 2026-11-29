import { describe, expect, it } from 'vitest'
import {
  activePlan,
  appAccessReason,
  canStartChallenge,
  newChallengeBlocker,
  parseDodoSubscription,
  readStoredPlan,
} from './access'

const now = new Date('2026-06-01T12:00:00Z')
const later = new Date('2026-06-10T00:00:00Z')
const earlier = new Date('2026-05-01T00:00:00Z')

describe('user.plan', () => {
  it('reads only known plan values', () => {
    expect(readStoredPlan('weekly')).toBe('weekly')
    expect(readStoredPlan('lifetime')).toBe('lifetime')
    expect(readStoredPlan('trial')).toBe('trial')
    expect(readStoredPlan('lifetime_trial')).toBe(null)
    expect(readStoredPlan(null)).toBe(null)
  })

  it('grants a trial only until it ends', () => {
    expect(activePlan('trial', later, now)).toBe('trial')
    expect(activePlan('trial', earlier, now)).toBe(null)
    expect(activePlan('trial', null, now)).toBe(null)
  })

  it('keeps weekly and lifetime regardless of the trial date', () => {
    expect(activePlan('weekly', earlier, now)).toBe('weekly')
    expect(activePlan('lifetime', null, now)).toBe('lifetime')
    expect(activePlan(null, later, now)).toBe(null)
  })
})

describe('app access', () => {
  it('maps each plan to its reason', () => {
    expect(appAccessReason({ plan: 'lifetime', hasRunningChallenge: false })).toBe('lifetime')
    expect(appAccessReason({ plan: 'weekly', hasRunningChallenge: false })).toBe('subscribed')
    expect(appAccessReason({ plan: 'trial', hasRunningChallenge: false })).toBe('trial')
    expect(appAccessReason({ plan: null, hasRunningChallenge: false })).toBe('none')
  })

  it('lets a lapsed user finish a running challenge but not start one', () => {
    const reason = appAccessReason({ plan: null, hasRunningChallenge: true })
    expect(reason).toBe('running_challenge')
    expect(canStartChallenge(reason)).toBe(false)
  })

  it('lets a planless user in when the paywall experiment turns the paywall off', () => {
    const reason = appAccessReason({
      plan: null,
      hasRunningChallenge: false,
      paywallEnabled: false,
    })
    expect(reason).toBe('paywall_off')
    expect(canStartChallenge(reason)).toBe(true)
    expect(
      appAccessReason({ plan: 'lifetime', hasRunningChallenge: false, paywallEnabled: false }),
    ).toBe('lifetime')
  })
})

describe('newChallengeBlocker', () => {
  it('needs a plan', () => {
    expect(newChallengeBlocker({ reason: 'none', owedAmount: 0 })).toBe('no_plan')
    expect(newChallengeBlocker({ reason: 'running_challenge', owedAmount: 0 })).toBe('no_plan')
  })

  it('blocks while missed days are unpaid', () => {
    expect(newChallengeBlocker({ reason: 'lifetime', owedAmount: 10 })).toBe('owes_charges')
    expect(newChallengeBlocker({ reason: 'trial', owedAmount: 0 })).toBe(null)
  })
})

describe('parseDodoSubscription', () => {
  it('reads a Dodo subscription payload and derives trial and end dates', () => {
    const parsed = parseDodoSubscription({
      subscription_id: 'sub_1',
      status: 'active',
      product_id: 'pdt_weekly',
      on_demand: false,
      customer: { customer_id: 'cus_1' },
      created_at: '2026-06-01T12:00:00Z',
      trial_period_days: 3,
      next_billing_date: '2026-06-04T12:00:00Z',
      cancel_at_next_billing_date: true,
      metadata: { kind: 'weekly', userId: 'user_1' },
    })
    expect(parsed).toMatchObject({
      dodoSubscriptionId: 'sub_1',
      status: 'active',
      productId: 'pdt_weekly',
      dodoCustomerId: 'cus_1',
      onDemand: false,
      metadata: { kind: 'weekly', userId: 'user_1' },
    })
    expect(parsed?.trialEndsAt?.toISOString()).toBe('2026-06-04T12:00:00.000Z')
    expect(parsed?.endsAt?.toISOString()).toBe('2026-06-04T12:00:00.000Z')
  })

  it('has no trial or end date for a plain active subscription', () => {
    const parsed = parseDodoSubscription({
      subscription_id: 'sub_2',
      status: 'active',
      trial_period_days: 0,
      next_billing_date: '2026-06-08T12:00:00Z',
      cancel_at_next_billing_date: false,
    })
    expect(parsed?.trialEndsAt).toBeNull()
    expect(parsed?.endsAt).toBeNull()
  })

  it('rejects payloads without an id or status', () => {
    expect(parseDodoSubscription({ status: 'active' })).toBeNull()
    expect(parseDodoSubscription({ subscription_id: 'sub_1' })).toBeNull()
  })
})
