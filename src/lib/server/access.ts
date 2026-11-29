import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { authMiddleware, freshAuthMiddleware } from '#/lib/auth.middleware'
import type { AppAccessReason, StoredPlan } from '#/lib/access'
import * as server from './access.server'

export type AccessPlan = 'weekly' | 'lifetime'

export type AppAccess = {
  hasAccess: boolean
  reason: AppAccessReason
  // The plan granting access now (an ended trial is null).
  plan: StoredPlan | null
  // The user has never started the free trial.
  trialAvailable: boolean
  trialEndsAt: string | null
}

const startAccessCheckoutSchema = z.object({ plan: z.enum(['weekly', 'lifetime']) })

// Reads the plan from the session cookie (up to 5 minutes old). Fine for page guards.
export const getAppAccess = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    return server.getAppAccessImpl(context.user)
  })

// Reads the plan from the DB and refreshes the cookie: the paywall must see the plan the
// webhook just wrote.
export const getPaywallAccess = createServerFn({ method: 'GET' })
  .middleware([freshAuthMiddleware])
  .handler(async ({ context }) => {
    return server.getAppAccessImpl(context.user)
  })

export const startAccessCheckout = createServerFn({ method: 'POST' })
  .middleware([freshAuthMiddleware])
  .validator((data: { plan: AccessPlan }) => startAccessCheckoutSchema.parse(data))
  .handler(async ({ data, context }) => {
    return server.startAccessCheckoutImpl(context.user, data.plan)
  })

export const startTrial = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    return server.startTrialImpl(context.user)
  })
