CREATE SCHEMA "stakefit_rohit";
--> statement-breakpoint
CREATE TYPE "stakefit_rohit"."ChallengeState" AS ENUM('pending_mandate', 'active', 'mandate_lost', 'completed');--> statement-breakpoint
CREATE TYPE "stakefit_rohit"."CustomGesture" AS ENUM('pinch', 'fist', 'open_hand');--> statement-breakpoint
CREATE TYPE "stakefit_rohit"."DayStatus" AS ENUM('locked', 'pending', 'completed', 'forfeited');--> statement-breakpoint
CREATE TYPE "stakefit_rohit"."ExerciseType" AS ENUM('squat', 'push_up', 'jumping_jack', 'custom_gesture', 'leg_raise');--> statement-breakpoint
CREATE TYPE "stakefit_rohit"."StakeChargeStatus" AS ENUM('claimed', 'pending', 'succeeded', 'failed', 'abandoned');--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."account" (
	"id" text PRIMARY KEY NOT NULL,
	"accountId" text NOT NULL,
	"providerId" text NOT NULL,
	"userId" text NOT NULL,
	"accessToken" text,
	"refreshToken" text,
	"idToken" text,
	"accessTokenExpiresAt" timestamp with time zone,
	"refreshTokenExpiresAt" timestamp with time zone,
	"scope" text,
	"password" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."challenge" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"exerciseType" "stakefit_rohit"."ExerciseType" NOT NULL,
	"customGesture" "stakefit_rohit"."CustomGesture",
	"targetReps" integer NOT NULL,
	"targetSets" integer NOT NULL,
	"routine" jsonb NOT NULL,
	"dailyStakeAmount" integer NOT NULL,
	"totalDays" integer NOT NULL,
	"status" "stakefit_rohit"."ChallengeState" DEFAULT 'pending_mandate' NOT NULL,
	"timezone" text NOT NULL,
	"startDayOffset" integer NOT NULL,
	"activatedAt" timestamp with time zone,
	"day1LocalDate" text,
	"consentText" text NOT NULL,
	"consentedAt" timestamp with time zone NOT NULL,
	"dodoSubscriptionId" text,
	"mandateCheckoutUrl" text,
	"completedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challenge_dodoSubscriptionId_unique" UNIQUE("dodoSubscriptionId")
);
--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."day" (
	"id" text PRIMARY KEY NOT NULL,
	"challengeId" text NOT NULL,
	"dayNumber" integer NOT NULL,
	"localDate" text NOT NULL,
	"windowStartUtc" timestamp with time zone NOT NULL,
	"windowEndUtc" timestamp with time zone NOT NULL,
	"status" "stakefit_rohit"."DayStatus" DEFAULT 'locked' NOT NULL,
	"completedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."lifetime_access" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"dodoPaymentId" text NOT NULL,
	"amountCents" integer,
	"currency" text,
	"purchasedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lifetime_access_userId_unique" UNIQUE("userId"),
	CONSTRAINT "lifetime_access_dodoPaymentId_unique" UNIQUE("dodoPaymentId")
);
--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."lifetime_trial" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"dodoSubscriptionId" text NOT NULL,
	"status" text NOT NULL,
	"trialEndsAt" timestamp with time zone NOT NULL,
	"chargeClaimedAt" timestamp with time zone,
	"dodoPaymentId" text,
	"failureMessage" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lifetime_trial_userId_unique" UNIQUE("userId"),
	CONSTRAINT "lifetime_trial_dodoSubscriptionId_unique" UNIQUE("dodoSubscriptionId")
);
--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."payment_event" (
	"id" text PRIMARY KEY NOT NULL,
	"webhookId" text NOT NULL,
	"eventType" text NOT NULL,
	"payload" jsonb NOT NULL,
	"processedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_event_webhookId_unique" UNIQUE("webhookId")
);
--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."session" (
	"id" text PRIMARY KEY NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"ipAddress" text,
	"userAgent" text,
	"userId" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."stake_charge" (
	"id" text PRIMARY KEY NOT NULL,
	"challengeId" text NOT NULL,
	"dayNumber" integer NOT NULL,
	"amountCents" integer NOT NULL,
	"status" "stakefit_rohit"."StakeChargeStatus" DEFAULT 'claimed' NOT NULL,
	"claimId" text,
	"claimedAt" timestamp with time zone,
	"dodoPaymentId" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"firstAttemptAt" timestamp with time zone,
	"nextAttemptAt" timestamp with time zone,
	"lastDeclineCode" text,
	"lastDeclineMessage" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"emailVerified" boolean DEFAULT false NOT NULL,
	"image" text,
	"dodoCustomerId" text,
	"plan" text,
	"trialEndsAt" timestamp with time zone,
	"planSubscriptionId" text,
	"planEventAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email"),
	CONSTRAINT "user_dodoCustomerId_unique" UNIQUE("dodoCustomerId")
);
--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."user_subscription" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"dodoSubscriptionId" text NOT NULL,
	"status" text NOT NULL,
	"trialEndsAt" timestamp with time zone,
	"currentPeriodEndsAt" timestamp with time zone,
	"endsAt" timestamp with time zone,
	"sourceEventAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_subscription_userId_unique" UNIQUE("userId"),
	CONSTRAINT "user_subscription_dodoSubscriptionId_unique" UNIQUE("dodoSubscriptionId")
);
--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stakefit_rohit"."workout_verification" (
	"id" text PRIMARY KEY NOT NULL,
	"challengeId" text NOT NULL,
	"dayNumber" integer NOT NULL,
	"exercise" text NOT NULL,
	"setsCompleted" integer NOT NULL,
	"totalReps" integer NOT NULL,
	"confidence" numeric(5, 2),
	"durationSeconds" integer NOT NULL,
	"recordedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"note" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP TABLE "stakefit"."account" CASCADE;--> statement-breakpoint
DROP TABLE "stakefit"."challenge" CASCADE;--> statement-breakpoint
DROP TABLE "stakefit"."day" CASCADE;--> statement-breakpoint
DROP TABLE "stakefit"."lifetime_access" CASCADE;--> statement-breakpoint
DROP TABLE "stakefit"."lifetime_trial" CASCADE;--> statement-breakpoint
DROP TABLE "stakefit"."payment_event" CASCADE;--> statement-breakpoint
DROP TABLE "stakefit"."session" CASCADE;--> statement-breakpoint
DROP TABLE "stakefit"."stake_charge" CASCADE;--> statement-breakpoint
DROP TABLE "stakefit"."user" CASCADE;--> statement-breakpoint
DROP TABLE "stakefit"."user_subscription" CASCADE;--> statement-breakpoint
DROP TABLE "stakefit"."verification" CASCADE;--> statement-breakpoint
DROP TABLE "stakefit"."workout_verification" CASCADE;--> statement-breakpoint
ALTER TABLE "stakefit_rohit"."account" ADD CONSTRAINT "account_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "stakefit_rohit"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stakefit_rohit"."challenge" ADD CONSTRAINT "challenge_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "stakefit_rohit"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stakefit_rohit"."day" ADD CONSTRAINT "day_challengeId_challenge_id_fk" FOREIGN KEY ("challengeId") REFERENCES "stakefit_rohit"."challenge"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stakefit_rohit"."lifetime_access" ADD CONSTRAINT "lifetime_access_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "stakefit_rohit"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stakefit_rohit"."lifetime_trial" ADD CONSTRAINT "lifetime_trial_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "stakefit_rohit"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stakefit_rohit"."session" ADD CONSTRAINT "session_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "stakefit_rohit"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stakefit_rohit"."stake_charge" ADD CONSTRAINT "stake_charge_challengeId_challenge_id_fk" FOREIGN KEY ("challengeId") REFERENCES "stakefit_rohit"."challenge"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stakefit_rohit"."user_subscription" ADD CONSTRAINT "user_subscription_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "stakefit_rohit"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stakefit_rohit"."workout_verification" ADD CONSTRAINT "workout_verification_challengeId_challenge_id_fk" FOREIGN KEY ("challengeId") REFERENCES "stakefit_rohit"."challenge"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "stakefit_rohit"."account" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "challenge_userId_idx" ON "stakefit_rohit"."challenge" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "challenge_status_idx" ON "stakefit_rohit"."challenge" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "challenge_one_live_per_user" ON "stakefit_rohit"."challenge" USING btree ("userId") WHERE "stakefit_rohit"."challenge"."status" in ('pending_mandate', 'active');--> statement-breakpoint
CREATE UNIQUE INDEX "day_challenge_day_unique" ON "stakefit_rohit"."day" USING btree ("challengeId","dayNumber");--> statement-breakpoint
CREATE INDEX "day_status_idx" ON "stakefit_rohit"."day" USING btree ("status");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "stakefit_rohit"."session" USING btree ("userId");--> statement-breakpoint
CREATE UNIQUE INDEX "stake_charge_challenge_day_unique" ON "stakefit_rohit"."stake_charge" USING btree ("challengeId","dayNumber");--> statement-breakpoint
CREATE INDEX "stake_charge_status_idx" ON "stakefit_rohit"."stake_charge" USING btree ("status");--> statement-breakpoint
CREATE INDEX "stake_charge_payment_idx" ON "stakefit_rohit"."stake_charge" USING btree ("dodoPaymentId");--> statement-breakpoint
CREATE INDEX "stake_charge_claim_idx" ON "stakefit_rohit"."stake_charge" USING btree ("claimId");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "stakefit_rohit"."verification" USING btree ("identifier");--> statement-breakpoint
CREATE UNIQUE INDEX "workout_verification_challenge_day_unique" ON "stakefit_rohit"."workout_verification" USING btree ("challengeId","dayNumber");--> statement-breakpoint
DROP TYPE "stakefit"."ChallengeState";--> statement-breakpoint
DROP TYPE "stakefit"."CustomGesture";--> statement-breakpoint
DROP TYPE "stakefit"."DayStatus";--> statement-breakpoint
DROP TYPE "stakefit"."ExerciseType";--> statement-breakpoint
DROP TYPE "stakefit"."StakeChargeStatus";--> statement-breakpoint
DROP SCHEMA "stakefit";
