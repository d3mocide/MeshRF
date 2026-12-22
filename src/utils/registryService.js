// Client and pure helpers for rf-engine's public node registry overlay
// (GET /api/nodes/registry/sources and GET /api/nodes/registry).
//
// See Documentation/node-registry.md for the full API contract and accuracy
// rules:
// - Positions are as published; never refine or invent an antenna height.
// - Node names and metadata are free text from strangers; render as plain text.
// - Viewport spans above 10 degrees per side return HTTP 422; guard client-side.
// - Rate limit is 30 requests/minute per client.

export const MAX_SPAN_DEG = 10.0;
// Keep padded fetches safely below MAX_SPAN_DEG so floating-point rounding
// never trips the server's 10-degree limit.
export const PADDED_MAX_SPAN_DEG = 9.9;
export const DEFAULT_MAX_AGE_DAYS = 30;
export const DEFAULT_LIMIT = 2000;
export const LOW_PRECISION_WARNING_M = 500;
export const STALE_NODE_AGE_DAYS = 7;

const M_PER_DEG = 111_320.0;
const FT_PER_M = 3.28084;
const M_PER_MILE = 1609.344;

export const SOURCE_COLORS = {
  meshcore: '#14b8a6',
  meshtastic: '#a855f7',
  default: '#38bdf8',
};

export function getSourceColor(sourceId) {
  return SOURCE_COLORS[sourceId] || SOURCE_COLORS.default;
}

/**
 * Wrap a longitude into [-180, 180], preserving exact +/-180 endpoints.
 */
export function wrapLon(lon) {
  let x = Number(lon);
  if (!Number.isFinite(x)) return 0;
  while (x > 180) x -= 360;
  while (x < -180) x += 360;
  return x;
}

/**
 * Compute eastward longitudinal span in (0, 360], matching rf-engine's
 * `(east - west) % 360 or 360`.
 */
export function computeLonSpan(west, east) {
  const span = ((east - west) % 360 + 360) % 360;
  return span === 0 ? 360 : span;
}

/**
 * Normalize a MapLibre LngLatBounds (or plain {south, west, north, east})
 * object and determine whether it exceeds the server's MAX_SPAN_DEG limit.
 *
 * Checks raw unwrapped longitude span first so multi-world zoomed-out views
 * (where east - west >= 360) are never mistaken for a small wrapped box.
 */
export function normalizeViewportBounds(bounds) {
  if (!bounds) return null;

  const rawSouth = typeof bounds.getSouth === 'function' ? bounds.getSouth() : bounds.south;
  const rawWest = typeof bounds.getWest === 'function' ? bounds.getWest() : bounds.west;
  const rawNorth = typeof bounds.getNorth === 'function' ? bounds.getNorth() : bounds.north;
  const rawEast = typeof bounds.getEast === 'function' ? bounds.getEast() : bounds.east;

  if (
    !Number.isFinite(rawSouth) ||
    !Number.isFinite(rawWest) ||
    !Number.isFinite(rawNorth) ||
    !Number.isFinite(rawEast)
  ) {
    return null;
  }

  const south = Math.max(-90, Math.min(90, rawSouth));
  const north = Math.max(-90, Math.min(90, rawNorth));
  const latSpan = north - south;
  const rawLonSpan = rawEast - rawWest;

  const west = wrapLon(rawWest);
  const east = wrapLon(rawEast);
  // If rawEast - rawWest is positive and >= 360, the viewport covers the globe.
  // If rawEast < rawWest, caller already passed an antimeridian-crossing box.
  const lonSpan = rawLonSpan >= 360 ? rawLonSpan : computeLonSpan(west, east);

  const tooLarge =
    north <= south ||
    latSpan > MAX_SPAN_DEG ||
    lonSpan > MAX_SPAN_DEG ||
    (rawLonSpan > 0 && rawLonSpan > MAX_SPAN_DEG);

  return { south, west, north, east, latSpan, lonSpan, tooLarge };
}

/**
 * Expand a normalized bounding box by `padFraction` on each side (capped to
 * PADDED_MAX_SPAN_DEG) so small pans and zoom-ins reuse cached nodes without
 * burning the 30 req/min rate limit.
 */
export function padBounds(normBounds, padFraction = 0.25) {
  const maxLatPad = Math.max(0, (PADDED_MAX_SPAN_DEG - normBounds.latSpan) / 2);
  const latPad = Math.min(normBounds.latSpan * padFraction, maxLatPad);
  const south = Math.max(-90, normBounds.south - latPad);
  const north = Math.min(90, normBounds.north + latPad);

  const maxLonPad = Math.max(0, (PADDED_MAX_SPAN_DEG - normBounds.lonSpan) / 2);
  const lonPad = Math.min(normBounds.lonSpan * padFraction, maxLonPad);
  const west = wrapLon(normBounds.west - lonPad);
  const east = wrapLon(normBounds.east + lonPad);

  return { south, west, north, east };
}

/**
 * True if `inner` is completely contained within `outer` (handles boxes
 * crossing the antimeridian where west > east).
 */
export function boundsContains(outer, inner) {
  if (!outer || !inner) return false;
  if (outer.south > inner.south + 1e-9 || outer.north < inner.north - 1e-9) {
    return false;
  }
  const outerSpan = computeLonSpan(outer.west, outer.east);
  const innerStart = ((inner.west - outer.west) % 360 + 360) % 360;
  const innerSpan = computeLonSpan(inner.west, inner.east);
  return innerStart + innerSpan <= outerSpan + 1e-9;
}

/**
 * Fetch available registry sources and which ones are enabled on the server.
 */
export async function fetchRegistrySources({ signal, apiUrl = '/api' } = {}) {
  const response = await fetch(`${apiUrl}/nodes/registry/sources`, { signal });
  if (!response.ok) {
    throw new Error(`Registry sources failed: ${response.status} ${response.statusText}`);
  }
  const data = await response.json();
  return {
    sources: Array.isArray(data?.sources) ? data.sources : [],
  };
}

/**
 * Query public registry nodes within a bounding box.
 */
export async function fetchRegistryNodes(
  {
    south,
    west,
    north,
    east,
    sources,
    infraOnly = true,
    maxAgeDays = DEFAULT_MAX_AGE_DAYS,
    limit = DEFAULT_LIMIT,
  },
  { signal, apiUrl = '/api' } = {}
) {
  const params = new URLSearchParams({
    south: Number(south).toFixed(5),
    west: Number(west).toFixed(5),
    north: Number(north).toFixed(5),
    east: Number(east).toFixed(5),
    infra_only: String(Boolean(infraOnly)),
    max_age_days: String(Number(maxAgeDays)),
    limit: String(Number(limit)),
  });

  if (Array.isArray(sources) && sources.length > 0) {
    params.set('sources', sources.join(','));
  }

  const response = await fetch(`${apiUrl}/nodes/registry?${params.toString()}`, {
    signal,
  });

  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`;
    try {
      const body = await response.json();
      if (typeof body?.detail === 'string') detail = body.detail;
      else if (Array.isArray(body?.detail)) {
        detail = body.detail.map((d) => d.msg).join('; ');
      }
    } catch {
      /* response body not JSON */
    }

    const err = new Error(detail);
    err.status = response.status;
    if (response.status === 422) {
      err.code = 'AREA_TOO_LARGE';
    } else if (response.status === 429) {
      err.code = 'RATE_LIMITED';
      err.message = 'Rate limit reached (30/min); pausing reload briefly.';
    } else {
      err.code = 'FETCH_ERROR';
    }
    throw err;
  }

  const json = await response.json();
  return {
    nodes: Array.isArray(json?.nodes) ? json.nodes : [],
    count: Number(json?.count) || 0,
    truncated: Boolean(json?.truncated),
    sources: json?.sources && typeof json.sources === 'object' ? json.sources : {},
  };
}

/**
 * Build a closed [lon, lat] GeoJSON polygon ring approximating a circle of
 * radius `radiusM` meters around (lat, lon). Uses local equirectangular
 * projection (accurate to <0.05% at Meshtastic's 2.9 km uncertainty scale)
 * and keeps longitudes continuous across the antimeridian.
 */
export function buildUncertaintyCircleRing(lat, lon, radiusM, steps = 28) {
  const dLat = radiusM / M_PER_DEG;
  const cosLat = Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  const dLon = radiusM / (M_PER_DEG * cosLat);

  const ring = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    const pLat = Math.max(-89.999, Math.min(89.999, lat + dLat * Math.sin(theta)));
    const pLon = lon + dLon * Math.cos(theta);
    ring.push([pLon, pLat]);
  }
  return ring;
}

/**
 * Convert registry node records into GeoJSON collections for MapLibre:
 * - `pointsGeoJSON`: point markers
 * - `circlesGeoJSON`: uncertainty circles for every node with `position_precision_m > 0`
 */
export function buildRegistryGeoJSON(nodes, selectedNodeId = null) {
  const pointFeatures = [];
  const circleFeatures = [];

  for (const node of nodes || []) {
    if (!Number.isFinite(node?.lat) || !Number.isFinite(node?.lon)) continue;
    const isSelected = Boolean(selectedNodeId && node.id === selectedNodeId);
    const precisionM = Number.isFinite(node.position_precision_m)
      ? node.position_precision_m
      : null;
    const hasLowPrecision = precisionM !== null && precisionM >= LOW_PRECISION_WARNING_M;

    pointFeatures.push({
      type: 'Feature',
      properties: {
        id: node.id,
        source: node.source || 'unknown',
        kind: node.kind || 'unknown',
        infrastructure: Boolean(node.infrastructure),
        selected: isSelected,
        precisionM: precisionM ?? -1,
        hasLowPrecision,
      },
      geometry: {
        type: 'Point',
        coordinates: [node.lon, node.lat],
      },
    });

    if (precisionM !== null && precisionM > 0) {
      circleFeatures.push({
        type: 'Feature',
        properties: {
          id: node.id,
          source: node.source || 'unknown',
          selected: isSelected,
          hasLowPrecision,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [buildUncertaintyCircleRing(node.lat, node.lon, precisionM)],
        },
      });
    }
  }

  return {
    pointsGeoJSON: { type: 'FeatureCollection', features: pointFeatures },
    circlesGeoJSON: { type: 'FeatureCollection', features: circleFeatures },
  };
}

/**
 * Format a node's `last_heard` ISO timestamp into relative + exact UTC text.
 */
export function formatLastHeard(isoString, nowMs = Date.now()) {
  if (!isoString) {
    return { relative: 'Unknown', absolute: null, ageDays: null, isStale: false };
  }
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) {
    return { relative: 'Unknown', absolute: null, ageDays: null, isStale: false };
  }

  const diffMs = Math.max(0, nowMs - ts);
  const diffMin = Math.floor(diffMs / 60_000);
  const diffHr = Math.floor(diffMs / 3_600_000);
  const diffDays = diffMs / 86_400_000;

  let relative;
  if (diffMin < 1) relative = 'just now';
  else if (diffMin < 60) relative = `${diffMin}m ago`;
  else if (diffHr < 48) relative = `${diffHr}h ago`;
  else relative = `${Math.floor(diffDays)}d ago`;

  const d = new Date(ts);
  const pad2 = (n) => String(n).padStart(2, '0');
  const absolute = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC`;

  return {
    relative,
    absolute,
    ageDays: diffDays,
    isStale: diffDays > STALE_NODE_AGE_DAYS,
  };
}

/**
 * Format position uncertainty radius (`position_precision_m`) in metric or imperial.
 */
export function formatPrecision(precisionM, units = 'metric') {
  if (!Number.isFinite(precisionM) || precisionM <= 0) return null;
  if (units === 'imperial') {
    const miles = precisionM / M_PER_MILE;
    if (miles >= 0.2) {
      return `±${miles >= 10 ? miles.toFixed(0) : miles.toFixed(1)} mi`;
    }
    const feet = precisionM * FT_PER_M;
    return `±${feet < 10 ? feet.toFixed(1) : Math.round(feet)} ft`;
  }
  if (precisionM >= 1000) {
    const km = precisionM / 1000;
    return `±${km >= 10 ? km.toFixed(0) : km.toFixed(1)} km`;
  }
  return `±${precisionM < 10 ? precisionM.toFixed(1) : Math.round(precisionM)} m`;
}

/**
 * Format GPS altitude MSL (not antenna height) in metric or imperial.
 */
export function formatAltitudeMsl(altitudeM, units = 'metric') {
  if (!Number.isFinite(altitudeM)) return null;
  if (units === 'imperial') {
    return `${Math.round(altitudeM * FT_PER_M)} ft MSL`;
  }
  return `${Math.round(altitudeM)} m MSL`;
}

const KIND_LABELS = {
  repeater: 'Repeater',
  room_server: 'Room Server',
  companion: 'Companion',
  sensor: 'Sensor',
  router: 'Router',
  router_late: 'Router (Late)',
  router_client: 'Router Client',
  client: 'Client',
  client_mute: 'Client (Mute)',
  client_hidden: 'Client (Hidden)',
  client_base: 'Client Base',
  tracker: 'Tracker',
  lost_and_found: 'Lost & Found',
};

export function formatNodeKind(kind) {
  if (!kind || typeof kind !== 'string') return 'Unknown';
  const key = kind.toLowerCase();
  if (KIND_LABELS[key]) return KIND_LABELS[key];
  return key
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * Summarize radio metadata as a plain-text string, or null if absent.
 */
export function formatRadioSummary(radio) {
  if (!radio || typeof radio !== 'object') return null;
  const parts = [];
  if (Number.isFinite(radio.freq_mhz)) parts.push(`${radio.freq_mhz} MHz`);
  if (Number.isFinite(radio.bw_khz)) parts.push(`BW ${radio.bw_khz} kHz`);
  if (Number.isFinite(radio.sf)) parts.push(`SF${radio.sf}`);
  if (Number.isFinite(radio.cr)) parts.push(`CR${radio.cr}`);
  if (typeof radio.region === 'string' && radio.region.trim()) {
    parts.push(radio.region.trim());
  }
  if (typeof radio.modem_preset === 'string' && radio.modem_preset.trim()) {
    parts.push(radio.modem_preset.trim());
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * Collect unique plain-text attribution credits for every source that currently
 * has visible nodes on the map.
 */
export function getVisibleAttributions(sourcesStatus, enabledSources, nodes) {
  const visibleSourceIds = new Set();
  for (const node of nodes || []) {
    if (node?.source) visibleSourceIds.add(node.source);
  }
  if (sourcesStatus && typeof sourcesStatus === 'object') {
    for (const [id, info] of Object.entries(sourcesStatus)) {
      if (info && info.matched > 0) visibleSourceIds.add(id);
    }
  }
  if (visibleSourceIds.size === 0) return [];

  const byId = new Map((enabledSources || []).map((s) => [s.id, s.attribution]));
  const credits = [];
  const seen = new Set();

  for (const id of visibleSourceIds) {
    const attr = sourcesStatus?.[id]?.attribution || byId.get(id);
    if (typeof attr === 'string' && attr.trim() && !seen.has(attr.trim())) {
      seen.add(attr.trim());
      credits.push(attr.trim());
    }
  }
  return credits;
}
