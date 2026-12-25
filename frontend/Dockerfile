# ── Stage 1: Build ─────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app

# Copy package files first (layer caching)
COPY package.json package-lock.json ./

# Install dependencies
RUN npm ci

# Copy source
COPY . .

# Build for production
# Vite embeds this value at build time.
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ARG VITE_SENTRY_DSN=""
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
RUN npm run build && find dist -name "*.map" -delete

# ── Stage 2: Serve with Nginx (non-root) ────────────
FROM nginx:alpine AS runtime

# Copy built files and nginx config
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Keep static content root-owned and put runtime state on the temporary mount.
RUN sed -i -e '/^user /d' -e 's|/var/run/nginx.pid|/tmp/nginx.pid|' /etc/nginx/nginx.conf
ENTRYPOINT ["nginx"]
USER nginx

# Expose non-privileged port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=5s \
  --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/health || exit 1

CMD ["-g", "daemon off;"]
