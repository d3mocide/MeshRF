# rf-engine: FastAPI app (uvicorn) and Celery worker share this image.
#
# Every dependency ships manylinux wheels for amd64 and arm64, so no compiler
# or system libraries are needed. Base image is pinned by digest; Dependabot
# proposes digest bumps (see .github/dependabot.yml).
FROM python:3.13-slim-trixie@sha256:608ead88b4be5e5f73e861b3fc7cc07076c9565a907051140a252e4d7be36534

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# requirements.txt is a hashed lockfile generated from requirements.in.
COPY requirements.txt .
RUN pip install --require-hashes --only-binary=:all: -r requirements.txt

COPY . .

RUN useradd --system --uid 10001 --no-create-home meshrf
USER meshrf

EXPOSE 5001
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "5001"]
