import { useMemo } from 'react';
import * as turf from '@turf/turf';
import { useMapImageOverlay, useMapLibre } from '../../MapContext';

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

/**
 * Map normalized candidate score (0..100) to the same calibrated RF palette
 * used by RF Coverage: soft violet -> orange -> yellow -> lime -> emerald.
 */
function scoreToRGBA(score) {
  const s = Math.max(0, Math.min(100, Number(score) || 0));
  if (s >= 82) {
    return [34, 197, 94, 215]; // Emerald (#22c55e)
  }
  if (s >= 60) {
    const t = (s - 60) / 22;
    return [lerp(132, 34, t), lerp(204, 197, t), lerp(22, 94, t), 205]; // Lime -> Emerald
  }
  if (s >= 40) {
    const t = (s - 40) / 20;
    return [lerp(250, 132, t), lerp(204, 204, t), lerp(21, 22, t), 192]; // Yellow -> Lime
  }
  if (s >= 20) {
    const t = (s - 20) / 20;
    return [lerp(249, 250, t), lerp(115, 204, t), lerp(22, 21, t), 175]; // Orange -> Yellow
  }
  if (s > 2) {
    const t = (s - 2) / 18;
    return [lerp(147, 249, t), lerp(51, 115, t), lerp(234, 22, t), Math.round(40 + t * 115)]; // Violet -> Orange
  }
  return [0, 0, 0, 0];
}

/**
 * Interpolate sparse (lat, lon, score) scan points into a continuous scalar
 * field first, then apply a single-pass RGBA color ramp. Unlike stacked
 * translucent radial gradients, overlapping samples stay crisp and vibrant
 * (emerald peaks, yellow/orange mid-slopes, soft violet lows) at every zoom.
 */
function renderHeatmapToDataURL(heatmapData, center, radiusMeters) {
  if (!heatmapData?.length || !center || !radiusMeters) return null;

  const filtered = heatmapData.filter((pt) => {
    const dMeters =
      turf.distance([pt.lon, pt.lat], [center.lng, center.lat], {
        units: 'kilometers',
      }) * 1000;
    return dMeters <= radiusMeters * 1.03;
  });

  if (filtered.length === 0) return null;

  const rKm = (radiusMeters * 1.04) / 1000;
  const latDeg = rKm / 111.0;
  const lonDeg = rKm / (111.0 * Math.cos((center.lat * Math.PI) / 180));

  const west = center.lng - lonDeg;
  const east = center.lng + lonDeg;
  const south = center.lat - latDeg;
  const north = center.lat + latDeg;

  const size = 256;
  const half = size / 2;
  const maxR2 = (half - 1) * (half - 1);

  // Normalize against the scan's min/max range so true peaks hit emerald
  let minScore = Infinity;
  let maxScore = -Infinity;
  for (const pt of filtered) {
    if (pt.score < minScore) minScore = pt.score;
    if (pt.score > maxScore) maxScore = pt.score;
  }
  const scoreSpan = maxScore - minScore;

  // Estimate sample spacing in canvas pixels and build a C1 quartic falloff kernel
  const spacing = size / Math.max(10, Math.sqrt(filtered.length));
  const rad = Math.max(4, Math.min(26, Math.ceil(spacing * 1.45)));
  const kDim = rad * 2 + 1;
  const kernel = new Float32Array(kDim * kDim);
  const invR2 = 1 / (rad * rad);

  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const q = (dx * dx + dy * dy) * invR2;
      if (q < 1) {
        const w = 1 - q;
        kernel[(dy + rad) * kDim + (dx + rad)] = w * w;
      }
    }
  }

  // Pass 1: accumulate weighted scalar score field
  const valBuf = new Float32Array(size * size);
  const wBuf = new Float32Array(size * size);

  for (const pt of filtered) {
    const cx = Math.round(((pt.lon - west) / (east - west)) * (size - 1));
    const cy = Math.round(((north - pt.lat) / (north - south)) * (size - 1));
    const normScore =
      scoreSpan > 1e-4
        ? ((pt.score - minScore) / scoreSpan) * 100
        : pt.score > 0
          ? 85
          : 0;

    const y0 = Math.max(0, cy - rad);
    const y1 = Math.min(size - 1, cy + rad);
    const x0 = Math.max(0, cx - rad);
    const x1 = Math.min(size - 1, cx + rad);

    for (let py = y0; py <= y1; py++) {
      const kRow = (py - cy + rad) * kDim;
      const pRow = py * size;
      for (let pxIdx = x0; pxIdx <= x1; pxIdx++) {
        const w = kernel[kRow + (pxIdx - cx + rad)];
        if (w <= 0) continue;
        const idx = pRow + pxIdx;
        valBuf[idx] += normScore * w;
        wBuf[idx] += w;
      }
    }
  }

  // Pass 2: single-pass RGBA colorization clipped to the scan circle
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const imageData = ctx.createImageData(size, size);
  const px = imageData.data;

  for (let py = 0; py < size; py++) {
    const dy = py - half;
    const dy2 = dy * dy;
    const pRow = py * size;
    for (let pxIdx = 0; pxIdx < size; pxIdx++) {
      const dx = pxIdx - half;
      if (dx * dx + dy2 > maxR2) continue;

      const idx = pRow + pxIdx;
      const wSum = wBuf[idx];
      if (wSum < 0.04) continue;

      const score = valBuf[idx] / wSum;
      const [r, g, b, a] = scoreToRGBA(score);
      if (a === 0) continue;

      const edgeFade = Math.min(1, wSum / 0.35);
      const off = idx * 4;
      px[off] = r;
      px[off + 1] = g;
      px[off + 2] = b;
      px[off + 3] = Math.round(a * edgeFade);
    }
  }

  ctx.putImageData(imageData, 0, 0);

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

const HeatmapOverlay = ({ heatmapData, showHeatmap, center, radiusMeters }) => {
  const { overlayOpacity } = useMapLibre();

  const rendered = useMemo(() => {
    if (!showHeatmap) return null;
    return renderHeatmapToDataURL(heatmapData, center, radiusMeters);
  }, [heatmapData, showHeatmap, center, radiusMeters]);

  useMapImageOverlay(
    'meshrf-opt-heatmap-img',
    rendered?.url || null,
    rendered?.coordinates || null,
    Math.min(0.78, overlayOpacity)
  );

  return null;
};

export default HeatmapOverlay;
