# ENJAZ FORCE — production image (multi-stage)
# Build:  docker build -t enjaz-force .
# Run:    docker run --rm -p 3000:3000 -e SESSION_SECRET=<32+ random chars> \
#           -e PUBLIC_BASE_URL=https://your-domain.example \
#           -v enjaz-data:/app/data enjaz-force
# Without a strong SESSION_SECRET the container refuses to boot (by design).

FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist ./dist
COPY public ./public
RUN mkdir -p data && chown -R node:node /app/data
USER node
EXPOSE 3000
VOLUME ["/app/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "dist/server.js"]
