import { useMemo, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import * as turf from '@turf/turf';
import { useMapGeoJSON, useMapLibre } from '../MapContext';
import { createLinkBeam3DLayer } from '../LinkBeam3DLayer';

const LINK_SOURCE = 'meshrf-link-line';
const FRESNEL_SOURCE = 'meshrf-link-fresnel';

const LINK_LAYERS = [
  {
    id: 'meshrf-link-casing',
    type: 'line',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': 'rgba(9, 9, 11, 0.85)',
      'line-width': 6.5,
    },
  },
  {
    id: 'meshrf-link-core',
    type: 'line',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#4ade80',
      'line-width': 3.5,
    },
  },
];

const FRESNEL_LAYERS = [
  {
    id: 'meshrf-fresnel-fill',
    type: 'fill',
    paint: {
      'fill-color': '#60a5fa',
      'fill-opacity': 0.12,
    },
  },
  {
    id: 'meshrf-fresnel-outline',
    type: 'line',
    paint: {
      'line-color': '#60a5fa',
      'line-width': 1.25,
      'line-dasharray': [4, 4],
      'line-opacity': 0.85,
    },
  },
];

/**
 * Subdivide a 2-point link into intermediate vertices so MapLibre drapes it
 * smoothly over 3D terrain ridges instead of clipping straight through peaks.
 */
function subdivideLink(p1, p2, steps = 64) {
  const start = turf.point([p1.lng, p1.lat]);
  const end = turf.point([p2.lng, p2.lat]);
  const totalKm = turf.distance(start, end, { units: 'kilometers' });
  if (!Number.isFinite(totalKm) || totalKm < 0.05) {
    return [
      [p1.lng, p1.lat],
      [p2.lng, p2.lat],
    ];
  }
  const line = turf.lineString([
    [p1.lng, p1.lat],
    [p2.lng, p2.lat],
  ]);
  const coords = [];
  for (let i = 0; i <= steps; i++) {
    const pt = turf.along(line, (totalKm * i) / steps, { units: 'kilometers' });
    coords.push(pt.geometry.coordinates);
  }
  return coords;
}

const LinkPolyline = ({ positions, color, dashArray, fresnelPolygon, isObstructed, profileWithStats }) => {
  const { map, styleVersion, is3D } = useMapLibre();
  const beamLayerRef = useRef(null);

  const lineGeoJSON = useMemo(() => {
    if (!positions || positions.length < 2) {
      return { type: 'FeatureCollection', features: [] };
    }
    const coords =
      positions.length === 2
        ? subdivideLink(positions[0], positions[1], 64)
        : positions.map((p) => [p.lng, p.lat]);

    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: coords,
          },
        },
      ],
    };
  }, [positions]);

  const fresnelGeoJSON = useMemo(() => {
    if (!fresnelPolygon || fresnelPolygon.length < 3) {
      return { type: 'FeatureCollection', features: [] };
    }
    const ring = fresnelPolygon.map(([lat, lng]) => [lng, lat]);
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ring.push(first);
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [ring],
          },
        },
      ],
    };
  }, [fresnelPolygon]);

  useMapGeoJSON(FRESNEL_SOURCE, fresnelGeoJSON, FRESNEL_LAYERS);
  useMapGeoJSON(LINK_SOURCE, lineGeoJSON, LINK_LAYERS);

  useEffect(() => {
    if (!map || styleVersion === 0 || !map.getStyle()) return;
    const groundOpacity = is3D ? 0.35 : 1.0;
    if (map.getLayer('meshrf-link-casing')) {
      map.setPaintProperty('meshrf-link-casing', 'line-opacity', is3D ? 0.25 : 0.85);
    }
    if (map.getLayer('meshrf-link-core')) {
      map.setPaintProperty('meshrf-link-core', 'line-color', color);
      map.setPaintProperty('meshrf-link-core', 'line-opacity', groundOpacity);
      map.setPaintProperty(
        'meshrf-link-core',
        'line-dasharray',
        dashArray ? [3, 2.5] : undefined
      );
    }
    if (map.getLayer('meshrf-fresnel-fill')) {
      map.setPaintProperty(
        'meshrf-fresnel-fill',
        'fill-color',
        isObstructed ? '#f87171' : '#60a5fa'
      );
      map.setPaintProperty(
        'meshrf-fresnel-fill',
        'fill-opacity',
        isObstructed ? 0.2 : 0.1
      );
    }
    if (map.getLayer('meshrf-fresnel-outline')) {
      map.setPaintProperty(
        'meshrf-fresnel-outline',
        'line-color',
        isObstructed ? '#f87171' : '#60a5fa'
      );
    }
  }, [map, styleVersion, is3D, color, dashArray, isObstructed]);

  // Mount/unmount true 3D airborne radio beam + clearance curtain in 3D mode
  useEffect(() => {
    if (!map || styleVersion === 0 || !map.getStyle() || !is3D) return;
    const layerId = 'meshrf-link-beam-3d';
    const layer = createLinkBeam3DLayer(layerId);
    beamLayerRef.current = layer;

    try {
      if (map.getLayer(layerId)) map.removeLayer(layerId);
      map.addLayer(layer);
      layer.updateData({
        profileWithStats,
        positions,
        color,
        exaggeration: map.getTerrain()?.exaggeration ?? 1.5,
      });
    } catch (err) {
      console.warn('3D Link Beam layer mount skipped:', err);
    }

    return () => {
      beamLayerRef.current = null;
      if (map && map.getStyle() && map.getLayer(layerId)) {
        try {
          map.removeLayer(layerId);
        } catch {
          // ignore teardown race
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, styleVersion, is3D]);

  // Update 3D beam geometry whenever profile, endpoints, or color change
  useEffect(() => {
    if (!is3D || !beamLayerRef.current || !map) return;
    beamLayerRef.current.updateData({
      profileWithStats,
      positions,
      color,
      exaggeration: map.getTerrain()?.exaggeration ?? 1.5,
    });
  }, [is3D, map, profileWithStats, positions, color]);

  return null;
};

LinkPolyline.propTypes = {
  positions: PropTypes.arrayOf(
    PropTypes.shape({
      lat: PropTypes.number.isRequired,
      lng: PropTypes.number.isRequired,
    })
  ).isRequired,
  color: PropTypes.string.isRequired,
  dashArray: PropTypes.string,
  fresnelPolygon: PropTypes.array,
  isObstructed: PropTypes.bool,
  profileWithStats: PropTypes.array,
};

export default LinkPolyline;
