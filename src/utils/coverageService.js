// Client for rf-engine's POST /coverage (server-side NTIA ITM coverage).
//
// The server returns received power (dBm) on a square lat/lon grid around the
// transmitter, row 0 = north, as base64 little-endian float32 with NaN for
// "no answer" (outside the radius, no terrain data, or ITM rejected the
// geometry). The map layers expect NO_DATA_DBM instead of NaN.

export const NO_DATA_DBM = -999.0;

/** Build the /coverage request body from the app's rfParams. */
export function buildCoverageRequest(lat, lng, txHeightM, maxDistM, rfParams = {}) {
  const body = {
    lat: Number(lat),
    lon: Number(lng),
    tx_height_m: Number(txHeightM),
    rx_height_m: Number(rfParams.rxHeight ?? 2.0),
    frequency_mhz: Number(rfParams.freq),
    tx_power_dbm: Number(rfParams.txPower),
    tx_gain_dbi: Number(rfParams.txGain ?? 0),
    tx_loss_db: Number(rfParams.txLoss ?? 0),
    rx_gain_dbi: Number(rfParams.rxGain ?? 0),
    rx_loss_db: Number(rfParams.rxLoss ?? 0),
    radius_m: Number(maxDistM),
  };
  // ITM ground / climate / variability: only send what the UI set, so the
  // server's defaults (average ground, continental temperate, 50/50/50) apply.
  const optional = {
    epsilon: rfParams.epsilon, sigma: rfParams.sigma, climate: rfParams.climate,
    time_pct: rfParams.timePct, loc_pct: rfParams.locPct, sit_pct: rfParams.sitPct,
  };
  for (const [k, v] of Object.entries(optional)) if (v !== undefined && v !== null) body[k] = Number(v);
  return body;
}

/** Decode the response grid: Float32 dBm, NaN -> NO_DATA_DBM. */
export function decodeCoverageGrid(b64, width, height) {
  const bin = atob(b64);
  if (bin.length !== width * height * 4) throw new Error('Coverage grid size mismatch');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) {
    const v = view.getFloat32(i * 4, true);
    out[i] = Number.isNaN(v) ? NO_DATA_DBM : v;
  }
  return out;
}

/**
 * Request coverage. Resolves to the layer shape the map uses:
 * { data, width, height, bounds: {west, south, east, north}, cellM, stats }.
 * Rejects with an Error whose message is suitable for the user.
 */
export async function fetchCoverage(body, { signal, apiUrl = '/api' } = {}) {
  const response = await fetch(`${apiUrl}/coverage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`;
    try {
      const j = await response.json();
      if (typeof j.detail === 'string') detail = j.detail;
      else if (Array.isArray(j.detail)) detail = j.detail.map((d) => d.msg).join('; ');
    } catch { /* not JSON */ }
    if (response.status === 429) detail = 'Too many coverage requests; wait a moment and try again.';
    throw new Error(`Coverage failed: ${detail}`);
  }
  const j = await response.json();
  return {
    data: decodeCoverageGrid(j.dbm_f32, j.width, j.height),
    width: j.width,
    height: j.height,
    bounds: j.bounds,
    cellM: j.cell_m,
    stats: j.stats,
  };
}
