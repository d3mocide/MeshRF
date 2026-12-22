// @vitest-environment node
//
// ITM point-to-point against NTIA's published reference cases.
//
// Source: NTIA/ITS Irregular Terrain Model, libmeshrf/vendor/itm/p2p.csv
// (inputs and expected basic transmission loss A__db) and pfls.csv (the
// matching terrain profiles in PFL format: [intervals, spacing_m, z0..zn]).
// https://github.com/NTIA/itm
//
// This runs the whole chain the app uses -- our C++ wrapper
// (calculate_radial_loss, which builds the PFL array) plus the vendored ITM,
// compiled to public/meshrf.wasm -- so a wrapper bug that the golden test
// would happily freeze in place fails here.
import fs from 'node:fs';
import { describe, it, expect, beforeAll } from 'vitest';
import createMeshRF from '../../../libmeshrf/js/meshrf.js';

// Reference values are published to 0.01 dB; our profiles pass through
// float32, which moves elevations by up to ~1e-5 m.
const TOLERANCE_DB = 0.02;

const vendor = (f) => fs.readFileSync(new URL(`../../../libmeshrf/vendor/itm/${f}`, import.meta.url), 'utf8');

function loadCases() {
  const [header, ...rows] = vendor('p2p.csv').trim().split(/\r?\n/);
  const cols = header.split(',');
  const pfls = vendor('pfls.csv').trim().split(/\r?\n/).map((l) => l.split(',').map(Number));
  return rows.map((row, i) => {
    const v = Object.fromEntries(row.split(',').map((x, j) => [cols[j], Number(x)]));
    const pfl = pfls[i];
    return { ...v, intervals: pfl[0], spacing_m: pfl[1], elevations: pfl.slice(2) };
  });
}

describe('ITM vs NTIA reference cases (p2p.csv)', () => {
  let M;
  beforeAll(async () => {
    const wasmBinary = fs.readFileSync(new URL('../../../public/meshrf.wasm', import.meta.url));
    M = await createMeshRF({ wasmBinary });
  });

  const cases = loadCases();

  it('reference data is well formed', () => {
    expect(cases.length).toBeGreaterThan(0);
    for (const c of cases) expect(c.elevations).toHaveLength(c.intervals + 1);
  });

  cases.forEach((c, i) => {
    it(`case ${i + 1}: ${c.f__mhz} MHz, ${((c.intervals * c.spacing_m) / 1000).toFixed(1)} km -> ${c.A__db} dB`, () => {
      const p = new M.LinkParameters();
      Object.assign(p, {
        frequency_mhz: c.f__mhz, tx_height_m: c.h_tx__meter, rx_height_m: c.h_rx__meter,
        polarization: c.pol, step_size_m: c.spacing_m, N_0: c.N_0, epsilon: c.epsilon,
        sigma: c.sigma, climate: c.climate, time_pct: c.time, loc_pct: c.location,
        sit_pct: c.situation, mdvar: c.mdvar,
      });
      const ptr = M._malloc(c.elevations.length * 4);
      M.HEAPF32.set(Float32Array.from(c.elevations), ptr / 4);
      const losses = M.calculate_itm(ptr, c.elevations.length, p);
      const full_path_db = losses.get(losses.size() - 1); // last point = the whole path
      losses.delete(); M._free(ptr); p.delete();
      expect(Math.abs(full_path_db - c.A__db), `got ${full_path_db}`).toBeLessThanOrEqual(TOLERANCE_DB);
    });
  });
});
