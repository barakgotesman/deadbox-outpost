# Deadbox Outpost cloud room server. Provider-neutral: Railway, Fly.io or any container host.
# Configure it with environment variables (see .env.example); the platform injects PORT.

# Build: bundle server/cloud.ts (and the shared rules it uses) into one file.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig*.json ./
COPY shared ./shared
COPY server ./server
RUN npm run build:cloud

# Run: only the bundle and its one runtime dependency (ws).
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=build /app/node_modules/ws ./node_modules/ws
COPY --from=build /app/dist-server/rooms.mjs ./rooms.mjs
RUN echo '{"type":"module"}' > package.json
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" || exit 1
CMD ["node", "rooms.mjs"]
