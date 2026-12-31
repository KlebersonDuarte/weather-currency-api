# ---- weather-currency-api ----
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33

ENV NODE_ENV=production
WORKDIR /app

# Patch OS packages shipped in the base image (busybox / ssl_client advisories)
RUN apk --no-cache upgrade

# Production dependencies only (package files first for better layer caching)
COPY package.json package-lock.json ./
# Install, then drop npm and its bundled tooling: the runtime only needs `node`,
# so removing npm shrinks the image and clears its vendored CVEs.
RUN npm ci --omit=dev \
  && npm cache clean --force \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

COPY src ./src

# Never run as root inside the container
USER node

EXPOSE 3002

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3002) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
