---
name: update-deps
description: Update and re-verify meshRF's pinned dependencies (npm, rf-engine Python lockfiles, Docker base-image digests, GitHub Actions SHAs, the opentopodata fork). Use for dependency bumps, security advisories, Dependabot PRs, or a Python/Node version upgrade.
---

# Update dependencies

Everything is pinned exactly, so updates are always deliberate. Do one
ecosystem per commit.

## npm
1. `npm outdated`. For majors, read the changelog for breaking changes first.
2. `npm install <pkg>@<version>` (`.npmrc` keeps the version exact).
3. `npm run lint && npm test && npm run build`. Vite/Rolldown fails the build
   on missing exports, which catches renamed APIs.
4. `npm audit --omit=dev` must be clean at high severity. Before adding an
   override for a transitive advisory, check whether the vulnerable package
   is actually used (an unused direct dependency is often the cause).

## Python (rf-engine)
1. Edit `requirements.in` / `requirements-dev.in` only if a direct dependency
   changes.
2. Re-lock:
   ```sh
   cd rf-engine
   uv pip compile requirements.in --python-version 3.13 --generate-hashes --upgrade -o requirements.txt
   uv pip compile requirements-dev.in --python-version 3.13 --generate-hashes --upgrade -o requirements-dev.txt
   ```
3. `uv pip sync requirements-dev.txt && pytest tests/ -W error::DeprecationWarning`
4. `pip-audit -r requirements.txt --require-hashes --disable-pip`
5. For numpy/scipy majors, compare physics output before and after on the
   same inputs (old image vs new). Identical or explainable differences only.

Changing the Python version: update `rf-engine/Dockerfile` (tag and digest)
and `python-version` in `.github/workflows/ci.yml` together, and pass the
new `--python-version` when re-locking.

## Docker images
Pin as `image:tag@sha256:<digest>`. Get the digest with
`docker pull <image:tag> && docker inspect --format '{{index .RepoDigests 0}}' <image:tag>`.

## GitHub Actions
Pin to the full commit SHA of a release tag with `# vX.Y.Z` after it:
`gh api repos/<owner>/<action>/commits/<tag> --jq .sha`.

## opentopodata fork
Work inside `opentopodata/` on a branch, follow `opentopodata/FORK.md`, run
`make test` (all tests must pass), and push to `d3mocide/opentopodata`. Then
commit the new submodule pointer in meshRF. Elevation is the foundation of
every result, so when rasterio, GDAL or numpy change, compare sampled
elevations against the previous image.
