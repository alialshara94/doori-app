# One image: the NestJS API also serves the built web app (see docs in README, "الرفع على Railway").
FROM node:24-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma
COPY apps/web/package.json apps/web/
# The api's postinstall runs "prisma generate", which only needs a syntactically valid URL.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
RUN pnpm install --frozen-lockfile
COPY brand brand
COPY apps/api apps/api
COPY apps/web apps/web
RUN pnpm --filter api build && pnpm --filter web build

FROM base
ENV NODE_ENV=production
ENV WEB_DIST=/app/apps/web/dist
COPY --from=build /app /app
WORKDIR /app/apps/api
# Apply database migrations, then start. node runs directly so it receives stop signals.
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
