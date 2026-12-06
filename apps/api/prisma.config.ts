import { defineConfig, env } from 'prisma/config';

// Load apps/api/.env for the Prisma CLI (migrate, generate).
try {
  process.loadEnvFile();
} catch {
  // no .env file: variables come from the environment
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DATABASE_URL') },
});
