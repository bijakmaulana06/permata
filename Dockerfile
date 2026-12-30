# Satu image untuk web, migrasi, dan penjadwal pengingat.
# Tidak memuat rahasia. Akun Developer dan isian layanan ditambahkan `docker/Dockerfile.pribadi`.
FROM node:24-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# Cache dan percobaan ulang membuat pemasangan tahan terhadap jaringan yang terputus.
ENV npm_config_fetch_retries=6 npm_config_fetch_timeout=600000
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund --maxsockets=8

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Alamat kosong: klien database dibuat saat build, tetapi tidak pernah tersambung.
RUN npx prisma generate && DATABASE_URL=postgresql://build@127.0.0.1:1/build npm run build
RUN npx esbuild prisma/seed.ts scripts/create-account.mts --bundle --platform=node --format=esm --target=node24 \
    --entry-names=[name] --outdir=/setup --out-extension:.js=.mjs \
    --banner:js="import{createRequire as __r}from'node:module';const require=__r(import.meta.url);"

# Hanya Prisma CLI, untuk menjalankan migrasi.
FROM deps AS migrator
WORKDIR /setup
RUN --mount=type=cache,target=/root/.npm version="$(node -p "require('/app/node_modules/prisma/package.json').version")" \
    && npm init -y >/dev/null && npm install --no-audit --no-fund "prisma@$version" dotenv
COPY prisma/schema.prisma ./prisma/schema.prisma
COPY prisma/migrations ./prisma/migrations
COPY prisma.config.ts ./

FROM node:24-bookworm-slim AS app
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=migrator --chown=node:node /setup ./setup
COPY --from=build --chown=node:node /setup/*.mjs ./setup/
COPY --chown=node:node scripts/cron.mjs scripts/start.mjs ./scripts/
USER node
EXPOSE 3000
CMD ["node", "scripts/start.mjs"]
