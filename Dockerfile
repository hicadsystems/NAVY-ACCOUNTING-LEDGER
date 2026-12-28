FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tailwind.config.js ./
COPY public ./public
RUN npm run css:build && npm prune --omit=dev

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
# printouts are made by Chromium; the nightly backup and its restore use the database's dump and client programs
RUN apk add --no-cache chromium ttf-liberation mariadb-client mariadb-connector-c
ENV PDF_CHROMIUM_PATH=/usr/bin/chromium

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/public ./public
COPY package.json migrate.js ./
COPY src ./src
# the scripts run by hand or by cron: admin:create, admin:unlock, key:generate, the daily jobs, backup and restore
COPY scripts ./scripts
# the User Guide's chapters and pictures
COPY docs/manual ./docs/manual
RUN mkdir -p storage/uploads/documents storage/keys storage/backups \
  && chown -R node:node /app

USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
