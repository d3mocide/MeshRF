# rf-engine: FastAPI app (uvicorn). Background scans run in a process pool
# inside this container (jobs.py) -- no separate worker or Redis.
#
# Build context is the repository root (it needs libmeshrf/vendor/itm):
#   docker build -f rf-engine/Dockerfile .
# rf-engine/Dockerfile.dockerignore limits what is sent.
#
# Python dependencies ship manylinux wheels for amd64 and arm64. The rasterio
# wheel bundles GDAL but expects the system libexpat (the manylinux policy
# excludes it). Base images are pinned by digest; Dependabot proposes digest
# bumps (see .github/dependabot.yml).

# --- NTIA ITM as a shared library (same sources as the WASM engine) ---
FROM python:3.13-slim-trixie@sha256:608ead88b4be5e5f73e861b3fc7cc07076c9565a907051140a252e4d7be36534 AS itm
RUN apt-get update && \
    apt-get install -y --no-install-recommends g++ && \
    rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY libmeshrf/vendor/itm/include libmeshrf/vendor/itm/include
COPY libmeshrf/vendor/itm/src libmeshrf/vendor/itm/src
COPY rf-engine/native/itm_ray.cpp rf-engine/native/
COPY scripts/build-itm-native.sh scripts/
RUN scripts/build-itm-native.sh /opt/meshrf/libitm.so

# --- runtime ---
FROM python:3.13-slim-trixie@sha256:608ead88b4be5e5f73e861b3fc7cc07076c9565a907051140a252e4d7be36534

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# libexpat1: rasterio's GDAL. libstdc++6 (already in the base image): libitm.
RUN apt-get update && \
    apt-get install -y --no-install-recommends libexpat1 && \
    rm -rf /var/lib/apt/lists/*

# requirements.txt is a hashed lockfile generated from requirements.in.
COPY rf-engine/requirements.txt .
RUN pip install --require-hashes --only-binary=:all: -r requirements.txt

# Outside /app so the dev compose file's source bind mount doesn't hide it.
COPY --from=itm /opt/meshrf/libitm.so /opt/meshrf/libitm.so
COPY rf-engine/ .

# Runs unprivileged; elevation data is mounted read-only at /data.
RUN useradd --system --uid 10001 --no-create-home meshrf
USER meshrf

EXPOSE 5001
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "5001"]
