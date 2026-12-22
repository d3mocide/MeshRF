import React, { useMemo } from 'react';
import * as turf from '@turf/turf';
import OptimizationLayer from '../OptimizationLayer';
import useSimulationStore from '../../../store/useSimulationStore';
import {
  MapMarker,
  useMapEvent,
  useMapGeoJSON,
  useMapImageOverlay,
  useMapLibre,
} from '../MapContext';
import { isRegistryFeatureAtPoint } from './RegistryLayerManager';

function subdivideSegment(lonA, latA, lonB, latB, steps = 32) {
  const totalKm = turf.distance([lonA, latA], [lonB, latB], { units: 'kilometers' });
  if (!Number.isFinite(totalKm) || totalKm < 0.05) {
    return [
      [lonA, latA],
      [lonB, latB],
    ];
  }
  const line = turf.lineString([
    [lonA, latA],
    [lonB, latB],
  ]);
  const coords = [];
  for (let i = 0; i <= steps; i++) {
    coords.push(turf.along(line, (totalKm * i) / steps, { units: 'kilometers' }).geometry.coordinates);
  }
  return coords;
}

const INTERNODE_LINK_LAYERS = [
  {
    id: 'meshrf-internode-casing',
    type: 'line',
    paint: {
      'line-color': 'rgba(9, 9, 11, 0.72)',
      'line-width': 4.5,
    },
  },
  {
    id: 'meshrf-internode-core',
    type: 'line',
    paint: {
      'line-color': ['get', 'color'],
      'line-width': 2.25,
      'line-opacity': 0.9,
    },
  },
];

const OptimizationLayerManager = ({
  active,
  setActive,
  siteAnalysisMode,
  lastClickedLocation,
  setLastClickedLocation,
  onStateUpdate,
  weights,
  simNodes,
  simResults,
  interNodeLinks,
  compositeOverlay,
  units,
}) => {
  const { map, overlayOpacity } = useMapLibre();

  // Multi-Site click handler: adds a candidate node directly on map click
  useMapEvent(
    'click',
    (e) => {
      if (!active || siteAnalysisMode !== 'manual') return;
      if (e.defaultPrevented || isRegistryFeatureAtPoint(map, e.point)) return;
      const loc = { lat: e.lngLat.lat, lng: e.lngLat.lng };
      setLastClickedLocation(loc);
      const currentNodes = useSimulationStore.getState().nodes;
      useSimulationStore.getState().addNode({
        lat: loc.lat,
        lon: loc.lng,
        height: 10,
        name: `Node ${currentNodes.length + 1}`,
      });
    },
    active && siteAnalysisMode === 'manual'
  );

  // Drape multi-site composite PNG onto 3D terrain
  const compositeUrl = compositeOverlay?.image
    ? `data:image/png;base64,${compositeOverlay.image}`
    : null;
  const compositeCoords = useMemo(() => {
    if (!compositeOverlay?.bounds) return null;
    const { north, south, east, west } = compositeOverlay.bounds;
    return [
      [west, north],
      [east, north],
      [east, south],
      [west, south],
    ];
  }, [compositeOverlay]);

  useMapImageOverlay(
    'meshrf-multisite-composite',
    compositeUrl,
    compositeCoords,
    Math.min(0.65, overlayOpacity)
  );

  // Inter-node mesh quality lines
  const linksGeoJSON = useMemo(() => {
    if (!simResults || !interNodeLinks || interNodeLinks.length === 0) {
      return { type: 'FeatureCollection', features: [] };
    }
    const colorMap = {
      viable: '#4ade80',
      degraded: '#facc15',
      blocked: '#f87171',
      unknown: '#a1a1aa',
    };
    const features = interNodeLinks
      .map((link) => {
        const nodeA = simResults[link.node_a_idx];
        const nodeB = simResults[link.node_b_idx];
        if (!nodeA || !nodeB) return null;
        return {
          type: 'Feature',
          properties: {
            color: colorMap[link.status] || '#a1a1aa',
            status: link.status,
          },
          geometry: {
            type: 'LineString',
            coordinates: subdivideSegment(nodeA.lon, nodeA.lat, nodeB.lon, nodeB.lat, 32),
          },
        };
      })
      .filter(Boolean);

    return { type: 'FeatureCollection', features };
  }, [simResults, interNodeLinks]);

  useMapGeoJSON('meshrf-internode-links', linksGeoJSON, INTERNODE_LINK_LAYERS);

  if (!active && !simNodes.length && !compositeOverlay) return null;

  return (
    <>
      <OptimizationLayer
        active={active && siteAnalysisMode === 'auto'}
        setActive={setActive}
        onStateUpdate={onStateUpdate}
        weights={weights}
      />

      {active && siteAnalysisMode === 'manual' && lastClickedLocation && (
        <MapMarker
          lat={lastClickedLocation.lat}
          lng={lastClickedLocation.lng}
          interactive={false}
          html='<div style="width:18px;height:18px;border-radius:50%;border:2px dashed #60a5fa;box-shadow:0 0 8px rgba(96,165,250,0.45);"></div>'
        />
      )}

      {(active || simNodes.length > 0) &&
        simNodes.map((node) => {
          const res =
            simResults && Array.isArray(simResults)
              ? simResults.find(
                  (r) =>
                    Math.abs(r.lat - node.lat) < 0.0001 &&
                    Math.abs(r.lon - node.lon) < 0.0001
                )
              : null;
          const nodeColor = res?.color || '#60a5fa';
          const elevText = res
            ? units === 'imperial'
              ? `${(res.elevation * 3.28084).toFixed(1)} ft`
              : `${res.elevation} m`
            : '';
          const covText = res
            ? units === 'imperial'
              ? `${(res.coverage_area_km2 * 0.386102).toFixed(2)} mi²`
              : `${res.coverage_area_km2} km²`
            : '';

          const popupHtml = `
            <div><strong>${node.name}</strong></div>
            <div style="font-family:monospace;font-size:11px;opacity:.75">${node.lat.toFixed(5)}, ${node.lon.toFixed(5)}</div>
            ${
              res
                ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(128,128,128,0.25);font-size:11px;">
                     <div>Elev: <strong>${elevText}</strong></div>
                     <div>Coverage: <strong>${covText}</strong> (${res.unique_coverage_pct}% unique)</div>
                   </div>`
                : ''
            }
          `;

          return (
            <MapMarker
              key={`sim-${node.id}`}
              lat={node.lat}
              lng={node.lon}
              html={`<div style="
                background:${nodeColor};width:16px;height:16px;border-radius:50%;
                border:2px solid #fff;box-shadow:0 0 10px ${nodeColor};
                display:flex;align-items:center;justify-content:center;
                font-size:9px;font-weight:800;color:#09090b;
              ">${simResults ? '✓' : ''}</div>`}
              popupHtml={popupHtml}
            />
          );
        })}
    </>
  );
};

export default OptimizationLayerManager;
