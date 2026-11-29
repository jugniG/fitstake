// Pure app-access rules, shared by the server and the paywall UI.

export const WEEKLY_PRICE_USD = 2
// Stored in cents: 9.99 * 100 is not exactly 999 in floating point, and Dodo charges in cents.
// Must match the price of the Dodo lifetime product (DODO_LIFETIME_PRODUCT_ID).
export const LIFETIME_PRICE_CENTS = 999
// Display form, e.g. "9.99".
export const LIFETIME_PRICE_USD = (LIFETIME_PRICE_CENTS / 100).toFixed(2)
// Free trial, no card. Started from the paywall; the user buys a plan when it ends.
export const TRIAL_DAYS = 3
export const TRIAL_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000

const DAY_MS = 24 * 60 * 60 * 1000

// What user.plan can hold. The webhook writes 'weekly' and 'lifetime'; the trial button 'trial'.
export type StoredPlan = 'trial' | 'weekly' | 'lifetime'

export function readStoredPlan(value: string | null): StoredPlan | null {
  return value === 'trial' || value === 'weekly' || value === 'lifetime' ? value : null
}

// The plan that grants access right now. A trial past its end grants nothing; the row keeps
// 'trial' until the user buys, which is harmless because this check derives it.
export function activePlan(
  plan: StoredPlan | null,
  trialEndsAt: Date | null,
  now: Date,
): StoredPlan | null {
  if (plan === 'trial') return trialEndsAt && trialEndsAt.getTime() > now.getTime() ? 'trial' : null
  return plan
}

export type AppAccessReason =
  | 'lifetime'
  | 'trial'
  | 'subscribed'
  // The `paywall_enabled` experiment turned the paywall off for this user: no plan needed.
  | 'paywall_off'
  | 'running_challenge'
  | 'none'

// A user with a running challenge keeps access after a lapse, so a paywall can never stop them
// from recording a day and avoiding a charge.
export function appAccessReason(input: {
  plan: StoredPlan | null
  hasRunningChallenge: boolean
  // From the `paywall_enabled` flag; only asked when there is no plan.
  paywallEnabled?: boolean
}): AppAccessReason {
  if (input.plan === 'lifetime') return 'lifetime'
  if (input.plan === 'weekly') return 'subscribed'
  if (input.plan === 'trial') return 'trial'
  if (input.paywallEnabled === false) return 'paywall_off'
  if (input.hasRunningChallenge) return 'running_challenge'
  return 'none'
}

export type ChallengeBlocker = 'no_plan' | 'owes_charges' | null

// Why a user can't start a new challenge, if they can't. The running-challenge exemption only
// covers finishing one; unpaid missed days must be paid first.
export function newChallengeBlocker(input: {
  reason: AppAccessReason
  owedAmount: number
}): ChallengeBlocker {
  const hasPlan =
    input.reason === 'lifetime' ||
    input.reason === 'trial' ||
    input.reason === 'subscribed' ||
    input.reason === 'paywall_off'
  if (!hasPlan) return 'no_plan'
  if (input.owedAmount > 0) return 'owes_charges'
  return null
}

export function canStartChallenge(reason: AppAccessReason): boolean {
  return newChallengeBlocker({ reason, owedAmount: 0 }) === null
}

export type ParsedDodoSubscription = {
  dodoSubscriptionId: string
  productId: string | null
  dodoCustomerId: string | null
  status: string
  onDemand: boolean
  trialEndsAt: Date | null
  currentPeriodEndsAt: Date | null
  endsAt: Date | null
  metadata: Record<string, unknown>
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null
}

function readDate(value: unknown): Date | null {
  const raw = readString(value)
  if (!raw) return null
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

// Reads the subscription object from a Dodo `subscription.*` webhook (`event.data`).
export function parseDodoSubscription(
  object: Record<string, unknown>,
): ParsedDodoSubscription | null {
  const dodoSubscriptionId = readString(object.subscription_id)
  const status = readString(object.status)
  if (!dodoSubscriptionId || !status) return null

  const customer = object.customer as { customer_id?: unknown } | null | undefined
  const createdAt = readDate(object.created_at)
  const trialDays = typeof object.trial_period_days === 'number' ? object.trial_period_days : 0
  const nextBillingAt = readDate(object.next_billing_date)
  const cancelledAt = readDate(object.cancelled_at)
  const expiresAt = readDate(object.expires_at)
  const cancelAtPeriodEnd = object.cancel_at_next_billing_date === true

  return {
    dodoSubscriptionId,
    productId: readString(object.product_id),
    dodoCustomerId: readString(customer?.customer_id),
    status: status.toLowerCase(),
    onDemand: object.on_demand === true,
    trialEndsAt:
      createdAt && trialDays > 0 ? new Date(createdAt.getTime() + trialDays * DAY_MS) : null,
    currentPeriodEndsAt: nextBillingAt,
    endsAt: cancelledAt ?? (cancelAtPeriodEnd ? nextBillingAt : null) ?? expiresAt,
    metadata:
      object.metadata && typeof object.metadata === 'object'
        ? (object.metadata as Record<string, unknown>)
        : {},
  }
}
