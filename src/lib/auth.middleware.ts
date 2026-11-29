import { createMiddleware } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { readStoredPlan } from './access'
import type { StoredPlan } from './access'
import { auth } from './auth.server'

export type AuthUser = {
  id: string
  email: string
  name: string
  plan: StoredPlan | null
  trialEndsAt: Date | null
}

// fresh: skip the cookie cache and read the session from the DB, which also rewrites the
// cookie. Needed right after the webhook or the trial button changed the plan; the cached
// cookie can be up to 5 minutes old.
async function readAuthUser(fresh: boolean): Promise<AuthUser> {
  const session = await auth.api.getSession({
    headers: getRequestHeaders(),
    ...(fresh ? { query: { disableCookieCache: true } } : {}),
  })
  if (!session) throw new Error('Unauthorized')
  const { id, email, name, plan, trialEndsAt } = session.user
  return {
    id,
    email,
    name,
    plan: readStoredPlan(plan ?? null),
    // The cookie cache stores JSON, so the date can come back as a string.
    trialEndsAt: trialEndsAt ? new Date(trialEndsAt) : null,
  }
}

// Every server function is a public HTTP endpoint, so the user must come from the signed
// session cookie, never from an argument the browser sends. Hands it to the handler as
// context.user; no DB query while the cookie cache is fresh.
export const authMiddleware = createMiddleware({ type: 'function' }).server(async ({ next }) =>
  next({ context: { user: await readAuthUser(false) } }),
)

// For calls that must see a plan just written (paywall confirmation, buying a plan).
export const freshAuthMiddleware = createMiddleware({ type: 'function' }).server(async ({ next }) =>
  next({ context: { user: await readAuthUser(true) } }),
)

// Rewrites the session cookie after this request changed the user's plan.
export async function refreshSessionCookie(): Promise<void> {
  await readAuthUser(true)
}
