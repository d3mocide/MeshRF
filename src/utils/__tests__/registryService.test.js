import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  PADDED_MAX_SPAN_DEG,
  boundsContains,
  buildRegistryGeoJSON,
  buildUncertaintyCircleRing,
  fetchRegistryNodes,
  fetchRegistrySources,
  formatAltitudeMsl,
  formatLastHeard,
  formatNodeKind,
  formatPrecision,
  formatRadioSummary,
  getVisibleAttributions,
  normalizeViewportBounds,
  padBounds,
} from '../registryService';

describe('registryService bounds & caching helpers', () => {
  it('normalizes valid viewport bounds and rejects spans > 10 degrees', () => {
    const ok = normalizeViewportBounds({
      south: 45.2,
      west: -123.1,
      north: 45.8,
      east: -122.2,
    });
    expect(ok.tooLarge).toBe(false);
    expect(ok.latSpan).toBeCloseTo(0.6, 6);
    expect(ok.lonSpan).toBeCloseTo(0.9, 6);

    const tooTall = normalizeViewportBounds({
      south: 40,
      west: -123,
      north: 51,
      east: -122,
    });
    expect(tooTall.tooLarge).toBe(true);

    const tooWide = normalizeViewportBounds({
      south: 45,
      west: -130,
      north: 46,
      east: -119,
    });
    expect(tooWide.tooLarge).toBe(true);
  });

  it('rejects zoomed-out multi-world bounds before wrapping longitudes', () => {
    // MapLibre can report unwrapped bounds wider than 360 degrees; modulo 360
    // would otherwise look like a 5-degree box.
    const multiWorld = normalizeViewportBounds({
      south: 44,
      west: -182.5,
      north: 46,
      east: 182.5,
    });
    expect(multiWorld.tooLarge).toBe(true);
  });

  it('handles antimeridian crossing and exact +/-180 edges', () => {
    const crossing = normalizeViewportBounds({
      south: -18,
      west: 178.5,
      north: -16,
      east: -178.5,
    });
    expect(crossing.tooLarge).toBe(false);
    expect(crossing.lonSpan).toBeCloseTo(3.0, 6);

    const edge = normalizeViewportBounds({
      south: 10,
      west: 175,
      north: 12,
      east: 180,
    });
    expect(edge.tooLarge).toBe(false);
    expect(edge.lonSpan).toBeCloseTo(5.0, 6);
  });

  it('pads bounds within PADDED_MAX_SPAN_DEG and checks containment accurately', () => {
    const view = normalizeViewportBounds({
      south: 45.4,
      west: -122.9,
      north: 45.6,
      east: -122.5,
    });
    const padded = padBounds(view, 0.25);
    expect(boundsContains(padded, view)).toBe(true);

    // Small pan inside padded overscan is still contained
    const smallPan = normalizeViewportBounds({
      south: 45.42,
      west: -122.85,
      north: 45.62,
      east: -122.45,
    });
    expect(boundsContains(padded, smallPan)).toBe(true);

    // Larger pan leaves cached box
    const largePan = normalizeViewportBounds({
      south: 45.9,
      west: -122.9,
      north: 46.1,
      east: -122.5,
    });
    expect(boundsContains(padded, largePan)).toBe(false);

    // Near-max span never pads past PADDED_MAX_SPAN_DEG
    const wide = normalizeViewportBounds({
      south: 40,
      west: -129,
      north: 49.5,
      east: -119.5,
    });
    const widePadded = padBounds(wide, 0.25);
    expect(widePadded.north - widePadded.south).toBeLessThanOrEqual(
      PADDED_MAX_SPAN_DEG + 1e-6
    );
    expect(widePadded.east - widePadded.west).toBeLessThanOrEqual(
      PADDED_MAX_SPAN_DEG + 1e-6
    );
  });

  it('checks antimeridian containment accurately', () => {
    const outer = { south: -20, west: 178, north: -15, east: -178 };
    expect(
      boundsContains(outer, { south: -19, west: 179, north: -16, east: -179 })
    ).toBe(true);
    expect(
      boundsContains(outer, { south: -19, west: -179.5, north: -16, east: -178.5 })
    ).toBe(true);
    expect(
      boundsContains(outer, { south: -19, west: 177, north: -16, east: 179 })
    ).toBe(false);
  });
});

describe('registryService API client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fetches enabled/disabled sources list', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          sources: [
            { id: 'meshcore', label: 'MeshCore', attribution: 'MeshCore map', enabled: true },
            { id: 'meshtastic', label: 'Meshtastic', attribution: 'meshmap.net', enabled: false },
          ],
        }),
      }))
    );

    const res = await fetchRegistrySources();
    expect(fetch).toHaveBeenCalledWith('/api/nodes/registry/sources', { signal: undefined });
    expect(res.sources).toHaveLength(2);
    expect(res.sources[0].enabled).toBe(true);
  });

  it('builds query params and parses node response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          nodes: [{ id: 'meshcore:abc', source: 'meshcore', lat: 45.5, lon: -122.6 }],
          count: 1,
          truncated: false,
          sources: { meshcore: { status: 'ok', matched: 1, attribution: 'MeshCore map' } },
        }),
      }))
    );

    const res = await fetchRegistryNodes({
      south: 45.1,
      west: -123.0,
      north: 45.9,
      east: -122.0,
      sources: ['meshcore'],
      infraOnly: true,
      maxAgeDays: 30,
    });

    const url = fetch.mock.calls[0][0];
    expect(url).toContain('/api/nodes/registry?');
    expect(url).toContain('sources=meshcore');
    expect(url).toContain('infra_only=true');
    expect(url).toContain('max_age_days=30');
    expect(res.nodes).toHaveLength(1);
    expect(res.truncated).toBe(false);
  });

  it('classifies 422 area-too-large and 429 rate-limit errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 422,
        statusText: 'Unprocessable Entity',
        json: async () => ({ detail: 'Area too large (max 10 degrees per side); zoom in.' }),
      }))
    );
    await expect(
      fetchRegistryNodes({ south: 30, west: -130, north: 50, east: -110 })
    ).rejects.toMatchObject({ code: 'AREA_TOO_LARGE', status: 422 });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
        json: async () => ({ detail: 'Rate limit exceeded' }),
      }))
    );
    await expect(
      fetchRegistryNodes({ south: 45, west: -123, north: 46, east: -122 })
    ).rejects.toMatchObject({ code: 'RATE_LIMITED', status: 429 });
  });
});

describe('registryService GeoJSON & formatting helpers', () => {
  it('builds point features and uncertainty circles for nodes with precision', () => {
    const nodes = [
      {
        id: 'meshcore:1',
        source: 'meshcore',
        kind: 'repeater',
        infrastructure: true,
        lat: 45.5339,
        lon: -122.836,
        position_precision_m: 55.7,
      },
      {
        id: 'meshtastic:2',
        source: 'meshtastic',
        kind: 'router',
        infrastructure: true,
        lat: 45.52,
        lon: -122.68,
        position_precision_m: 2915.0,
      },
      {
        id: 'meshtastic:3',
        source: 'meshtastic',
        kind: 'client',
        infrastructure: false,
        lat: 45.51,
        lon: -122.65,
        position_precision_m: null,
      },
    ];

    const { pointsGeoJSON, circlesGeoJSON } = buildRegistryGeoJSON(nodes, 'meshtastic:2');
    expect(pointsGeoJSON.features).toHaveLength(3);
    expect(circlesGeoJSON.features).toHaveLength(2);

    const meshcorePt = pointsGeoJSON.features[0];
    expect(meshcorePt.properties.hasLowPrecision).toBe(false);
    expect(meshcorePt.properties.selected).toBe(false);

    const meshtasticPt = pointsGeoJSON.features[1];
    expect(meshtasticPt.properties.hasLowPrecision).toBe(true);
    expect(meshtasticPt.properties.selected).toBe(true);

    // Ring is closed and centered near node
    const ring = buildUncertaintyCircleRing(45.52, -122.68, 2915.0, 24);
    expect(ring).toHaveLength(25);
    expect(ring[0][0]).toBeCloseTo(ring[24][0], 6);
    expect(ring[0][1]).toBeCloseTo(ring[24][1], 6);
  });

  it('formats last_heard relative and UTC time', () => {
    const now = Date.parse('2026-12-22T06:30:00Z');
    expect(formatLastHeard('2026-12-22T06:29:40Z', now).relative).toBe('just now');
    expect(formatLastHeard('2026-12-22T06:03:00Z', now)).toMatchObject({
      relative: '27m ago',
      absolute: '2026-12-22 06:03 UTC',
      isStale: false,
    });
    expect(formatLastHeard('2026-12-21T06:30:00Z', now).relative).toBe('24h ago');
    expect(formatLastHeard('2026-12-10T06:30:00Z', now)).toMatchObject({
      relative: '12d ago',
      isStale: true,
    });
    expect(formatLastHeard(null, now).relative).toBe('Unknown');
  });

  it('formats precision, altitude, kind, radio summary, and visible attributions', () => {
    expect(formatPrecision(5.6, 'metric')).toBe('±5.6 m');
    expect(formatPrecision(55.7, 'metric')).toBe('±56 m');
    expect(formatPrecision(2915, 'metric')).toBe('±2.9 km');
    expect(formatPrecision(55.7, 'imperial')).toBe('±183 ft');
    expect(formatPrecision(2915, 'imperial')).toBe('±1.8 mi');
    expect(formatPrecision(null, 'metric')).toBeNull();

    expect(formatAltitudeMsl(142, 'metric')).toBe('142 m MSL');
    expect(formatAltitudeMsl(100, 'imperial')).toBe('328 ft MSL');

    expect(formatNodeKind('room_server')).toBe('Room Server');
    expect(formatNodeKind('router_late')).toBe('Router (Late)');
    expect(formatRadioSummary({ freq_mhz: 910.525, bw_khz: 62.5, sf: 7, cr: 5 })).toBe(
      '910.525 MHz · BW 62.5 kHz · SF7 · CR5'
    );
    expect(formatRadioSummary({ region: 'US', modem_preset: 'LONG_FAST' })).toBe(
      'US · LONG_FAST'
    );
    expect(formatRadioSummary(null)).toBeNull();

    const credits = getVisibleAttributions(
      {
        meshcore: { status: 'ok', matched: 5, attribution: 'MeshCore map (map.meshcore.dev)' },
        meshtastic: { status: 'ok', matched: 0, attribution: 'meshmap.net' },
      },
      [
        { id: 'meshcore', attribution: 'MeshCore map (map.meshcore.dev)' },
        { id: 'meshtastic', attribution: 'meshmap.net' },
      ],
      [{ id: 'meshcore:1', source: 'meshcore' }]
    );
    expect(credits).toEqual(['MeshCore map (map.meshcore.dev)']);
  });
});
