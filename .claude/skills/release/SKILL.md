---
name: release
description: Cut a meshRF release (version bump, changelog, release notes, tag, GitHub release, published images). Use when asked to release, tag, publish or ship a new version.
---

# Cut a release

meshRF uses semver. Pushing a `vX.Y.Z` tag triggers
`.github/workflows/docker-publish.yml`, which builds and pushes the amd64 and
arm64 images to `ghcr.io/d3mocide/meshrf*`.

1. Start from an up-to-date `main` with green CI. Ask the user for the
   version if they haven't given one: patch for fixes, minor for features,
   major for breaking config or API changes.
2. Bump the version in `package.json` (and `package-lock.json` via
   `npm version <x.y.z> --no-git-tag-version`) and in the `README.md` title.
3. `CHANGELOG.md`: rename `[Unreleased]` to `[x.y.z] - YYYY-MM-DD` and add a
   fresh empty `[Unreleased]` section above it.
4. Rewrite `RELEASE_NOTES.md` for this version, following the previous
   format (title, date, type, focus, overview bullets, link to the changelog
   and the previous release).
5. Verify: `npm run lint && npm test && npm run build`, plus rf-engine
   `pytest`.
6. Commit as `chore(release): bump version to x.y.z`, merge via PR, then
   tag on `main`: `git tag vX.Y.Z && git push origin vX.Y.Z`. Confirm with
   the user before pushing the tag, because it publishes images.
7. `gh release create vX.Y.Z --title "MeshRF vX.Y.Z - <focus>" --notes-file RELEASE_NOTES.md`
8. Check the Docker workflow run and confirm the new tags exist for both
   images (`meshrf`, `meshrf-rf-engine`).
