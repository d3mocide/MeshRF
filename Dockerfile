# Base images are pinned by digest; Dependabot proposes digest bumps
# (see .github/dependabot.yml).

# Stage 1: Base (Dependencies). Also the target used by docker-compose.dev.yml.
FROM node:25-alpine@sha256:bdf2cca6fe3dabd014ea60163eca3f0f7015fbd5c7ee1b0e9ccb4ced6eb02ef4 AS base
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

# Stage 2: Builder (Production Build)
FROM base AS builder
COPY . .
RUN npm run build

# Stage 3: Production Runner (nginx stable)
FROM nginx:1.30-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce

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
