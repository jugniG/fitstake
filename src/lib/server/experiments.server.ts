import type { AuthUser } from '#/lib/auth.middleware'
import { EXPERIMENT_EVENT } from '#/lib/experiments'
import { recordSetupExposures, trackExperimentEvent } from '#/lib/flagsmith.server'
import type { SetupConfig } from '#/lib/flagsmith.server'

export async function getSetupConfigImpl(
  authUser: AuthUser,
  isLateNight: boolean,
): Promise<SetupConfig> {
  return recordSetupExposures(authUser.id, isLateNight)
}

export async function trackSetupCompletedImpl(authUser: AuthUser): Promise<{ ok: true }> {
  await trackExperimentEvent(authUser.id, EXPERIMENT_EVENT.setupCompleted)
  return { ok: true }
}
