# AGENTS.md

Instructions for AI coding agents (Claude Code, Gemini, Codex, Cursor, etc.)
working on meshRF. `CLAUDE.md` and `GEMINI.md` import this file. Keep it the
single source of truth and keep it short: write down only what an agent can't
easily learn from the code.

## What this is

meshRF is an RF propagation and link-planning tool for LoRa mesh networks
(Meshtastic, Reticulum). People use its numbers to decide where to put
hardware on hilltops, so **accuracy matters more than features**. A plausible
wrong number is worse than an error message.

| Part | Path | Stack |
| --- | --- | --- |
| Frontend | `src/` | React 19, Leaflet, deck.gl, Vite 8, Vitest |
| Client-side models | `src/utils/math/` | FSPL, Hata/COST 231, Bullington, Fresnel, LoRa sensitivity |
| WASM engine | `libmeshrf/` → `public/meshrf.wasm` | C++17 (NTIA ITM), Emscripten |
| Backend | `rf-engine/` | Python 3.13, FastAPI; scans in a process pool (`jobs.py`) |
| Elevation | `rf-engine/dem.py` | Reads GeoTIFF/HGT from `data/<dataset>/` (rasterio) |

Where each model runs: FSPL and Hata run in the browser. Bullington,
server-side ITM and RF Coverage (`rf-engine/core/coverage.py`) run in
`rf-engine`. Link Analysis ITM and batch ITM run in WASM. Both ITMs are the same NTIA source
(`libmeshrf/vendor/itm`): compiled to WASM, and to `libitm.so` for
rf-engine (`rf-engine/itm.py`, ctypes). Both are tested against NTIA's
reference cases (`p2p.csv`).

## Commands

```sh
npm ci                     # install (Node >= 22.12, see .nvmrc)
npm run lint               # ESLint; must report 0 errors
npm test                   # Vitest, includes the WASM golden-value test
npm run build

scripts/build-itm-native.sh  # native ITM for rf-engine (needs g++), once
cd rf-engine
uv venv && uv pip sync requirements-dev.txt
pytest tests/ -W error::DeprecationWarning

scripts/build-wasm.sh      # after any libmeshrf/ C++ change, then npm test

docker compose -f docker-compose.dev.yml up -d --build   # full stack, hot reload

scripts/smoke-prod.sh      # release gate: run the production images together
```

Before you call a change done, run lint, tests and build for every part you
touched. For changes to `nginx.conf`, `Dockerfile`s, `docker-entrypoint.sh`,
`vite.config.js` or dependencies, also run `scripts/smoke-prod.sh`: the dev
server (Vite) does not exercise nginx or the built bundle. Report failures as they are; never skip or weaken a test to make
it pass.

## Accuracy rules

- **Physics changes need reference values.** When you add or change a model,
  include a test against a hand-computed or published case (ITU-R, the NTIA
  ITM reference, datasheets) and cite the source in a comment. See
  `src/utils/__tests__/hata.test.js` for the pattern.
- **Python and JS must agree.** Hata/COST 231 and FSPL are implemented in
  both `rf-engine/rf_physics.py` and `src/utils/math/`. Change both, and keep
  them matching to 4 decimal places. The FSPL constant is `32.45`
  (ITU-R P.525-4, d in km, f in MHz) everywhere.
- **Do not regenerate the WASM golden fixture to make a test pass.**
  `src/utils/__tests__/wasmGolden.test.js` exists to catch unintended drift
  (compiler bumps, refactors). Regenerate it
  (`node scripts/generate-wasm-golden.mjs`) only for an intended physics
  change, and explain the numeric change in the commit message.
- **Units:** distances in m (km only inside FSPL/Hata formulas), frequency in
  MHz, power in dBm, gains in dBi, losses in dB. Put the unit in any new
  variable name where it's ambiguous (`dist_m`, `freq_mhz`).
- **Missing elevation is not zero.** `rf-engine/dem.py` returns NaN for
  NODATA and out-of-coverage points.
  `TileManager` raises `ElevationUnavailable` (HTTP 422) instead of inventing
  a height. Never let it silently become 0 m. (NED stores open water as 0, so
  real sea level is data, not a gap.)
- **Terrain resolution is the dataset's.** rf-engine samples the GeoTIFFs
  directly (`dem.py`, bilinear). Don't put a coarser grid between the DEM
  and the physics; that is the bug that put summits 60-180 m too low.
- Model validity ranges matter (for example, Hata is defined for 150-2000
  MHz and 1-20 km). Warn the user rather than extrapolating silently.

## Dependencies

Everything is pinned. Don't add a dependency when a few lines of code will do.

- **npm:** exact versions (`.npmrc` has `save-exact=true`). Commit
  `package-lock.json`. Use `npm ci`, not `npm install`, in Docker and CI.
- **Python (`rf-engine/`):** edit `requirements.in` (or `requirements-dev.in`),
  then regenerate the hashed lockfiles:
  ```sh
  uv pip compile requirements.in --python-version 3.13 --generate-hashes -o requirements.txt
  uv pip compile requirements-dev.in --python-version 3.13 --generate-hashes -o requirements-dev.txt
  ```
  Never hand-edit `requirements*.txt`.
- **Docker base images** are pinned by digest (`image:tag@sha256:...`), and
  GitHub Actions by commit SHA with the tag in a comment. Dependabot proposes
  bumps for both; keep the comment in sync.
- **Dependabot** (`.github/dependabot.yml`) runs monthly and grouped;
  security updates come immediately. It ignores Node/nginx/Python version
  moves (digest refreshes only), Emscripten, and ESLint majors on purpose.
  Change those by hand, and update the ignore comment when the reason goes
  away.
- **Emscripten** is pinned in `scripts/build-wasm.sh` and
  `libmeshrf/Dockerfile.wasm`. Bump it deliberately, rebuild, and confirm the
  golden test still passes.
- Python version: Dockerfile base image and `.github/workflows/ci.yml` must
  match (currently 3.13).
- CI runs `npm audit --omit=dev` and `pip-audit`. If you ignore an advisory,
  say why next to the ignore and when to remove it.

## Generated files: don't edit by hand

`public/meshrf.wasm`, `libmeshrf/js/meshrf.{js,wasm}` (built by
`scripts/build-wasm.sh`), `package-lock.json`, `rf-engine/requirements*.txt`,
`src/utils/__tests__/fixtures/wasm-golden.json`.

## Runtime model

- rf-engine runs as a **single uvicorn worker**. Background job state
  (`jobs.py`) and rate limits live in that process. Don't add `--workers`.
- Scans run in a `spawn` process pool, so job functions must be module-level
  and their arguments and results picklable. They report progress through
  `jobs._report`.
- Elevation comes from GeoTIFFs in `DEM_DIR` (default
  `/data/$ELEVATION_DATASET`, `./data` mounted read-only; falls back to the
  1.x layout `/data/opentopodata/$ELEVATION_DATASET`). Each
  process (API and every scan worker) opens its own file handles and keeps
  a small in-memory block cache. With no files, the engine still starts
  (`/health` says `degraded`) and every terrain request fails with 422.
  There is no fallback elevation source on purpose.
- nginx resolves upstreams per request (`resolver` plus variables in
  `proxy_pass`). Keep it that way: a literal hostname in `proxy_pass` makes
  nginx refuse to start when that host isn't resolvable.

## Configuration and secrets

- `VITE_*` variables are inlined into the bundle at **build** time, so they
  can't configure the published Docker image. Deploy-time settings go
  through `docker-entrypoint.sh` → `window._env_` → `src/utils/runtimeConfig.js`.
- Secrets never reach the browser. `CARTO_API_KEY` is added server-side by the
  Nginx / Vite basemap proxy. Never prefix a secret with `VITE_`.
- `data/` (elevation tiles, many GB) and `.env` are gitignored. Never commit
  them.

## Git and docs

- Branch from `main` and open a PR. CI must be green.
- Conventional commits (`fix(rf-engine): ...`, `feat(ui): ...`,
  `build(deps): ...`). The body says *why*, plus how you verified it.
- Add user-visible changes to `CHANGELOG.md` under `[Unreleased]`. Update the
  matching guide in `Documentation/` when tool behaviour changes.

## Known debt (don't make it worse)

- `react-hooks/set-state-in-effect` and `react-hooks/refs` are downgraded to
  warnings (3 existing hits in the viewshed and optimization layers). Don't add
  new ones. Fixing the existing ones is a welcome, separate change.
- Open items from `Documentation/rf-simulator-audit.md` (BUG-1 to BUG-4,
  FEAT-1 to FEAT-3) are still unfixed.
- The frontend fills tiles that failed to load (now including 404 for
  tiles outside the elevation data) with 0 m in `src/utils/tileStitcher.js`,
  so the browser viewshed tool near the data edge assumes sea level there.
  It should mark them unknown instead.

## Procedures

Step-by-step skills live in `.claude/skills/` and are plain Markdown that any
agent can follow:

- `.claude/skills/rebuild-wasm/SKILL.md`: change and rebuild the C++ engine
- `.claude/skills/update-deps/SKILL.md`: update and re-verify dependencies
- `.claude/skills/release/SKILL.md`: cut a release
