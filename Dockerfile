# Base images are pinned by digest; Dependabot proposes digest bumps
# (see .github/dependabot.yml).

# Stage 1: Base (Dependencies). Also the target used by docker-compose.dev.yml.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS base
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

# Stage 2: Builder (Production Build)
FROM base AS builder
COPY . .
RUN npm run build

# Stage 3: Production Runner (nginx stable)
FROM nginx:1.31-alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8

# Copy build artifacts to Nginx html directory
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy custom Nginx config as a template. The entrypoint renders it to
# conf.d/default.conf so CARTO_API_KEY can be supplied at container start
# rather than baked into the published image.
COPY nginx.conf /etc/nginx/templates/default.conf.template

# Copy Entrypoint Script
COPY docker-entrypoint.sh /
RUN chmod +x /docker-entrypoint.sh

# Expose HTTP port
EXPOSE 80

# Start Nginx via Entrypoint
ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
