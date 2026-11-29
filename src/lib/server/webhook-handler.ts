import { and, eq, inArray } from 'drizzle-orm'
import { db, challenge, day, paymentEvent, stakeCharge, user } from '#/db.server'
import { env } from '#/lib/env'
import { parseDodoSubscription } from '#/lib/access'
import type { ParsedDodoSubscription } from '#/lib/access'
import {
  computeDayWindows,
  derivePendingStatus,
  isValidTimeZone,
  nextAttemptAt,
  resolveStartDayOffset,
} from '#/lib/challenge'
import { cancelSubscriptionNow } from '#/lib/dodo/charges'
import { CHECKOUT_KIND } from '#/lib/dodo/checkout'
import { isUniqueViolation } from './db-errors'

export type DodoWebhookEvent = {
  type: string
  timestamp?: string
  data: Record<string, unknown>
}
export type HandleDodoEventResult = 'processed' | 'duplicate'

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

class DuplicateDodoEventError extends Error {}

const MANDATE_LOST_EVENTS = new Set([
  'subscription.cancelled',
  'subscription.failed',
  'subscription.expired',
])

// The event row and every side effect commit in one transaction. If a handler throws, the
// event row rolls back too, so Dodo's retry is processed instead of being mistaken for a
// duplicate. A repeated webhook-id fails the insert and is acknowledged without changes.
export async function handleDodoEvent(
  event: DodoWebhookEvent,
  webhookId: string,
): Promise<HandleDodoEventResult> {
  if (!webhookId) throw new Error('Dodo webhook-id header is required.')

  // A weekly Dodo subscription to cancel once the transaction commits, because the user now
  // has lifetime.
  let subscriptionToCancel: string | null = null
  try {
    subscriptionToCancel = await db.transaction(async (tx): Promise<string | null> => {
      try {
        await tx.insert(paymentEvent).values({ webhookId, eventType: event.type, payload: event })
      } catch (error) {
        if (isUniqueViolation(error)) throw new DuplicateDodoEventError()
        throw error
      }

      if (event.type.startsWith('subscription.')) {
        const parsed = parseDodoSubscription(event.data)
        if (!parsed) {
          console.error('[webhook] subscription event without id or status:', event.type)
          return null
        }
        if (isStakeMandate(parsed)) {
          await handleMandateEvent(event.type, parsed, tx)
          return null
        }
        if (parsed.metadata.kind === CHECKOUT_KIND.weekly) {
          return setWeeklyPlan(event, parsed, tx)
        }
        console.info('[webhook] ignoring subscription with kind:', parsed.metadata.kind)
        return null
      }

      if (event.type === 'payment.succeeded' || event.type === 'payment.failed') {
        return handlePaymentEvent(event, tx)
      }

      console.info('[webhook] unhandled event type:', event.type)
      return null
    })
  } catch (error) {
    if (error instanceof DuplicateDodoEventError) return 'duplicate'
    throw error
  }

  // After commit: a lifetime grant must not roll back if Dodo's cancel call fails. Logged
  // loudly because a weekly plan would keep billing.
  if (subscriptionToCancel) {
    try {
      await cancelSubscriptionNow(subscriptionToCancel)
    } catch (error) {
      console.error(
        `[webhook] ACTION NEEDED: lifetime user still has subscription ${subscriptionToCancel}; cancel failed:`,
        error,
      )
    }
  }
  return 'processed'
}

function isStakeMandate(parsed: ParsedDodoSubscription): boolean {
  if (env.DODO_STAKE_PRODUCT_ID && parsed.productId === env.DODO_STAKE_PRODUCT_ID) return true
  return parsed.onDemand && parsed.metadata.kind === CHECKOUT_KIND.stakeMandate
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null
}

// Resolves the user from the Dodo customer id we stored at checkout. Metadata alone is never
// trusted to pick the account.
async function findUserByDodoCustomer(
  tx: DbTransaction,
  dodoCustomerId: string | null,
): Promise<string | null> {
  if (!dodoCustomerId) return null
  const owner = (
    await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.dodoCustomerId, dodoCustomerId))
      .limit(1)
  ).at(0)
  return owner?.id ?? null
}

// ── Stake mandates ──

async function handleMandateEvent(
  type: string,
  parsed: ParsedDodoSubscription,
  tx: DbTransaction,
): Promise<void> {
  const linked = (
    await tx
      .select()
      .from(challenge)
      .where(eq(challenge.dodoSubscriptionId, parsed.dodoSubscriptionId))
      .for('update')
      .limit(1)
  ).at(0)

  if (!linked) {
    if (type === 'subscription.active') await activateChallenge(parsed, tx)
    return
  }

  if (type === 'subscription.active') {
    if (linked.status !== 'active') return
    // Card updated or mandate recovered from hold: give unpaid days a fresh retry run on it.
    const now = new Date()
    await tx
      .update(stakeCharge)
      .set({ status: 'failed', attempts: 0, firstAttemptAt: now, nextAttemptAt: now })
      .where(
        and(
          eq(stakeCharge.challengeId, linked.id),
          inArray(stakeCharge.status, ['failed', 'abandoned']),
        ),
      )
    return
  }

  // The user removed the card (or it expired): the plan stops. The dashboard sends them to setup
  // with this plan prefilled to authorize a new one.
  if (MANDATE_LOST_EVENTS.has(type) && linked.status === 'active') {
    console.warn(`[webhook] challenge ${linked.id}: card mandate ended (${type})`)
    await tx.update(challenge).set({ status: 'mandate_lost' }).where(eq(challenge.id, linked.id))
    return
  }

  if (type === 'subscription.on_hold') {
    // On-demand mandates stay chargeable on hold; the failed payment drives the retry schedule.
    console.info(`[webhook] challenge ${linked.id}: mandate on hold after a failed charge`)
  }
}

async function activateChallenge(parsed: ParsedDodoSubscription, tx: DbTransaction): Promise<void> {
  const challengeId = readString(parsed.metadata.challengeId)
  if (!challengeId) {
    console.error('[webhook] stake mandate activated without a challengeId in metadata')
    return
  }

  const row = (
    await tx.select().from(challenge).where(eq(challenge.id, challengeId)).for('update').limit(1)
  ).at(0)
  if (!row) {
    console.error('[webhook] stake mandate references unknown challenge', challengeId)
    return
  }
  if (row.status !== 'pending_mandate') return // already active or ended

  const ownerId = await findUserByDodoCustomer(tx, parsed.dodoCustomerId)
  if (ownerId !== row.userId) {
    throw new Error(
      `stake mandate ${parsed.dodoSubscriptionId} customer does not own challenge ${challengeId}`,
    )
  }

  if (!isValidTimeZone(row.timezone)) {
    throw new Error(`challenge ${challengeId} has an invalid timezone: ${row.timezone}`)
  }
  if (row.startDayOffset !== 0 && row.startDayOffset !== 1) {
    throw new Error(`challenge ${challengeId} has an invalid startDayOffset: ${row.startDayOffset}`)
  }

  const activatedAt = new Date()
  const resolution = resolveStartDayOffset({
    chosenOffset: row.startDayOffset,
    setupAtUtc: row.createdAt,
    activatedAtUtc: activatedAt,
    timezone: row.timezone,
  })
  if (resolution.clamped) {
    console.info(
      `[webhook] challenge ${challengeId}: moved Day 1 to tomorrow (${resolution.reason})`,
    )
  }

  const windows = computeDayWindows({
    activatedAtUtc: activatedAt,
    timezone: row.timezone,
    startDayOffset: resolution.startDayOffset,
    totalDays: row.totalDays,
  })
  if (windows.length !== row.totalDays) {
    throw new Error(
      `challenge ${challengeId} produced ${windows.length} windows, expected ${row.totalDays}`,
    )
  }

  await tx
    .update(challenge)
    .set({
      status: 'active',
      activatedAt,
      day1LocalDate: windows[0].localDate,
      startDayOffset: resolution.startDayOffset,
      dodoSubscriptionId: parsed.dodoSubscriptionId,
    })
    .where(and(eq(challenge.id, challengeId), eq(challenge.status, 'pending_mandate')))

  await tx.insert(day).values(
    windows.map((window) => ({
      challengeId,
      dayNumber: window.dayNumber,
      localDate: window.localDate,
      windowStartUtc: window.windowStartUtc,
      windowEndUtc: window.windowEndUtc,
      status: derivePendingStatus(window, activatedAt),
    })),
  )
}

// ── App plan (user.plan) ──

// Dodo ends a weekly subscription with one of these statuses; only then is the plan removed.
const WEEKLY_ENDED_STATUSES = new Set(['cancelled', 'expired', 'failed', 'on_hold'])

// The user comes from the metadata we wrote when creating the checkout. Locking the row
// serializes events Dodo sends at the same moment (e.g. active + failed).
async function lockPlanRow(tx: DbTransaction, userId: string) {
  return (
    await tx
      .select({
        plan: user.plan,
        planSubscriptionId: user.planSubscriptionId,
        planEventAt: user.planEventAt,
      })
      .from(user)
      .where(eq(user.id, userId))
      .for('update')
      .limit(1)
  ).at(0)
}

// Weekly: the subscription status in the payload decides the plan. Returns a subscription to
// cancel after commit when the user already has lifetime (bought both in two tabs).
async function setWeeklyPlan(
  event: DodoWebhookEvent,
  parsed: ParsedDodoSubscription,
  tx: DbTransaction,
): Promise<string | null> {
  const userId = readString(parsed.metadata.userId)
  if (!userId) {
    console.error(
      '[webhook] weekly subscription without userId metadata',
      parsed.dodoSubscriptionId,
    )
    return null
  }
  const row = await lockPlanRow(tx, userId)
  if (!row) {
    console.error('[webhook] weekly subscription for unknown user', userId)
    return null
  }

  const eventAt = event.timestamp ? new Date(event.timestamp) : new Date()
  const sameSubscription = row.planSubscriptionId === parsed.dodoSubscriptionId
  if (sameSubscription && row.planEventAt && eventAt.getTime() < row.planEventAt.getTime()) {
    return null // an older event delivered late
  }

  if (parsed.status === 'active') {
    if (row.plan === 'lifetime') return parsed.dodoSubscriptionId
    await tx
      .update(user)
      .set({ plan: 'weekly', planSubscriptionId: parsed.dodoSubscriptionId, planEventAt: eventAt })
      .where(eq(user.id, userId))
    return null
  }

  // Only the subscription that granted the plan can end it; a stale one can't revoke a newer one.
  if (WEEKLY_ENDED_STATUSES.has(parsed.status) && row.plan === 'weekly' && sameSubscription) {
    await tx.update(user).set({ plan: null, planEventAt: eventAt }).where(eq(user.id, userId))
  }
  return null
}

// Lifetime: a succeeded payment for a checkout we created with kind 'lifetime'. Returns the
// weekly subscription to cancel after commit when the user upgraded.
async function setLifetimePlan(
  paymentId: string,
  metadata: Record<string, unknown>,
  tx: DbTransaction,
): Promise<string | null> {
  const userId = readString(metadata.userId)
  if (!userId) {
    console.error('[webhook] lifetime payment without userId metadata', paymentId)
    return null
  }
  const row = await lockPlanRow(tx, userId)
  if (!row) {
    console.error('[webhook] lifetime payment for unknown user', userId)
    return null
  }
  await tx
    .update(user)
    .set({ plan: 'lifetime', planEventAt: new Date() })
    .where(eq(user.id, userId))
  return row.plan === 'weekly' ? row.planSubscriptionId : null
}

// ── Payments ──

async function handlePaymentEvent(
  event: DodoWebhookEvent,
  tx: DbTransaction,
): Promise<string | null> {
  const payment = event.data
  const paymentId = readString(payment.payment_id)
  if (!paymentId) {
    console.error('[webhook] payment event without payment_id:', event.type)
    return null
  }
  // A card update on a mandate creates a setup payment; it is not a stake or a purchase.
  if (payment.is_update_payment_method === true) return null

  const metadata =
    payment.metadata && typeof payment.metadata === 'object'
      ? (payment.metadata as Record<string, unknown>)
      : {}

  if (metadata.kind === CHECKOUT_KIND.stakeCharge) {
    await settleStakePayment(event.type, paymentId, payment, metadata, tx)
    return null
  }
  if (event.type === 'payment.succeeded' && metadata.kind === CHECKOUT_KIND.lifetime) {
    return setLifetimePlan(paymentId, metadata, tx)
  }
  return null
}

async function settleStakePayment(
  type: string,
  paymentId: string,
  payment: Record<string, unknown>,
  metadata: Record<string, unknown>,
  tx: DbTransaction,
): Promise<void> {
  let rows = await tx
    .select()
    .from(stakeCharge)
    .where(eq(stakeCharge.dodoPaymentId, paymentId))
    .for('update')

  // The webhook can arrive before the charge response was stored; fall back to the claim.
  const claimId = readString(metadata.claimId)
  if (rows.length === 0 && claimId) {
    rows = await tx.select().from(stakeCharge).where(eq(stakeCharge.claimId, claimId)).for('update')
  }
  if (rows.length === 0) {
    console.error('[webhook] stake payment matches no charge rows:', paymentId)
    return
  }

  const subscriptionId = readString(payment.subscription_id)
  if (subscriptionId) {
    const owner = (
      await tx
        .select({ dodoSubscriptionId: challenge.dodoSubscriptionId })
        .from(challenge)
        .where(eq(challenge.id, rows[0].challengeId))
        .limit(1)
    ).at(0)
    if (owner?.dodoSubscriptionId !== subscriptionId) {
      throw new Error(`stake payment ${paymentId} is not on the challenge's mandate`)
    }
  }

  if (type === 'payment.succeeded') {
    await tx
      .update(stakeCharge)
      .set({ status: 'succeeded', dodoPaymentId: paymentId, nextAttemptAt: null })
      .where(
        and(
          inArray(
            stakeCharge.id,
            rows.map((row) => row.id),
          ),
          inArray(stakeCharge.status, ['claimed', 'pending', 'failed']),
        ),
      )
    return
  }

  const declineCode = readString(payment.error_code)
  const declineMessage = readString(payment.error_message)
  console.warn(`[webhook] stake payment ${paymentId} failed: ${declineCode ?? 'unknown'}`)
  for (const row of rows) {
    if (row.status !== 'claimed' && row.status !== 'pending') continue
    const retryAt = nextAttemptAt(row.firstAttemptAt ?? row.createdAt, row.attempts, declineCode)
    await tx
      .update(stakeCharge)
      .set({
        status: retryAt ? 'failed' : 'abandoned',
        dodoPaymentId: paymentId,
        nextAttemptAt: retryAt,
        lastDeclineCode: declineCode,
        lastDeclineMessage: declineMessage,
      })
      .where(eq(stakeCharge.id, row.id))
  }
}
