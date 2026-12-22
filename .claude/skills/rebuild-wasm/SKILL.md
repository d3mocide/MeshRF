---
name: rebuild-wasm
description: Change, rebuild and verify the C++/WASM propagation engine (libmeshrf -> public/meshrf.wasm). Use after editing anything under libmeshrf/src, libmeshrf/include or libmeshrf/vendor, when bumping Emscripten, or when ITM / RF coverage / viewshed numbers need to change.
---

# Rebuild the WASM engine

The browser's ITM (Link Analysis, batch reports) and the viewshed tool come from
`public/meshrf.wasm`. RF Coverage runs server-side and does not use it.
The build is pinned and reproducible: unchanged source gives a byte-identical
binary.

1. Make the C++ change in `libmeshrf/`. If you add or change an exported
   function, update `libmeshrf/src/bindings.cpp` and
   `libmeshrf/js/meshrf.d.ts`. New `LinkParameters` fields need a default that
   reproduces the old behaviour.
2. Rebuild and install (needs Docker):
   ```sh
   scripts/build-wasm.sh
   ```
   This writes `libmeshrf/js/meshrf.{js,wasm}` and `public/meshrf.wasm`.
3. Run `npm test`.
   - **No physics change intended** (refactor, compiler bump): every
     `wasmGolden.test.js` case must pass. If one fails, the change moved the
     numbers. Find out why; don't regenerate.
   - **Physics change intended:** expect specific golden cases to fail. Check
     the direction and size of each change is what you meant (for example,
     "90% reliability adds about 10 dB on the ridge profile"), then run
     `node scripts/generate-wasm-golden.mjs` and add or extend a reference-value
     test for the new behaviour.
4. Commit the C++ change, the three binaries and (if regenerated) the fixture
   together. Put the before/after numbers in the commit message.

Bumping Emscripten: change the image digest in both `scripts/build-wasm.sh`
and `libmeshrf/Dockerfile.wasm`, then follow steps 2-4. The golden test must
pass unchanged.
