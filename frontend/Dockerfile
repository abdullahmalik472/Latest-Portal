# ---------- dependencies ----------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
# Needed by the postinstall script (Windows-only next/font fix; a no-op change on Linux).
COPY scripts/patch-next-font.mjs ./scripts/
RUN npm ci --no-audit --no-fund

# ---------- build ----------
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Where the Next.js server proxies /api/* (Docker service names). Baked in at build time.
ARG MYSQL_API_URL=http://mysql-app:4001
ARG SUPABASE_API_URL=http://supabase-app:4002
ENV MYSQL_API_URL=$MYSQL_API_URL \
    SUPABASE_API_URL=$SUPABASE_API_URL \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---------- runtime ----------
FROM node:22-alpine AS runtime
WORKDIR /app
# Server Components / Server Actions call the backends directly at runtime (lib/server/backend.js).
ARG MYSQL_API_URL=http://mysql-app:4001
ARG SUPABASE_API_URL=http://supabase-app:4002
ENV NODE_ENV=production \
    MYSQL_API_URL=$MYSQL_API_URL \
    SUPABASE_API_URL=$SUPABASE_API_URL \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# DEP0060: harmless deprecation from Next 14's internal proxy.
CMD ["node", "--disable-warning=DEP0060", "server.js"]
