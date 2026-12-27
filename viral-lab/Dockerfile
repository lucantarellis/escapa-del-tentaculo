# syntax=docker/dockerfile:1
# Dos imágenes desde el mismo archivo:
#   web    → la aplicación (docker build --target web)
#   worker → análisis, optimizador, inteligencia y migraciones (docker build --target worker)
ARG NODE_IMAGE=node:22-bookworm-slim

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
# La Content-Security-Policy se fija al compilar: con almacenamiento S3 hay que pasar su origen acá.
ARG S3_PUBLIC_ORIGIN=""
ENV S3_PUBLIC_ORIGIN=$S3_PUBLIC_ORIGIN NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN npm run build

FROM ${NODE_IMAGE} AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 STORAGE_LOCAL_DIR=/data/storage
RUN mkdir -p /data/storage && chown -R node:node /data
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]

FROM ${NODE_IMAGE} AS worker
WORKDIR /app
ENV NODE_ENV=production STORAGE_LOCAL_DIR=/data/storage
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/* && mkdir -p /data/storage && chown -R node:node /data
COPY package.json package-lock.json ./
# Sin scripts de instalación: ninguna dependencia de ejecución los necesita, y drizzle-kit (que npm arrastra
# como par opcional de Better Auth) falla al correr el suyo sin las dependencias de desarrollo.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY tsconfig.json ./
COPY drizzle ./drizzle
COPY scripts ./scripts
COPY src ./src
USER node
# Sin npm de por medio: la señal de cierre llega al proceso y termina el trabajo en curso antes de salir.
CMD ["node", "--import", "tsx", "src/worker/index.ts"]
