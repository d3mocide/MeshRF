#!/bin/sh
set -eu

# The production image is prebuilt, so Vite has already run by the time this
# container starts: a VITE_-prefixed variable set in docker-compose.yml can
# never reach the bundle. Anything an operator needs to change at deploy time
# is therefore written into window._env_ here and read back by
# src/utils/runtimeConfig.js.

# UI defaults
: "${DEFAULT_MAP_STYLE:=dark_green}"
: "${DEFAULT_UNITS:=imperial}"

# Initial map view. VITE_MAP_LAT / VITE_MAP_LNG are accepted as deprecated
# aliases so existing docker-compose.yml files keep working.
: "${MAP_LAT:=${VITE_MAP_LAT:-45.5152}}"
: "${MAP_LNG:=${VITE_MAP_LNG:--122.6784}}"
: "${MAP_ZOOM:=${VITE_MAP_ZOOM:-13}}"

# Recreate config file
#
# Only non-sensitive settings belong here -- this file is served to every
# visitor. CARTO_API_KEY is deliberately absent; it is injected server-side by
# the /basemaps proxy below.
CONFIG_FILE=/usr/share/nginx/html/env-config.js
rm -f "$CONFIG_FILE"

{
    echo "window._env_ = {"
    echo "  DEFAULT_MAP_STYLE: \"${DEFAULT_MAP_STYLE}\","
    echo "  DEFAULT_UNITS: \"${DEFAULT_UNITS}\","
    echo "  MAP_LAT: \"${MAP_LAT}\","
    echo "  MAP_LNG: \"${MAP_LNG}\","
    echo "  MAP_ZOOM: \"${MAP_ZOOM}\","
    echo "};"
} > "$CONFIG_FILE"

# Render the Nginx config.
#
# CARTO watermarks unauthenticated raster tiles, so the /basemaps proxy appends
# an API key on the way out. Keeping the key in the Nginx config (root-owned,
# never served) rather than in env-config.js is what stops it from being
# scraped out of the page by anyone who loads the app.
: "${CARTO_API_KEY:=}"
if [ -n "$CARTO_API_KEY" ]; then
    CARTO_TILE_QUERY="?key=${CARTO_API_KEY}"
else
    echo "meshRF: CARTO_API_KEY is not set -- CARTO basemaps will render with an" >&2
    echo "        'API KEY REQUIRED' watermark. Request a free key at"           >&2
    echo "        https://carto.com/basemaps/apikey/ or switch DEFAULT_MAP_STYLE" >&2
    echo "        to topo / topo_dark / satellite, which need no key."           >&2
    CARTO_TILE_QUERY=""
fi

# Belt-and-braces: Nginx creates its own proxy_cache_path directory at startup.
# Tolerate failure so a hardened deployment running as a non-root `user:` does
# not crash-loop here.
mkdir -p /var/cache/nginx/basemaps 2>/dev/null || true

# Backend location. Defaults to the compose service name; override when the
# rf-engine container is named differently (e.g. Unraid). It is substituted
# into the nginx config, so accept only scheme://host[:port].
: "${RF_ENGINE_URL:=http://rf-engine:5001}"
if ! printf '%s' "$RF_ENGINE_URL" | grep -Eq '^https?://[A-Za-z0-9._-]+(:[0-9]{1,5})?$'; then
    echo "meshRF: RF_ENGINE_URL must look like http://host:port (got '$RF_ENGINE_URL')." >&2
    exit 1
fi

# DNS resolver for nginx's per-request upstream lookups: the container's own
# nameserver (Docker's embedded DNS on user-defined networks, the host's on the
# default bridge). IPv6 addresses need brackets in nginx syntax.
if [ -z "${NGINX_RESOLVER:-}" ]; then
    NGINX_RESOLVER=$(awk '/^nameserver/ { print $2; exit }' /etc/resolv.conf 2>/dev/null)
    : "${NGINX_RESOLVER:=127.0.0.11}"
    case "$NGINX_RESOLVER" in *:*) NGINX_RESOLVER="[$NGINX_RESOLVER]" ;; esac
fi
if ! printf '%s' "$NGINX_RESOLVER" | grep -Eq '^[][A-Za-z0-9.:_ -]+$'; then
    echo "meshRF: invalid NGINX_RESOLVER '$NGINX_RESOLVER'." >&2
    exit 1
fi

# Substitute with sed rather than envsubst: sed is part of busybox and so is
# guaranteed present, whereas envsubst comes from gettext and is not something
# we can rely on being installed in the base image. A missing binary here would
# crash-loop the container on every start.
#
# Escape the characters sed treats specially in a replacement -- a backslash, an
# `&` (which would expand to the whole match), and the `|` delimiter -- so that
# an API key containing any of them still renders correctly.
sed_escape() { printf '%s' "$1" | sed -e 's/[\\&|]/\\&/g'; }
sed -e 's|${CARTO_TILE_QUERY}|'"$(sed_escape "$CARTO_TILE_QUERY")"'|g' \
    -e 's|${NGINX_RESOLVER}|'"$(sed_escape "$NGINX_RESOLVER")"'|g' \
    -e 's|${RF_ENGINE_URL}|'"$(sed_escape "$RF_ENGINE_URL")"'|g' \
    < /etc/nginx/templates/default.conf.template \
    > /etc/nginx/conf.d/default.conf
chmod 600 /etc/nginx/conf.d/default.conf

# Execute the passed command (nginx)
exec "$@"
