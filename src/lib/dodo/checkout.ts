import { env } from '../env'
import { assertDodoConfigured, dodo } from './client'

// `kind` in metadata routes each webhook to the right handler. For app plans the webhook reads
// metadata { kind: plan, userId } to set user.plan; we write it server-side here and Dodo signs
// the webhook that echoes it, so the client can't forge it.
export const CHECKOUT_KIND = {
  weekly: 'weekly',
  lifetime: 'lifetime',
  stakeMandate: 'stake_mandate',
  stakeCharge: 'stake_charge',
} as const

export type DodoCheckout = { checkoutUrl: string; sessionId: string }

function requireProductId(productId: string, envName: string): string {
  if (!productId) throw new Error(`${envName} is not set`)
  return productId
}

async function createSession(
  params: Parameters<typeof dodo.checkoutSessions.create>[0],
): Promise<DodoCheckout> {
  assertDodoConfigured()
  const session = await dodo.checkoutSessions.create(params)
  if (!session.checkout_url) throw new Error('Dodo returned no checkout URL')
  return { checkoutUrl: session.checkout_url, sessionId: session.session_id }
}

// $2/week plan, billed from day one. The free trial happens in the app, without a card.
export function createWeeklyCheckout(args: {
  userId: string
  dodoCustomerId: string
}): Promise<DodoCheckout> {
  return createSession({
    product_cart: [
      {
        product_id: requireProductId(env.DODO_WEEKLY_PRODUCT_ID, 'DODO_WEEKLY_PRODUCT_ID'),
        quantity: 1,
      },
    ],
    customer: { customer_id: args.dodoCustomerId },
    return_url: `${env.APP_URL}/paywall?checkout=return`,
    cancel_url: `${env.APP_URL}/paywall`,
    metadata: { kind: CHECKOUT_KIND.weekly, userId: args.userId },
  })
}

// $9.99 one-time lifetime access.
export function createLifetimeCheckout(args: {
  userId: string
  dodoCustomerId: string
}): Promise<DodoCheckout> {
  return createSession({
    product_cart: [
      {
        product_id: requireProductId(env.DODO_LIFETIME_PRODUCT_ID, 'DODO_LIFETIME_PRODUCT_ID'),
        quantity: 1,
      },
    ],
    customer: { customer_id: args.dodoCustomerId },
    return_url: `${env.APP_URL}/paywall?checkout=return`,
    cancel_url: `${env.APP_URL}/paywall`,
    metadata: { kind: CHECKOUT_KIND.lifetime, userId: args.userId },
  })
}

// Card mandate for one challenge. Nothing is charged now (`mandate_only`); missed days are
// charged later with subscriptions.charge.
export function createStakeMandateCheckout(args: {
  userId: string
  dodoCustomerId: string
  challengeId: string
}): Promise<DodoCheckout> {
  return createSession({
    product_cart: [
      {
        product_id: requireProductId(env.DODO_STAKE_PRODUCT_ID, 'DODO_STAKE_PRODUCT_ID'),
        quantity: 1,
      },
    ],
    customer: { customer_id: args.dodoCustomerId },
    subscription_data: { on_demand: { mandate_only: true } },
    return_url: `${env.APP_URL}/dashboard?mandate=return`,
    cancel_url: `${env.APP_URL}/setup`,
    metadata: {
      kind: CHECKOUT_KIND.stakeMandate,
      userId: args.userId,
      challengeId: args.challengeId,
    },
  })
}
