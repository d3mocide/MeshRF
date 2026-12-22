#!/usr/bin/env node
// Regenerates the WASM golden fixture from public/meshrf.wasm.
//
// Only run this when a physics change is INTENDED. The golden test exists to
// catch unintended drift (compiler upgrades, refactors); regenerating the
// fixture to make a failing test pass defeats it. Explain the numeric change
// in the commit message.
//
//   node scripts/generate-wasm-golden.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import createMeshRF from '../libmeshrf/js/meshrf.js';
import { runCases } from './wasm-cases.mjs';

const root = new URL('..', import.meta.url);
const M = await createMeshRF({ wasmBinary: fs.readFileSync(new URL('public/meshrf.wasm', root)) });
const out = fileURLToPath(new URL('src/utils/__tests__/fixtures/wasm-golden.json', root));
fs.writeFileSync(out, JSON.stringify(runCases(M)) + '\n');
console.log(`wrote ${out}`);
