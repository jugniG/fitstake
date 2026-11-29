import { and, eq, isNull } from 'drizzle-orm'
import { db, challenge, user } from '#/db.server'
import { refreshSessionCookie } from '#/lib/auth-session.server'
import type { AuthUser } from '#/lib/auth.middleware'
import { createLifetimeCheckout, createWeeklyCheckout } from '#/lib/dodo/checkout'
import { ensureDodoCustomer } from '#/lib/dodo/customers'
import { TRIAL_MS, activePlan, appAccessReason } from '#/lib/access'
import type { AppAccessReason, StoredPlan } from '#/lib/access'
import { isPaywallEnabled } from '#/lib/flagsmith.server'
import type { AccessPlan, AppAccess } from './access'

// The plan comes with the session user, so users with a plan cost no query. The
// running-challenge and paywall-experiment checks only run when there is none.
export async function resolveAppAccess(authUser: AuthUser): Promise<{
  reason: AppAccessReason
  plan: StoredPlan | null
}> {
  const plan = activePlan(authUser.plan, authUser.trialEndsAt, new Date())
  if (plan) return { reason: appAccessReason({ plan, hasRunningChallenge: false }), plan }

  const [running, paywallEnabled] = await Promise.all([
    db.query.challenge.findFirst({
      where: and(eq(challenge.userId, authUser.id), eq(challenge.status, 'active')),
      columns: { id: true },
    }),
    isPaywallEnabled(authUser.id),
  ])
  return {
    reason: appAccessReason({ plan: null, hasRunningChallenge: !!running, paywallEnabled }),
    plan: null,
  }
}

export async function getAppAccessImpl(authUser: AuthUser): Promise<AppAccess> {
  const { reason, plan } = await resolveAppAccess(authUser)
  return {
    hasAccess: reason !== 'none',
    reason,
    plan,
    trialAvailable: authUser.trialEndsAt === null,
    trialEndsAt: authUser.trialEndsAt?.toISOString() ?? null,
  }
}

// No card: the trial is a timestamp on the user. The conditions make it one per user, even
// with two tabs clicking at once.
export async function startTrialImpl(authUser: AuthUser): Promise<{ trialEndsAt: string }> {
  const trialEndsAt = new Date(Date.now() + TRIAL_MS)
  const started = await db
    .update(user)
    .set({ plan: 'trial', trialEndsAt })
    .where(and(eq(user.id, authUser.id), isNull(user.trialEndsAt), isNull(user.plan)))
    .returning({ id: user.id })
  if (started.length === 0) throw new Error('Your free trial has already been used.')
  // Otherwise the cached session cookie still says "no plan" and the next page sends the user
  // back to the paywall.
  await refreshSessionCookie()
  return { trialEndsAt: trialEndsAt.toISOString() }
}

// Runs with freshAuthMiddleware, so authUser.plan is read from the DB, not the cookie cache.
export async function startAccessCheckoutImpl(authUser: AuthUser, plan: AccessPlan) {
  if (authUser.plan === 'lifetime') throw new Error('You already have lifetime access.')
  // Upgrading from weekly to lifetime is allowed; the webhook cancels the weekly plan.
  if (plan === 'weekly' && authUser.plan === 'weekly') {
    throw new Error('Your weekly subscription is already active.')
  }

  try {
    const dodoCustomerId = await ensureDodoCustomer(authUser)
    const checkout =
      plan === 'weekly'
        ? await createWeeklyCheckout({ userId: authUser.id, dodoCustomerId })
        : await createLifetimeCheckout({ userId: authUser.id, dodoCustomerId })
    return { checkoutUrl: checkout.checkoutUrl }
  } catch (error) {
    console.error(`[access] could not start ${plan} checkout:`, error)
    throw new Error('The payment page could not be opened. Try again in a moment.')
  }
}
