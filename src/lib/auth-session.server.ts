import { getRequestHeaders } from '@tanstack/react-start/server'
import { readStoredPlan } from './access'
import { auth } from './auth.server'
import type { AuthUser } from './auth.middleware'

// fresh: skip the cookie cache and read the session from the DB, which also rewrites the
// cookie. Needed right after the webhook or the trial button changed the plan; the cached
// cookie can be up to 5 minutes old.
export async function readAuthUser(fresh: boolean): Promise<AuthUser> {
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

// Rewrites the session cookie after this request changed the user's plan.
export async function refreshSessionCookie(): Promise<void> {
  await readAuthUser(true)
}
