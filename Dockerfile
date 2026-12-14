# ---- weather-currency-api ----
FROM node:26-alpine

ENV NODE_ENV=production
WORKDIR /app

# Production dependencies only (package files first for better layer caching)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src

# Never run as root inside the container
USER node

EXPOSE 3002

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3002) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
