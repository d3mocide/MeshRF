// MapLibre GL JS basemap styles + 3D DEM / hillshade integration.
//
// CARTO tiles go through the same-origin `/basemaps` proxy (nginx in prod,
// Vite in dev) so CARTO_API_KEY never reaches the browser.
// Visual 3D terrain & hillshade use AWS Open Data Mapzen Terrarium tiles
// (free, zero API key, global CDN-cached, CORS enabled) so 3D mountains load
// instantaneously without saturating rf-engine's single worker.
// All RF physics (ITM, Viewshed, Link Profile, Site Analysis) continues to
// sample rf-engine's exact local full-resolution GeoTIFF DEMs.

const CARTO_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>';

const ESRI_TOPO_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Esri, USGS, NOAA';

const ESRI_IMAGERY_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics';

const DEM_SOURCE_ID = 'meshrf-dem';
const HILLSHADE_LAYER_ID = 'meshrf-hillshade';

export const BASEMAP_OPTIONS = [
  { id: 'dark', label: 'CARTO Dark' },
  { id: 'dark_green', label: 'Dark Relief' },
  { id: 'vector_liberty', label: 'Vector Topo (3D)' },
  { id: 'vector_positron', label: 'Vector Light' },
  { id: 'light', label: 'CARTO Voyager' },
  { id: 'topo', label: 'Esri Topo' },
  { id: 'topo_dark', label: 'Esri Topo Dark' },
  { id: 'satellite', label: 'Satellite' },
];

function makeRasterStyle({ tiles, attribution, paint = {}, overlayTiles = null, bg = '#09090b' }) {
  const sources = {
    'base-raster': {
      type: 'raster',
      tiles,
      tileSize: 256,
      attribution,
      maxzoom: 19,
    },
  };

  const layers = [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': bg },
    },
    {
      id: 'base-raster-layer',
      type: 'raster',
      source: 'base-raster',
      paint,
    },
  ];

  if (overlayTiles) {
    sources['base-labels'] = {
      type: 'raster',
      tiles: overlayTiles,
      tileSize: 256,
      maxzoom: 19,
    };
    layers.push({
      id: 'base-labels-layer',
      type: 'raster',
      source: 'base-labels',
      paint: { 'raster-opacity': 0.85 },
    });
  }

  return {
    version: 8,
    sources,
    layers,
  };
}

export function getMapStyleSpec(styleId) {
  switch (styleId) {
    case 'vector_liberty':
      return 'https://tiles.openfreemap.org/styles/liberty';
    case 'vector_positron':
      return 'https://tiles.openfreemap.org/styles/positron';
    case 'light':
      return makeRasterStyle({
        tiles: ['/basemaps/rastertiles/voyager/{z}/{x}/{y}@2x.png'],
        attribution: CARTO_ATTRIBUTION,
        bg: '#f4f5f7',
      });
    case 'topo':
      return makeRasterStyle({
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        ],
        attribution: ESRI_TOPO_ATTRIBUTION,
        bg: '#ebe9e1',
      });
    case 'topo_dark':
      return makeRasterStyle({
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        ],
        attribution: ESRI_TOPO_ATTRIBUTION,
        paint: {
          'raster-brightness-max': 0.44,
          'raster-saturation': -0.35,
          'raster-contrast': 0.25,
        },
        bg: '#09090b',
      });
    case 'satellite':
      return makeRasterStyle({
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        overlayTiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        attribution: ESRI_IMAGERY_ATTRIBUTION,
        bg: '#09090b',
      });
    case 'dark_green':
      return makeRasterStyle({
        tiles: ['/basemaps/dark_all/{z}/{x}/{y}@2x.png'],
        attribution: CARTO_ATTRIBUTION,
        paint: {
          'raster-brightness-min': 0.04,
          'raster-contrast': 0.08,
        },
        bg: '#09090b',
      });
    case 'dark':
    default:
      return makeRasterStyle({
        tiles: ['/basemaps/dark_all/{z}/{x}/{y}@2x.png'],
        attribution: CARTO_ATTRIBUTION,
        bg: '#09090b',
      });
  }
}

/**
 * Attach local DEM source (`/api/tiles/{z}/{x}/{y}.png`) and configure
 * 3D terrain + optional hillshade on the active MapLibre style.
 */
export function applyTerrainAndHillshade(map, { is3D, showHillshade, isDark }) {
  if (!map || !map.getStyle()) return;

  const needsDem = is3D || showHillshade;

  try {
    if (needsDem && !map.getSource(DEM_SOURCE_ID)) {
      map.addSource(DEM_SOURCE_ID, {
        type: 'raster-dem',
        tiles: [
          'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
        ],
        tileSize: 256,
        encoding: 'terrarium',
        minzoom: 2,
        maxzoom: 14,
      });
    }

    // Hillshade layer
    if (showHillshade) {
      if (!map.getLayer(HILLSHADE_LAYER_ID)) {
        const styleLayers = map.getStyle()?.layers || [];
        const firstLabel = styleLayers.find(
          (l) => l.type === 'symbol' || l.id === 'base-labels-layer'
        );
        map.addLayer(
          {
            id: HILLSHADE_LAYER_ID,
            type: 'hillshade',
            source: DEM_SOURCE_ID,
            paint: {
              'hillshade-exaggeration': isDark ? 0.6 : 0.4,
              'hillshade-shadow-color': isDark ? '#000000' : '#475569',
              'hillshade-highlight-color': isDark ? 'rgba(148, 163, 184, 0.28)' : '#ffffff',
              'hillshade-accent-color': isDark ? '#1e293b' : '#94a3b8',
            },
          },
          firstLabel?.id
        );
      } else {
        map.setLayoutProperty(HILLSHADE_LAYER_ID, 'visibility', 'visible');
        map.setPaintProperty(HILLSHADE_LAYER_ID, 'hillshade-exaggeration', isDark ? 0.6 : 0.4);
        map.setPaintProperty(
          HILLSHADE_LAYER_ID,
          'hillshade-shadow-color',
          isDark ? '#000000' : '#475569'
        );
        map.setPaintProperty(
          HILLSHADE_LAYER_ID,
          'hillshade-highlight-color',
          isDark ? 'rgba(148, 163, 184, 0.28)' : '#ffffff'
        );
        map.setPaintProperty(
          HILLSHADE_LAYER_ID,
          'hillshade-accent-color',
          isDark ? '#1e293b' : '#94a3b8'
        );
      }
    } else if (map.getLayer(HILLSHADE_LAYER_ID)) {
      map.setLayoutProperty(HILLSHADE_LAYER_ID, 'visibility', 'none');
    }

    // 3D Terrain
    if (is3D) {
      map.setTerrain({ source: DEM_SOURCE_ID, exaggeration: 1.5 });
      if (typeof map.setSky === 'function') {
        map.setSky({
          'sky-color': isDark ? '#09090b' : '#dbeafe',
          'sky-horizon-blend': 0.85,
          'horizon-color': isDark ? '#09090b' : '#e2e8f0',
          'horizon-fog-blend': 0.85,
          'fog-color': isDark ? '#09090b' : '#e2e8f0',
          'fog-ground-blend': 0.85,
        });
      }
    } else {
      map.setTerrain(null);
    }
  } catch (err) {
    console.warn('Terrain/hillshade update deferred:', err);
  }
}
