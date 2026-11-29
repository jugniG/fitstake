import { createMiddleware } from '@tanstack/react-start'
import type { StoredPlan } from './access'
import { readAuthUser } from './auth-session.server'

export type AuthUser = {
  id: string
  email: string
  name: string
  plan: StoredPlan | null
  trialEndsAt: Date | null
}

// Server functions are imported by client code, so this file must not touch server-only
// modules outside the .server() callbacks; the build strips those callbacks (and the imports
// only they use) from the client bundle.

// Every server function is a public HTTP endpoint, so the user must come from the signed
// session cookie, never from an argument the browser sends. Hands it to the handler as
// context.user; no DB query while the cookie cache is fresh.
export const authMiddleware = createMiddleware({ type: 'function' }).server(async ({ next }) =>
  next({ context: { user: await readAuthUser(false) } }),
)

// For calls that must see a plan just written (paywall confirmation, buying a plan).
export const freshAuthMiddleware = createMiddleware({ type: 'function' }).server(
  async ({ next }) => next({ context: { user: await readAuthUser(true) } }),
)
