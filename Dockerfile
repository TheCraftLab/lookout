# Image Docker de Lookout (PC : amd64, Raspberry Pi 64 bits : arm64).
# GitHub la construit et la publie toute seule (voir .github/workflows/docker.yml).

# Étape 1 : on construit l'appli (Vite) et le serveur (TypeScript).
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci
COPY . .
RUN npm run build && cd server && npm run build

# Étape 2 : une image légère qui ne contient que le nécessaire.
FROM node:22-slim
ARG LOOKOUT_VERSION=""
# Commit construit (affiché dans le bandeau du mode démo).
ARG LOOKOUT_COMMIT=""
# Canal de l'image : « edge » pour la bêta (chaque push sur main), « preview » pour
# l'aperçu d'une PR (image :pr-N), « stable » pour une release.
# Le mode démo (LOOKOUT_DEMO=1) n'est possible que sur edge et preview.
ARG LOOKOUT_CHANNEL=stable
LABEL org.opencontainers.image.title="Lookout" \
      org.opencontainers.image.description="A distraction-free writing app with story-world cards, self-hosted." \
      org.opencontainers.image.licenses="AGPL-3.0-or-later" \
      org.opencontainers.image.source="https://github.com/TheCraftLab/lookout"
WORKDIR /app/server
ENV NODE_ENV=production PORT=8090 DATA_DIR=/data STATIC_DIR=/app/dist LOOKOUT_VERSION=${LOOKOUT_VERSION} LOOKOUT_COMMIT=${LOOKOUT_COMMIT}
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/server/dist ./dist
COPY --from=build /app/dist /app/dist
# Écrit dans un fichier (et non une variable) : on ne peut pas le changer au lancement.
RUN echo "$LOOKOUT_CHANNEL" > /app/server/CHANNEL
# Les données (base SQLite + sauvegardes) vivent hors de l'image.
RUN mkdir -p /data && chown node:node /data
# Commande de secours : docker exec lookout lookout-reset <identifiant>
RUN printf '#!/bin/sh\nexec node --disable-warning=ExperimentalWarning /app/server/dist/reset.js "$@"\n' > /usr/local/bin/lookout-reset \
 && chmod +x /usr/local/bin/lookout-reset
VOLUME /data
USER node
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8090)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "dist/index.js"]
