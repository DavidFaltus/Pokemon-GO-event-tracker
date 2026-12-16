# Build stage
FROM node:22.24.0-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Production dependencies stage
FROM node:22.24.0-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS prod-deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Production stage (strip npm/yarn/corepack so bundled package-manager CVEs are excluded)
FROM node:22.24.0-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400
WORKDIR /app

RUN apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules/npm \
            /usr/local/lib/node_modules/corepack \
            /usr/local/bin/npm \
            /usr/local/bin/npx \
            /usr/local/bin/corepack \
            /opt/yarn* \
  && addgroup -g 1001 -S appgroup \
  && adduser -S appuser -u 1001 -G appgroup

COPY --from=prod-deps --chown=appuser:appgroup /app/package.json ./package.json
COPY --from=prod-deps --chown=appuser:appgroup /app/node_modules ./node_modules
COPY --from=builder --chown=appuser:appgroup /app/dist ./dist
COPY --from=builder --chown=appuser:appgroup /app/app.html ./dist/app.html
COPY --from=builder --chown=appuser:appgroup /app/data ./data

# Ensure cache directory exists and set ownership for appuser
RUN mkdir -p /app/.cache && chown -R appuser:appgroup /app/.cache

# Switch to non-root user
USER appuser

ENV NODE_ENV=production
ENV USE_GCS=true
ENV PORT=8080
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:8080/api/health || exit 1

CMD ["node", "dist/index.js"]
