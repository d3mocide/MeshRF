import { describe, it, expect } from 'vitest';
import {
  detectSparseGrid,
  fillRFCoverageRGBA,
  sampleRFGrid,
} from '../../components/Map/rasterRenderers';

describe('RF coverage raster renderer', () => {
  it('interpolates sparse sample_rate=4 grids into a continuous RGBA surface', () => {
    const width = 20;
    const height = 20;
    const data = new Float32Array(width * height).fill(-999.0);

    // Populate every 4th pixel starting at phase (1, 2) with strong signal (-100 dBm)
    for (let y = 2; y <= 14; y += 4) {
      for (let x = 1; x <= 13; x += 4) {
        data[y * width + x] = -100.0;
      }
    }
    // Single off-phase TX pixel (as meshrf_coverage.cpp writes)
    data[7 * width + 7] = 25.0;

    const info = detectSparseGrid(data, width, height);
    expect(info.strideX).toBe(4);
    expect(info.strideY).toBe(4);

    const px = new Uint8ClampedArray(width * height * 4);
    fillRFCoverageRGBA(px, data, width, height, -120.0);

    // Interior pixel between sample points (e.g. x=3, y=4) must now be opaque emerald
    const midOff = (4 * width + 3) * 4;
    expect(px[midOff + 3]).toBeGreaterThan(200);
    expect(px[midOff + 1]).toBeGreaterThan(180); // green channel

    // Pixel well outside the populated box (x=18, y=18) stays transparent
    const outOff = (18 * width + 18) * 4;
    expect(px[outOff + 3]).toBe(0);
  });

  it('renders dense stride=1 grids directly without altering nodata pixels', () => {
    const width = 8;
    const height = 8;
    const data = new Float32Array(width * height).fill(-999.0);

    for (let y = 1; y <= 4; y++) {
      for (let x = 1; x <= 4; x++) {
        data[y * width + x] = -110.0;
      }
    }

    const info = detectSparseGrid(data, width, height);
    expect(info.strideX).toBe(1);
    expect(info.strideY).toBe(1);

    const px = new Uint8ClampedArray(width * height * 4);
    fillRFCoverageRGBA(px, data, width, height, -120.0);

    expect(px[(2 * width + 2) * 4 + 3]).toBeGreaterThan(0);
    expect(px[(6 * width + 6) * 4 + 3]).toBe(0);
  });

  it('returns smooth hover telemetry between sparse grid samples', () => {
    const width = 20;
    const height = 20;
    const data = new Float32Array(width * height).fill(-999.0);
    for (let y = 0; y < height; y += 4) {
      for (let x = 0; x < width; x += 4) {
        data[y * width + x] = -105.0;
      }
    }

    const layer = {
      width,
      height,
      data,
      bounds: { west: -123, east: -122, south: 45, north: 46 },
      rfParams: { rxSensitivity: -125, bw: 125 },
    };

    // Sample right in the middle of a 4x4 cell (raw pixel is -999)
    const sample = sampleRFGrid(layer, 45.5, -122.5);
    expect(sample).not.toBeNull();
    expect(sample.rssi).toBeCloseTo(-105.0, 2);
    expect(sample.margin).toBeCloseTo(20.0, 2);
  });
});
