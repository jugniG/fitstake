ALTER TABLE "stakefit"."user" ADD COLUMN "plan" text;--> statement-breakpoint
ALTER TABLE "stakefit"."user" ADD COLUMN "trialEndsAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "stakefit"."user" ADD COLUMN "planSubscriptionId" text;--> statement-breakpoint
ALTER TABLE "stakefit"."user" ADD COLUMN "planEventAt" timestamp with time zone;--> statement-breakpoint
-- Backfill from the old tables so current users keep what they paid for.
UPDATE "stakefit"."user" u SET "plan" = 'lifetime', "planEventAt" = now()
FROM "stakefit"."lifetime_access" la WHERE la."userId" = u."id";--> statement-breakpoint
UPDATE "stakefit"."user" u
SET "plan" = 'weekly', "planSubscriptionId" = s."dodoSubscriptionId", "planEventAt" = s."sourceEventAt"
FROM "stakefit"."user_subscription" s
WHERE s."userId" = u."id" AND u."plan" IS NULL AND s."status" = 'active'
  AND (s."endsAt" IS NULL OR s."endsAt" > now());--> statement-breakpoint
-- A lifetime trial still running keeps its end date. It won't be charged any more; the user
-- picks a plan when it ends.
UPDATE "stakefit"."user" u SET "plan" = 'trial', "trialEndsAt" = t."trialEndsAt"
FROM "stakefit"."lifetime_trial" t
WHERE t."userId" = u."id" AND u."plan" IS NULL AND t."status" IN ('trialing', 'charging')
  AND t."trialEndsAt" > now();--> statement-breakpoint
-- Anyone who already had a trial (weekly or lifetime) has used their one trial.
UPDATE "stakefit"."user" u SET "trialEndsAt" = COALESCE(t."trialEndsAt", s."createdAt")
FROM "stakefit"."user" x
LEFT JOIN "stakefit"."lifetime_trial" t ON t."userId" = x."id"
LEFT JOIN "stakefit"."user_subscription" s ON s."userId" = x."id" AND s."status" <> 'failed'
WHERE x."id" = u."id" AND u."trialEndsAt" IS NULL AND (t."id" IS NOT NULL OR s."id" IS NOT NULL);