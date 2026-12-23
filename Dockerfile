FROM node:22.22.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/package-lock.json ./client/
RUN npm ci --no-audit && npm ci --prefix client --no-audit
COPY client/ ./client/
RUN GENERATE_SOURCEMAP=false npm run build --prefix client && npm prune --omit=dev --ignore-scripts

FROM node:22.22.0-bookworm-slim
WORKDIR /app
ARG REVISION
RUN echo "$REVISION" | grep -Eq '^[0-9a-f]{40}$' && mkdir /uploads && chown node:node /uploads
LABEL org.opencontainers.image.revision=$REVISION
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/client/build ./client/build
COPY package.json ./
COPY server/ ./server/
RUN rm -rf server/__tests__ server/scripts/seed.js
ENV NODE_ENV=production SERVE_STOREFRONT=true STOREFRONT_CSP_MODE=enforce CUSTOM_ORDER_UPLOAD_DIR=/uploads PORT=5000
USER node
CMD ["node","server/index.js"]
