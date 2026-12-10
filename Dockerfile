# ==========================================
# STAGE 1 — BASE IMAGE
# ==========================================

FROM node:26.12.1-bookworm-slim AS base

WORKDIR /app

ENV PNPM_HOME="/pnpm"

ENV PATH="${PNPM_HOME}:${PATH}"

ENV NEXT_TELEMETRY_DISABLED=1

RUN npm install --global pnpm@12.26.0


# ==========================================
# STAGE 2 — DEPENDENCY INSTALLATION
# ==========================================

FROM base AS dependencies

COPY package.json ./

COPY pnpm-lock.yaml ./

COPY pnpm-workspace.yaml ./

COPY patches ./patches

RUN pnpm install --frozen-lockfile


# ==========================================
# STAGE 3 — NEXT.JS BUILD
# ==========================================

FROM base AS builder

WORKDIR /app

COPY --from=dependencies /app/node_modules ./node_modules

COPY . .


# PUBLIC BUILD-TIME CONFIGURATION

ARG NEXT_PUBLIC_CARTO_API_KEY=""

ARG NEXT_PUBLIC_ENABLE_PERF_MONITOR=false

ARG NEXT_PUBLIC_ENABLE_CPU_PROFILER=false


ENV NEXT_PUBLIC_CARTO_API_KEY=${NEXT_PUBLIC_CARTO_API_KEY}

ENV NEXT_PUBLIC_ENABLE_PERF_MONITOR=${NEXT_PUBLIC_ENABLE_PERF_MONITOR}

ENV NEXT_PUBLIC_ENABLE_CPU_PROFILER=${NEXT_PUBLIC_ENABLE_CPU_PROFILER}


# Redis configuration is required during module evaluation.
# This is a placeholder address, not a production credential.

ENV REDIS_URL=redis://redis:6379


# GENERATE PRODUCTION BUILD

RUN pnpm build


# ==========================================
# STAGE 4 — PRODUCTION RUNTIME
# ==========================================

FROM node:26.12.1-bookworm-slim AS runner

WORKDIR /app


# RUNTIME ENVIRONMENT

ENV NODE_ENV=production

ENV NEXT_TELEMETRY_DISABLED=1

ENV HOSTNAME=0.0.0.0

ENV PORT=3000


# COPY PUBLIC ASSETS

COPY --from=builder --chown=node:node \
    /app/public ./public


# COPY NEXT.JS STANDALONE SERVER

COPY --from=builder --chown=node:node \
    /app/.next/standalone ./


# COPY COMPILED STATIC ASSETS

COPY --from=builder --chown=node:node \
    /app/.next/static ./.next/static


# ENSURE APPLICATION CACHE IS WRITABLE

RUN mkdir -p /app/.next/cache \
    && chown -R node:node /app/.next


# RUN AS NON-ROOT USER

USER node


# EXPOSE APPLICATION PORT

EXPOSE 3000


# START PRODUCTION SERVER

CMD ["node", "server.js"]