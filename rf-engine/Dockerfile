# rf-engine: FastAPI app (uvicorn). Background scans run in a process pool
# inside this container (jobs.py) -- no separate worker or Redis.
#
# Every dependency ships manylinux wheels for amd64 and arm64, so no compiler
# is needed. The rasterio wheel bundles GDAL but expects the system libexpat
# (the manylinux policy excludes it). Base image is pinned by digest; Dependabot
# proposes digest bumps (see .github/dependabot.yml).
FROM python:3.13-slim-trixie@sha256:608ead88b4be5e5f73e861b3fc7cc07076c9565a907051140a252e4d7be36534

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

RUN apt-get update && \
    apt-get install -y --no-install-recommends libexpat1 && \
    rm -rf /var/lib/apt/lists/*

# requirements.txt is a hashed lockfile generated from requirements.in.
COPY requirements.txt .
RUN pip install --require-hashes --only-binary=:all: -r requirements.txt

COPY . .

# /app/cache holds the elevation tile cache. Created here and owned by the
# runtime user so a fresh named volume mounted on it inherits that ownership.
RUN useradd --system --uid 10001 --no-create-home meshrf && \
    mkdir -p /app/cache/tiles && chown -R meshrf /app/cache
USER meshrf

EXPOSE 5001
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "5001"]
