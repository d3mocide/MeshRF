/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef } from 'react';
import { useMapGeoJSON, useMapLibre } from '../MapContext';
import { buildRegistryGeoJSON, SOURCE_COLORS } from '../../../utils/registryService';

export const REGISTRY_CIRCLE_SOURCE_ID = 'meshrf-registry-circles';
export const REGISTRY_POINT_SOURCE_ID = 'meshrf-registry-points';
export const REGISTRY_POINT_LAYER_ID = 'meshrf-registry-point-core';

const SOURCE_COLOR_EXPR = [
  'match',
  ['get', 'source'],
  'meshcore',
  SOURCE_COLORS.meshcore,
  'meshtastic',
  SOURCE_COLORS.meshtastic,
  SOURCE_COLORS.default,
];

const CIRCLE_LAYERS = [
  {
    id: 'meshrf-registry-circle-fill',
    type: 'fill',
    paint: {
      'fill-color': SOURCE_COLOR_EXPR,
      'fill-opacity': [
        'case',
        ['boolean', ['get', 'selected'], false],
        0.2,
        ['boolean', ['get', 'hasLowPrecision'], false],
        0.06,
        0.11,
      ],
    },
  },
  {
    id: 'meshrf-registry-circle-outline',
    type: 'line',
    paint: {
      'line-color': SOURCE_COLOR_EXPR,
      'line-width': ['case', ['boolean', ['get', 'selected'], false], 2.25, 1.1],
      'line-opacity': ['case', ['boolean', ['get', 'selected'], false], 0.95, 0.5],
      'line-dasharray': [3, 2],
    },
  },
];

const POINT_LAYERS = [
  {
    id: 'meshrf-registry-point-selected',
    type: 'circle',
    filter: ['==', ['get', 'selected'], true],
    paint: {
      'circle-radius': 11,
      'circle-color': 'rgba(0, 0, 0, 0)',
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 2.5,
      'circle-stroke-opacity': 0.95,
    },
  },
  {
    id: REGISTRY_POINT_LAYER_ID,
    type: 'circle',
    paint: {
      'circle-radius': [
        'case',
        ['boolean', ['get', 'selected'], false],
        7.5,
        ['boolean', ['get', 'infrastructure'], true],
        5.5,
        3.75,
      ],
      'circle-color': SOURCE_COLOR_EXPR,
      'circle-opacity': [
        'case',
        ['boolean', ['get', 'infrastructure'], true],
        0.95,
        0.72,
      ],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': [
        'case',
        ['boolean', ['get', 'infrastructure'], true],
        1.75,
        1.0,
      ],
    },
  },
];

const EMPTY_COLLECTION = { type: 'FeatureCollection', features: [] };

/**
 * Helper for tool click handlers (Link, Viewshed, RF Coverage, Optimization) so
 * clicking a public registry node inspects that node instead of dropping a pin.
 */
export function isRegistryFeatureAtPoint(map, point) {
  if (!map || !point) return false;
  try {
    if (!map.getLayer(REGISTRY_POINT_LAYER_ID)) return false;
    const hits = map.queryRenderedFeatures(point, {
      layers: [REGISTRY_POINT_LAYER_ID],
    });
    return hits.length > 0;
  } catch {
    return false;
  }
}

const RegistryLayerManager = ({
  active,
  nodes,
  selectedNode,
  onSelectNode,
}) => {
  const { map, styleVersion } = useMapLibre();
  const onSelectRef = useRef(onSelectNode);
  const nodesByIdRef = useRef(new Map());

  const nodesById = useMemo(() => {
    const m = new Map();
    for (const node of nodes || []) {
      if (node?.id) m.set(node.id, node);
    }
    return m;
  }, [nodes]);

  useEffect(() => {
    onSelectRef.current = onSelectNode;
  }, [onSelectNode]);

  useEffect(() => {
    nodesByIdRef.current = nodesById;
  }, [nodesById]);

  const { pointsGeoJSON, circlesGeoJSON } = useMemo(() => {
    if (!active || !nodes || nodes.length === 0) {
      return {
        pointsGeoJSON: EMPTY_COLLECTION,
        circlesGeoJSON: EMPTY_COLLECTION,
      };
    }
    return buildRegistryGeoJSON(nodes, selectedNode?.id ?? null);
  }, [active, nodes, selectedNode?.id]);

  // Mount circles before points so markers always sit on top of uncertainty rings.
  useMapGeoJSON(REGISTRY_CIRCLE_SOURCE_ID, circlesGeoJSON, CIRCLE_LAYERS);
  useMapGeoJSON(REGISTRY_POINT_SOURCE_ID, pointsGeoJSON, POINT_LAYERS);

  useEffect(() => {
    if (!map || !active || styleVersion === 0) return undefined;

    const handlePointClick = (e) => {
      const feature = e.features?.[0];
      if (!feature) return;
      e.preventDefault();
      const node = nodesByIdRef.current.get(feature.properties?.id);
      if (node) {
        onSelectRef.current?.(node);
      }
    };

    const handleMapClick = (e) => {
      if (e.defaultPrevented) return;
      if (isRegistryFeatureAtPoint(map, e.point)) return;
      onSelectRef.current?.(null);
    };

    const handleMouseEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };

    const handleMouseLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    map.on('click', REGISTRY_POINT_LAYER_ID, handlePointClick);
    map.on('click', handleMapClick);
    map.on('mouseenter', REGISTRY_POINT_LAYER_ID, handleMouseEnter);
    map.on('mouseleave', REGISTRY_POINT_LAYER_ID, handleMouseLeave);

    return () => {
      map.off('click', REGISTRY_POINT_LAYER_ID, handlePointClick);
      map.off('click', handleMapClick);
      map.off('mouseenter', REGISTRY_POINT_LAYER_ID, handleMouseEnter);
      map.off('mouseleave', REGISTRY_POINT_LAYER_ID, handleMouseLeave);
      try {
        map.getCanvas().style.cursor = '';
      } catch {
        // Map already removed
      }
    };
  }, [map, active, styleVersion]);

  return null;
};

export default RegistryLayerManager;
