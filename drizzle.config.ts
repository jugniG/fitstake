import { defineConfig } from 'drizzle-kit'

// Several projects (and teammates) share one Postgres database, each in its own schema chosen
// by `?schema=` in DATABASE_URL. drizzle-kit writes the schema name into every migration and
// snapshot, and keeps one migration history per table. So each schema gets its own migrations
// folder and its own history table; otherwise switching the schema name generates a migration
// that drops the other schema's tables, and one project's migrations count as applied for all.
const schema = new URL(process.env.DATABASE_URL!).searchParams.get('schema') || 'public'
// `stakefit` keeps the original folder and history table so its applied migrations still match.
const isMain = schema === 'stakefit'

export default defineConfig({
  schema: './src/db/schema.ts',
  out: isMain ? './drizzle' : `./drizzle-${schema}`,
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  migrations: {
    schema: 'drizzle',
    table: isMain ? '__drizzle_migrations' : `__drizzle_migrations_${schema}`,
  },
  verbose: true,
  strict: true,
})
