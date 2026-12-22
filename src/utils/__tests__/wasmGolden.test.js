// @vitest-environment node
//
// Guards the WASM propagation engine (ITM, RF coverage, viewshed) against
// unintended numeric drift -- e.g. an Emscripten upgrade or a refactor of
// libmeshrf/. Compares public/meshrf.wasm against values captured from the
// known-good build. If a physics change is intended, regenerate with
// `node scripts/generate-wasm-golden.mjs` and justify it in the commit.
import fs from 'node:fs';
import { describe, it, expect, beforeAll } from 'vitest';
import createMeshRF from '../../../libmeshrf/js/meshrf.js';
import { runCases } from '../../../scripts/wasm-cases.mjs';
import golden from './fixtures/wasm-golden.json';

const TOLERANCE_DB = 1e-3;

describe('WASM golden values', () => {
  let actual;
  beforeAll(async () => {
    const wasmBinary = fs.readFileSync(new URL('../../../public/meshrf.wasm', import.meta.url));
    actual = runCases(await createMeshRF({ wasmBinary }));
  });

  it('public/meshrf.wasm and libmeshrf/js/meshrf.wasm are the same binary', () => {
    const a = fs.readFileSync(new URL('../../../public/meshrf.wasm', import.meta.url));
    const b = fs.readFileSync(new URL('../../../libmeshrf/js/meshrf.wasm', import.meta.url));
    expect(a.equals(b)).toBe(true);
  });

  it('covers every golden case', () => {
    expect(Object.keys(actual).sort()).toEqual(Object.keys(golden).sort());
  });

  for (const name of Object.keys(golden)) {
    it(name, () => {
      const got = actual[name], want = golden[name];
      expect(got).toHaveLength(want.length);
      for (let i = 0; i < want.length; i++) {
        if (want[i] === null || Number.isNaN(want[i])) expect(Number.isNaN(got[i]) || got[i] === null).toBe(true);
        else expect(Math.abs(got[i] - want[i]), `${name}[${i}]`).toBeLessThanOrEqual(TOLERANCE_DB);
      }
    });
  }
});
