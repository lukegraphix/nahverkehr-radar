# API, Worker und gebaute Web-App aus einer Codebasis.
FROM node:24-bookworm-slim AS build
WORKDIR /app
# Revision für den Quellcode-Link der App (optional; ohne Angabe verlinkt die App den Release-Tag v<version>)
ARG SOURCE_COMMIT=""
ARG RADAR_REVISION=""
COPY --chmod=644 package.json package-lock.json tsconfig.base.json ./
COPY --chmod=755 packages packages
COPY --chmod=755 apps apps
RUN chmod -R a+rX /app && npm ci --no-audit --no-fund && npm run build:web && npm prune --omit=dev --no-audit --no-fund \
 && npm install --no-save --no-audit --no-fund tsx@4.23.15

FROM node:24-bookworm-slim
ENV NODE_ENV=production API_PORT=3000 API_HOST=0.0.0.0 WEB_DIST=/app/apps/web/dist
WORKDIR /app
COPY --from=build /app /app
COPY --chmod=755 db/migrations /app/db/migrations
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/api/status').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node_modules/.bin/tsx", "apps/api/src/server.ts"]
