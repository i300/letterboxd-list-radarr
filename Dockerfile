FROM docker.io/library/node:24-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json types.d.ts index.ts ./
COPY lib ./lib
RUN npm run build && npm prune --omit=dev --ignore-scripts
# Files keep the permissions of the checkout, which may not be world-readable.
RUN chmod -R a+rX dist node_modules package.json

# Only node itself, without npm, yarn or a compiler.
FROM docker.io/library/alpine:3.23

RUN apk add --no-cache nodejs
# For an optional volume to keep the cache in. New volumes take over these
# permissions, which makes them writable no matter which user we're running as.
RUN mkdir -m 1777 /data
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

# Everything above is owned by root, so the app can't modify its own code.
# A numeric id allows runtimes to verify that it's not root. Any other works, too.
USER 10001:10001
# Limit memory in node itself, as rootless setups often can't enforce container limits.
ENV NODE_ENV=production PORT=5000 NODE_OPTIONS=--max-old-space-size=256
EXPOSE 5000
CMD ["node", "dist/index.js"]
