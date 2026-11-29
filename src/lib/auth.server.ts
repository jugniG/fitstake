import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { magicLink } from 'better-auth/plugins'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { db, user, session, account, verification } from '#/db.server'
import { env } from './env'
import { sendMagicLinkEmail } from './email'

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification },
  }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.APP_URL,
  trustedOrigins: [env.APP_URL],
  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    },
  },
  emailAndPassword: { enabled: false },
  // The plan rides on session.user, so access checks need no extra query. input: false keeps
  // Better Auth's sign-up and update-user endpoints from letting a user set their own plan;
  // only the webhook and the trial button write these columns.
  user: {
    additionalFields: {
      plan: { type: 'string', required: false, input: false },
      trialEndsAt: { type: 'date', required: false, input: false },
    },
  },
  // Server functions can't trust a userId sent by the client, so every call reads the session
  // from the cookie. The cache keeps it in a signed cookie, so that check needs no DB query.
  // Trade-off: a revoked session (sign-out elsewhere) stays valid for up to maxAge.
  session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
  plugins: [
    magicLink({
      sendMagicLink: async ({ email, url }) => {
        await sendMagicLinkEmail(email, url)
      },
    }),
    // must be the last plugin - handles TanStack Start cookie setting for server fns.
    tanstackStartCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session
