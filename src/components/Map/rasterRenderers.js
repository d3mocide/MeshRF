/**
 * Smooth WebGL-ready RGBA canvas renderers for RF Coverage and Viewshed grids.
 * Output data URLs are mounted as native MapLibre `image` + `raster` layers so
 * they drape smoothly onto 3D terrain with hardware bilinear resampling.
 */

const NO_DATA_THRESHOLD = -998.0;

function isValidRssi(v) {
  return Number.isFinite(v) && v > NO_DATA_THRESHOLD;
}

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

/**
 * Map link margin (dB above RX sensitivity) to calibrated RGBA color.
 */
export function marginToRGBA(margin) {
  if (margin >= 20) {
    return [34, 197, 94, 215]; // Emerald (#22c55e)
  }
  if (margin >= 10) {
    const t = (margin - 10) / 10;
    return [lerp(132, 34, t), lerp(204, 197, t), lerp(22, 94, t), 205]; // Lime -> Emerald
  }
  if (margin >= 5) {
    const t = (margin - 5) / 5;
    return [lerp(250, 132, t), lerp(204, 204, t), lerp(21, 22, t), 195]; // Yellow -> Lime
  }
  if (margin >= 0) {
    const t = margin / 5;
    return [lerp(249, 250, t), lerp(115, 204, t), lerp(22, 21, t), 185]; // Orange -> Yellow
  }
  if (margin >= -8) {
    const t = (margin + 8) / 8;
    return [147, 51, 234, Math.round(25 + t * 115)]; // Soft violet tail below floor
  }
  return [0, 0, 0, 0];
}

/**
 * Detect whether a coverage grid is densely populated (stride 1) or sparsely
 * sub-sampled (e.g., WASM ITM's `sample_rate = 4` leaves 15/16 pixels at -999).
 * Returns the populated column/row coordinates and dominant stride along each axis.
 */
export function detectSparseGrid(data, width, height) {
  const colCounts = new Int32Array(width);
  const rowCounts = new Int32Array(height);

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      if (isValidRssi(data[rowOff + x])) {
        colCounts[x]++;
        rowCounts[y]++;
      }
    }
  }

  // Require >= 2 valid samples to exclude any single off-phase TX pixel
  const xs = [];
  for (let x = 0; x < width; x++) {
    if (colCounts[x] >= 2) xs.push(x);
  }
  const ys = [];
  for (let y = 0; y < height; y++) {
    if (rowCounts[y] >= 2) ys.push(y);
  }

  const dominantGap = (coords) => {
    if (coords.length < 2) return 1;
    const freq = new Map();
    let bestGap = 1;
    let bestCount = 0;
    for (let i = 1; i < coords.length; i++) {
      const g = coords[i] - coords[i - 1];
      if (g <= 0 || g > 16) continue;
      const c = (freq.get(g) || 0) + 1;
      freq.set(g, c);
      if (c > bestCount) {
        bestCount = c;
        bestGap = g;
      }
    }
    return bestGap;
  };

  return {
    xs,
    ys,
    strideX: dominantGap(xs),
    strideY: dominantGap(ys),
  };
}

/**
 * Fill an RGBA pixel buffer from an RF coverage grid.
 * - Dense grids (stride === 1) render 1:1 with zero overhead.
 * - Sparse sub-sampled grids (e.g. sample_rate=4) are bilinearly interpolated
 *   in dBm space across each populated cell so the bitmap is continuous instead
 *   of looking like isolated dots, without bleeding outside the valid footprint.
 */
export function fillRFCoverageRGBA(px, data, width, height, sensitivity) {
  const { xs, ys, strideX, strideY } = detectSparseGrid(data, width, height);

  if ((strideX <= 1 && strideY <= 1) || xs.length < 2 || ys.length < 2) {
    for (let i = 0; i < data.length; i++) {
      const rssi = data[i];
      if (!isValidRssi(rssi)) continue;
      const [r, g, b, a] = marginToRGBA(rssi - sensitivity);
      if (a === 0) continue;
      const off = i * 4;
      px[off] = r;
      px[off + 1] = g;
      px[off + 2] = b;
      px[off + 3] = a;
    }
    return;
  }

  const maxGapX = strideX * 2;
  const maxGapY = strideY * 2;

  for (let j = 0; j < ys.length - 1; j++) {
    const y0 = ys[j];
    const y1 = ys[j + 1];
    const dy = y1 - y0;
    if (dy <= 0 || dy > maxGapY) continue;
    const row0 = y0 * width;
    const row1 = y1 * width;

    for (let i = 0; i < xs.length - 1; i++) {
      const x0 = xs[i];
      const x1 = xs[i + 1];
      const dx = x1 - x0;
      if (dx <= 0 || dx > maxGapX) continue;

      const v00 = data[row0 + x0];
      const v10 = data[row0 + x1];
      const v01 = data[row1 + x0];
      const v11 = data[row1 + x1];

      const ok00 = isValidRssi(v00);
      const ok10 = isValidRssi(v10);
      const ok01 = isValidRssi(v01);
      const ok11 = isValidRssi(v11);

      if (!ok00 && !ok10 && !ok01 && !ok11) continue;

      const allValid = ok00 && ok10 && ok01 && ok11;
      const yEnd = j === ys.length - 2 ? y1 + 1 : y1;
      const xEnd = i === xs.length - 2 ? x1 + 1 : x1;

      for (let py = y0; py < yEnd; py++) {
        const ty = (py - y0) / dy;
        const ity = 1 - ty;
        const pRow = py * width;

        for (let pxIdx = x0; pxIdx < xEnd; pxIdx++) {
          const tx = (pxIdx - x0) / dx;
          const itx = 1 - tx;

          let rssi;
          let edgeAlpha = 1;

          if (allValid) {
            rssi =
              v00 * itx * ity +
              v10 * tx * ity +
              v01 * itx * ty +
              v11 * tx * ty;
          } else {
            let wSum = 0;
            let valSum = 0;
            if (ok00) {
              const w = itx * ity;
              wSum += w;
              valSum += v00 * w;
            }
            if (ok10) {
              const w = tx * ity;
              wSum += w;
              valSum += v10 * w;
            }
            if (ok01) {
              const w = itx * ty;
              wSum += w;
              valSum += v01 * w;
            }
            if (ok11) {
              const w = tx * ty;
              wSum += w;
              valSum += v11 * w;
            }
            // Feather boundary smoothly without bleeding into uncovered space
            if (wSum < 0.35) continue;
            rssi = valSum / wSum;
            edgeAlpha = wSum;
          }

          const [r, g, b, a] = marginToRGBA(rssi - sensitivity);
          const finalAlpha = Math.round(a * edgeAlpha);
          if (finalAlpha === 0) continue;

          const off = (pRow + pxIdx) * 4;
          px[off] = r;
          px[off + 1] = g;
          px[off + 2] = b;
          px[off + 3] = finalAlpha;
        }
      }
    }
  }
}

/**
 * Render an RF Coverage Float32Array grid to an RGBA PNG data URL.
 */
export function renderRFCoverageToDataURL(rfResultLayer) {
  if (!rfResultLayer?.data || !rfResultLayer?.bounds) return null;

  const { width, height, data, rfParams, bounds } = rfResultLayer;
  const sensitivity = rfParams?.rxSensitivity ?? -120;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const imageData = ctx.createImageData(width, height);

  fillRFCoverageRGBA(imageData.data, data, width, height, sensitivity);
  ctx.putImageData(imageData, 0, 0);

  const { west, south, east, north } = bounds;
  return {
    url: canvas.toDataURL('image/png'),
    coordinates: [
      [west, north],
      [east, north],
      [east, south],
      [west, south],
    ],
  };
}

/**
 * O(1) cursor telemetry lookup into the RF coverage grid, with local
 * inverse-distance interpolation when hovering between sparse sample points.
 */
export function sampleRFGrid(rfResultLayer, lat, lng) {
  if (!rfResultLayer?.data || !rfResultLayer?.bounds) return null;

  const { width, height, data, rfParams, bounds } = rfResultLayer;
  const { west, south, east, north } = bounds;
  if (lat > north || lat < south || lng < west || lng > east) return null;

  const fx = ((lng - west) / (east - west)) * width;
  const fy = ((north - lat) / (north - south)) * height;
  const x = Math.floor(fx);
  const y = Math.floor(fy);
  if (x < 0 || x >= width || y < 0 || y >= height) return null;

  let rssi = data[y * width + x];

  if (!isValidRssi(rssi)) {
    // Check immediate ±3px neighborhood so sparse grids (e.g. sample_rate=4)
    // still give smooth hover telemetry everywhere inside the coverage footprint.
    let wSum = 0;
    let valSum = 0;
    const r = 3;
    const xMin = Math.max(0, x - r);
    const xMax = Math.min(width - 1, x + r);
    const yMin = Math.max(0, y - r);
    const yMax = Math.min(height - 1, y + r);

    for (let ny = yMin; ny <= yMax; ny++) {
      const rowOff = ny * width;
      const dy = ny - fy;
      for (let nx = xMin; nx <= xMax; nx++) {
        const v = data[rowOff + nx];
        if (!isValidRssi(v)) continue;
        const dx = nx - fx;
        const d2 = dx * dx + dy * dy;
        const w = 1 / (d2 + 0.25);
        wSum += w;
        valSum += v * w;
      }
    }

    if (wSum === 0) return null;
    rssi = valSum / wSum;
  }

  const bwHz = (rfParams?.bw || 125) * 1000;
  const noiseFloor = -174 + 10 * Math.log10(bwHz);
  const sensitivity = rfParams?.rxSensitivity ?? -120;

  return {
    rssi,
    margin: rssi - sensitivity,
    snr: rssi - noiseFloor,
  };
}

/**
 * Render a Viewshed Uint8Array mask to an RGBA PNG data URL.
 */
export function renderViewshedToDataURL(viewshedLayer, { showShadows = false } = {}) {
  if (!viewshedLayer?.data || !viewshedLayer?.bounds) return null;

  const { width, height, data, bounds, observerCoords, radiusPixels } = viewshedLayer;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const imageData = ctx.createImageData(width, height);
  const px = imageData.data;

  const obsX = observerCoords ? observerCoords.x : width / 2;
  const obsY = observerCoords ? observerCoords.y : height / 2;
  const maxR2 = radiusPixels > 0 ? radiusPixels * radiusPixels : Infinity;

  for (let y = 0; y < height; y++) {
    const dy = y - obsY;
    for (let x = 0; x < width; x++) {
      const dx = x - obsX;
      if (dx * dx + dy * dy > maxR2) continue;

      const idx = y * width + x;
      const visible = data[idx] > 0;
      const offset = idx * 4;

      if (visible) {
        // Crisp emerald green visible LOS (#22c55e)
        px[offset] = 34;
        px[offset + 1] = 197;
        px[offset + 2] = 94;
        px[offset + 3] = 165;
      } else if (showShadows) {
        // Subtle violet shadow for obstructed terrain (#7c3aed)
        px[offset] = 124;
        px[offset + 1] = 58;
        px[offset + 2] = 237;
        px[offset + 3] = 115;
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);

  const { west, south, east, north } = bounds;
  return {
    url: canvas.toDataURL('image/png'),
    coordinates: [
      [west, north],
      [east, north],
      [east, south],
      [west, south],
    ],
  };
}
