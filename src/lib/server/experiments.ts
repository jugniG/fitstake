import { createServerFn } from '@tanstack/react-start'
import { authMiddleware } from '#/lib/auth.middleware'
import { z } from 'zod'
import * as server from './experiments.server'

const setupConfigSchema = z.object({ isLateNight: z.boolean() })

// Flag values for the setup screens. Records the exposures for both experiments, so call it
// where the setup form is actually shown.
export const getSetupConfig = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator((data: { isLateNight: boolean }) => setupConfigSchema.parse(data))
  .handler(async ({ data, context }) => {
    return server.getSetupConfigImpl(context.user, data.isLateNight)
  })

export const trackSetupCompleted = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    return server.trackSetupCompletedImpl(context.user)
  })
