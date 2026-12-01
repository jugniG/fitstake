# StakeFit

**Put money on your own consistency.** Do your workout in front of the camera every day. Miss a
day, and your card is charged the stake you chose.

Built for **[Toggle Wars: The Flagsmith Experimentation Hackathon](https://www.wemakedevs.org/hackathons/flagsmith/)**,
Track 01 "Test Something Real".

- Live app: [stakefit.live](https://stakefit.live)
- Experiment details: [EXPERIMENTS.md](./EXPERIMENTS.md)
- Demo video script: [DEMO_SCRIPT.md](./DEMO_SCRIPT.md)

## Why I built it

I kept procrastinating on working out. I'd plan to do it, and then just not. Nothing was pushing
me and nobody was checking. Once my own money was on the line, I started showing up every day.

That raised the question this project tests: **if it works for me, will other people pay for it?
Or will a paywall just make them leave?**

## The experiment

The obvious metric gives the wrong answer here. Removing friction gets more sign-ups, but a fitness
app only works if people actually work out. So each experiment is measured on two metrics: an
early, easy one, and the one the product actually promises.

| Flag (multivariate) | Control | Variations | Split | Early metric | Proof metric |
| --- | --- | --- | --- | --- | --- |
| `paywall_enabled` | `on`: setup → paywall → card | `no_paywall` = `off`: setup → card | 50/50 | `challenge_created` | `first_workout_done` |
| `default_stake` (remote config) | `10` | `stake_5` = `5`, `stake_20` = `20` | 34/33/33 | `setup_completed` | `first_workout_done` |

**Hypotheses**

1. Removing the paywall raises `challenge_created`, but keeping it raises `first_workout_done`:
   people who paid show up.
2. A $5 default raises `setup_completed`, but a $20 default raises `first_workout_done`: a missed
   day has to hurt.

**How it's wired**

- **Exposure** is recorded with `getExperimentFlag` when the setup screens load, because that's
  where the two versions actually differ. Not at login, where nothing differs yet.
- **Metrics are real events from real actions:** finishing setup, a challenge going live, and the
  first workout the camera verified.
- **Safe fallback:** if Flagsmith is unset, slow (2.5 s timeout) or down, the app keeps today's
  behaviour, paywall on and a $10 stake. An experiment can never break onboarding.
- **Late-night segment:** a transient `is_late_night` trait, sent from the user's local time,
  feeds a `late_night` segment. Its `default_stake = 5` override is added only when rolling out the
  winner. During the test it would pull those users out of their assigned variation.
- **Shipping the winner** needs no deploy: end the experiment and set the winning value as the
  flag's value.

All Flagsmith code is in `src/lib/flagsmith.server.ts` (the only client, server-side) and
`src/lib/experiments.ts` (flag, event and trait names, value parsing, fallbacks; unit-tested).

### Simulated traffic

It's a four-day hackathon, so traffic is simulated, as the rules allow. `scripts/simulate-traffic.ts`
creates identities, asks Flagsmith for each one's variations, records the exposures, and sends
events at conversion rates set in the script (`DEFAULT_RATES`, or your own JSON via `--rates=`).
Change the rates and rerun to test a different story.

```bash
npm run simulate -- --dry-run --users=1000 --seed=7   # preview the numbers, no network
npm run simulate -- --users=1000 --seed=7             # real exposures + events to Flagsmith
```

The rates are my assumptions, not observed user data. The point the experiment demonstrates is
the method: measuring the metric the product promises can reverse the decision an easy metric
suggests.

## How the app works

1. **Set up a challenge** in four steps: number of days, daily stake, exercises, start day.
2. **Pick a plan:** a 3-day free trial with no card, then $2/week or $9.99 once for lifetime.
3. **Authorize your stake** once through [Dodo Payments](https://dodopayments.com). Nothing is
   charged upfront.
4. **Work out on camera every day.** Reps are counted in the browser with MediaPipe.
5. **Miss a day** and a daily job charges that day's stake. A day is charged at most once, and a
   challenge never costs more than days × stake.

### What's verified vs. trusted

Rep counting runs in the browser, because computer vision can't run on serverless functions. The
browser proposes a completion and the server validates it: the day must be open (server time plus
the user's pinned timezone), sets and reps must match the target, and the session must last a
plausible time. The counter only uses landmarks that are inside the frame and clearly visible,
requires the head and the right body orientation (a plank for push-ups, standing for squats, lying
down for leg raises), waits for a real start position, requires both sides of the body to agree,
and drops a rep in progress if the body leaves the frame for more than a second.

## Stack

- **Framework:** TanStack Start (React 19, Vite, Nitro), TanStack Router, Tailwind CSS v4
- **Experiments:** Flagsmith (multivariate flags, experiments, metrics, segments)
- **Auth:** Better Auth, Google OAuth and email magic link
- **Payments:** Dodo Payments: hosted checkouts and on-demand mandates for missed-day charges
- **Vision:** `@mediapipe/tasks-vision` in the browser
- **DB:** Postgres with Drizzle ORM
- **Hosting:** Vercel, with a daily Vercel Cron job for missed-day charges

## Run it locally

1. `npm install`
2. Copy `.env.example` to `.env` and fill it in. For the experiments you need
   `FLAGSMITH_ENVIRONMENT_KEY`; the app falls back to paywall on and a $10 stake without it.
3. `npm run db:migrate`
4. `npm run dev`

Camera capture needs `localhost` or HTTPS. The one-time Flagsmith setup (flags, metrics,
experiments, segment) is in [EXPERIMENTS.md](./EXPERIMENTS.md).

```bash
npm test            # Vitest: access rules, ledger, experiments, vision
npm run lint        # ESLint
npx tsc --noEmit    # typecheck
```

## Project layout

```
src/
  lib/flagsmith.server.ts   Flagsmith client: exposures, events, fallbacks
  lib/experiments.ts        flag, event and trait names and value parsing (tested)
  lib/vision/               MediaPipe rep counter and exercises (tested)
  lib/challenge/            day windows and missed-day charge rules (tested)
  lib/access.ts             plan and access rules (tested)
  lib/dodo/                 Dodo client, checkouts, charges
  lib/server/               server functions: challenges, access, webhook handler
  routes/                   pages, plus /api/webhooks/dodo and /api/cron/charge-missed
scripts/simulate-traffic.ts simulated users for the experiments
```
