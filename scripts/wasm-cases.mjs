// Shared inputs for the WASM golden-value test (src/utils/__tests__/wasmGolden.test.js)
// and its generator (scripts/generate-wasm-golden.mjs). Changing these cases
// requires regenerating the fixture.
export const SAMPLE_EVERY = 10; // keep every Nth point of each result to bound fixture size

function lcg(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export const PROFILES = {
  flat: Array(200).fill(100),
  ridge: Array.from({ length: 200 }, (_, i) => 100 + 300 * Math.exp(-(((i - 100) / 15) ** 2))),
  valley: Array.from({ length: 200 }, (_, i) => 400 - 250 * Math.sin((Math.PI * i) / 199)),
  rough: (() => { const r = lcg(1); let h = 150; return Array.from({ length: 200 }, () => (h += (r() - 0.5) * 12)); })(),
};

export const ITM_CASES = [];
for (const profile of Object.keys(PROFILES))
  for (const frequency_mhz of [433, 915, 2400])
    for (const pct of [10, 50, 90])
      for (const [epsilon, sigma] of [[15, 0.005], [80, 5]])
        ITM_CASES.push({ profile, params: {
          frequency_mhz, tx_height_m: 10, rx_height_m: 2, polarization: 1, step_size_m: 100,
          N_0: 301, epsilon, sigma, climate: 5, time_pct: pct, loc_pct: pct, sit_pct: pct, mdvar: 12,
        } });

export const DEM = (() => {
  const W = 64, H = 64, data = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    data.push(200 + 150 * Math.sin(x / 9) * Math.cos(y / 11) + 80 * Math.exp(-(((x - 40) ** 2 + (y - 20) ** 2) / 120)));
  return { W, H, data };
})();

export const key = (c) => `${c.profile}|${c.params.frequency_mhz}|${c.params.time_pct}|${c.params.epsilon}`;

/** Run every case against a loaded module; returns { name: number[] }. */
export function runCases(M) {
  const put = (arr) => { const p = M._malloc(arr.length * 4); M.HEAPF32.set(Float32Array.from(arr), p / 4); return p; };
  const take = (v) => { const a = []; for (let i = 0; i < v.size(); i += SAMPLE_EVERY) a.push(v.get(i)); v.delete(); return a; };
  const out = {};
  for (const c of ITM_CASES) {
    const p = new M.LinkParameters(); Object.assign(p, c.params);
    const prof = PROFILES[c.profile]; const ptr = put(prof);
    out[`itm|${key(c)}`] = take(M.calculate_itm(ptr, prof.length, p));
    M._free(ptr); p.delete();
  }
  const { W, H, data } = DEM; const dp = put(data);
  for (const pct of [10, 50, 90])
    out[`coverage|${pct}`] = take(M.calculate_rf_coverage(dp, W, H, 32, 32, 10, 2, 915, 22, 3, 2.15, -130, 30, 60, 15, 0.005, 5, pct, pct, pct));
  out.viewshed = take(M.calculate_viewshed(dp, W, H, 32, 32, 10, 30, 60));
  M._free(dp);
  return out;
}
