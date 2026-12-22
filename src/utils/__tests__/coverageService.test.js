import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildCoverageRequest, decodeCoverageGrid, fetchCoverage, NO_DATA_DBM } from '../coverageService';

const b64 = (floats) => {
  const buf = new ArrayBuffer(floats.length * 4);
  const v = new DataView(buf);
  floats.forEach((f, i) => v.setFloat32(i * 4, f, true));
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
};

describe('coverageService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('builds the request from rfParams, sending ITM options only when set', () => {
    const body = buildCoverageRequest(45.5, -122.1, 10, 25000, {
      freq: 915, txPower: 22, txGain: 3, txLoss: 1.5, rxGain: 2.15, rxLoss: 0, rxHeight: 1.5,
      epsilon: 15, sigma: 0.005, climate: 5,
    });
    expect(body).toEqual({
      lat: 45.5, lon: -122.1, tx_height_m: 10, rx_height_m: 1.5, frequency_mhz: 915,
      tx_power_dbm: 22, tx_gain_dbi: 3, tx_loss_db: 1.5, rx_gain_dbi: 2.15, rx_loss_db: 0,
      radius_m: 25000, epsilon: 15, sigma: 0.005, climate: 5,
    });
    expect(buildCoverageRequest(0, 0, 5, 1000, { freq: 868, txPower: 14 })).not.toHaveProperty('time_pct');
  });

  it('decodes little-endian float32 rows and maps NaN to NO_DATA', () => {
    const out = decodeCoverageGrid(b64([-80.5, NaN, -120.25, -999]), 2, 2);
    expect(Array.from(out)).toEqual([-80.5, NO_DATA_DBM, -120.25, -999]);
    expect(() => decodeCoverageGrid(b64([1, 2, 3]), 2, 2)).toThrow(/size/);
  });

  it('returns the map layer shape', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ width: 1, height: 2, cell_m: 39, bounds: { west: 1, south: 2, east: 3, north: 4 },
                           dbm_f32: b64([-70, NaN]), stats: { cells: 1 } }),
    })));
    const layer = await fetchCoverage({ lat: 1 });
    expect(layer.width).toBe(1);
    expect(layer.bounds.north).toBe(4);
    expect(Array.from(layer.data)).toEqual([-70, NO_DATA_DBM]);
    expect(fetch).toHaveBeenCalledWith('/api/coverage', expect.objectContaining({ method: 'POST' }));
  });

  it('surfaces the server message on errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false, status: 422, statusText: 'Unprocessable',
      json: async () => ({ detail: 'No elevation data at the transmitter (10.00000, 10.00000).' }),
    })));
    await expect(fetchCoverage({})).rejects.toThrow('No elevation data at the transmitter');
  });
});
