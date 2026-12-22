import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { ScatterplotLayer } from '@deck.gl/layers';

// Context & Stores
import { useRF } from '../../context/RFContext';
import useSimulationStore from '../../store/useSimulationStore';

// Hooks
import { useLinkTool } from './hooks/useLinkTool';
import { useViewshedTool } from '../../hooks/useViewshedTool';
import { useRFCoverageTool } from '../../hooks/useRFCoverageTool';
import { useMapEventHandlers } from './hooks/useMapEventHandlers';

// Layers & Managers
import DeckGLOverlay from './DeckGLOverlay';
import WasmViewshedLayer from './WasmViewshedLayer';
import LinkLayerManager from './layers/LinkLayerManager';
import ViewshedLayerManager from './layers/ViewshedLayerManager';
import CoverageLayerManager from './layers/CoverageLayerManager';
import OptimizationLayerManager from './layers/OptimizationLayerManager';

// Controls & UI
import LocateControl from './Controls/LocateControl';
import MapToolbar from './UI/MapToolbar';
import MapBottomBar from './UI/MapBottomBar';
import GuidanceOverlays from './UI/GuidanceOverlays';
import SiteAnalysisPanel from './UI/SiteAnalysisPanel';
import SiteAnalysisResultsPanel from './UI/SiteAnalysisResultsPanel';
import BatchNodesPanelWrapper from './Controls/BatchNodesPanelWrapper';

// Runtime config
import { getRuntimeNumber } from '../../utils/runtimeConfig';

const FALLBACK_MAP_LAT = 45.5152;
const FALLBACK_MAP_LNG = -122.6784;
const FALLBACK_MAP_ZOOM = 13;

const cartoTiles = (style) => `/basemaps/${style}/{z}/{x}/{y}{r}.png`;

const CARTO_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';
const ESRI_TOPO_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, iPC, USGS, FAO, NPS, NRCAN, GeoBase, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), and the GIS User Community';
const ESRI_IMAGERY_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community';

const MAP_STYLES = {
  dark: { url: cartoTiles('dark_all'), attribution: CARTO_ATTRIBUTION },
  dark_green: {
    url: cartoTiles('rastertiles/voyager'),
    attribution: CARTO_ATTRIBUTION,
    className: 'dark-mode-tiles',
  },
  light: { url: cartoTiles('rastertiles/voyager'), attribution: CARTO_ATTRIBUTION },
  topo: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: ESRI_TOPO_ATTRIBUTION,
  },
  topo_dark: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: ESRI_TOPO_ATTRIBUTION,
    className: 'dark-mode-tiles',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: ESRI_IMAGERY_ATTRIBUTION,
  },
};

const customMarkerIcon = L.divIcon({
  html: `
    <svg width="25" height="41" viewBox="0 0 25 41" xmlns="http://www.w3.org/2000/svg">
      <path d="M12.5 0C5.6 0 0 5.6 0 12.5c0 8.4 12.5 28.5 12.5 28.5S25 20.9 25 12.5C25 5.6 19.4 0 12.5 0z"
            fill="#60a5fa" stroke="#09090b" stroke-width="1.5"/>
      <circle cx="12.5" cy="12.5" r="4.5" fill="#09090b"/>
    </svg>
  `,
  className: 'custom-marker-icon',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [0, -41],
});

L.Marker.prototype.options.icon = customMarkerIcon;

const MapInstanceTracker = ({ setMap, onCursorMove }) => {
  const map = useMap();
  useEffect(() => {
    if (map) setMap(map);
  }, [map, setMap]);

  useMapEvents({
    mousemove(e) {
      onCursorMove({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });

  return null;
};

const MapComponent = () => {
  const {
    isMobile,
    toolMode,
    setToolMode,
    mapStyle,
    units,
    viewshedMaxDist,
    setViewshedMaxDist,
    batchNodes,
    setBatchNodes,
    showBatchPanel,
    setShowBatchPanel,
    setEditMode,
  } = useRF();

  const {
    nodes: simNodes,
    results: simResults,
    compositeOverlay,
    interNodeLinks,
    totalUniqueCoverageKm2,
  } = useSimulationStore();

  const [map, setMap] = useState(null);
  const [cursorCoords, setCursorCoords] = useState(null);
  const [hoveredRF, setHoveredRF] = useState(null);

  // Viewshed State
  const [viewshedObserver, setViewshedObserver] = useState(null);
  const {
    runAnalysis: runViewshedAnalysis,
    resultLayer: viewshedLayer,
    isCalculating: isViewshedCalculating,
    progress: viewshedProgress,
    clear: clearViewshed,
  } = useViewshedTool(toolMode === 'viewshed');

  // RF Coverage State
  const [rfObserver, setRfObserver] = useState(null);
  const {
    runAnalysis: runRFAnalysis,
    resultLayer: rfResultLayer,
    isCalculating: isRFCalculating,
    clear: clearRFCoverage,
  } = useRFCoverageTool(toolMode === 'rf_coverage');

  // Optimization State
  const [optimizeState, setOptimizeState] = useState({
    startPoint: null,
    endPoint: null,
    ghostNodes: [],
    loading: false,
  });
  const [siteAnalysisMode, setSiteAnalysisMode] = useState('auto');
  const [lastClickedLocation, setLastClickedLocation] = useState(null);
  const [siteSelectionWeights, setSiteSelectionWeights] = useState({
    elevation: 0.5,
    prominence: 0.3,
    fresnel: 0.2,
  });
  const [showAnalysisResults, setShowAnalysisResults] = useState(false);

  // Link Tool Hook
  const {
    nodes,
    setNodes,
    linkStats,
    setLinkStats,
    isLinkLocked,
    setIsLinkLocked,
    selectedBatchNodes,
    propagationSettings,
    setPropagationSettings,
    budget,
    distance,
    handleNodeSelect,
    reset: resetLinkTool,
  } = useLinkTool();

  // Guidance Help State
  const [viewshedHelp, setViewshedHelp] = useState(false);
  const [rfHelp, setRFHelp] = useState(false);
  const [linkHelp, setLinkHelp] = useState(false);
  const [elevationHelp, setElevationHelp] = useState(false);

  useEffect(() => {
    if (simResults && simResults.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShowAnalysisResults(true);
    }
  }, [simResults]);

  const resetToolState = useCallback(() => {
    resetLinkTool();
    setViewshedObserver(null);
    setRfObserver(null);
    setHoveredRF(null);
    setLastClickedLocation(null);
    useSimulationStore.getState().reset();
    setShowAnalysisResults(false);
    setEditMode('GLOBAL');
  }, [resetLinkTool, setEditMode]);

  // Global keyboard shortcuts (1-4 switch tools, Escape clears active help/mode)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const keyMap = { '1': 'link', '2': 'optimize', '3': 'viewshed', '4': 'rf_coverage' };
      if (keyMap[e.key]) {
        resetToolState();
        setToolMode(keyMap[e.key]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resetToolState, setToolMode]);

  const handleOptimizationStateUpdate = useCallback((state) => {
    setOptimizeState(state);
    if (state.showResults !== undefined) {
      setShowAnalysisResults(state.showResults);
    }
  }, []);

  const handleJumpToLocation = useCallback(
    (lat, lng, zoom = 14) => {
      if (map) {
        map.flyTo([lat, lng], zoom, { duration: 1.2 });
      }
    },
    [map]
  );

  const currentStyle = MAP_STYLES[mapStyle] || MAP_STYLES.dark_green;

  const deckLayers = useMemo(() => {
    const layers = [];

    if (toolMode === 'viewshed' && viewshedLayer?.data) {
      const { width, height, data, bounds } = viewshedLayer;
      const rgbaData = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < width * height; i++) {
        rgbaData[i * 4] = data[i];
        rgbaData[i * 4 + 1] = 0;
        rgbaData[i * 4 + 2] = 0;
        rgbaData[i * 4 + 3] = 255;
      }
      layers.push(
        new WasmViewshedLayer({
          id: 'wasm-viewshed-layer-stitched',
          image: new ImageData(rgbaData, width, height),
          bounds: [bounds.west, bounds.south, bounds.east, bounds.north],
          opacity: 0.6,
          showShadows: false,
          observer: viewshedLayer.observerCoords
            ? [
                viewshedLayer.observerCoords.x / width,
                1.0 - viewshedLayer.observerCoords.y / height,
              ]
            : [0.5, 0.5],
          radius: viewshedLayer.radiusPixels ? viewshedLayer.radiusPixels / width : 0.0,
        })
      );
    }

    if (toolMode === 'rf_coverage' && rfResultLayer?.data) {
      const { width, height, data, rfParams, bounds } = rfResultLayer;
      const { west, south, east, north } = bounds;
      const points = [];
      const latStep = (north - south) / height;
      const lonStep = (east - west) / width;
      const bwHz = (rfParams?.bw || 125) * 1000;
      const noiseFloor = -174 + 10 * Math.log10(bwHz);
      const sensitivity = rfParams?.rxSensitivity || -120;
      const NO_DATA = -999.0;

      for (let i = 0; i < data.length; i++) {
        const rssi = data[i];
        if (rssi <= NO_DATA + 1) continue;

        const y = Math.floor(i / width);
        const x = i % width;
        const pLat = north - (y + 0.5) * latStep;
        const pLon = west + (x + 0.5) * lonStep;

        points.push({
          position: [pLon, pLat],
          rssi,
          margin: rssi - sensitivity,
          snr: rssi - noiseFloor,
        });
      }

      layers.push(
        new ScatterplotLayer({
          id: 'rf-coverage-dots',
          data: points,
          pickable: true,
          opacity: 0.65,
          stroked: false,
          filled: true,
          radiusScale: 1,
          radiusMinPixels: 2,
          radiusMaxPixels: 6,
          getPosition: (d) => d.position,
          onHover: (info) => {
            if (info?.object) {
              setHoveredRF({
                x: info.x,
                y: info.y,
                rssi: info.object.rssi,
                margin: info.object.margin,
                snr: info.object.snr,
              });
            } else {
              setHoveredRF(null);
            }
          },
          getFillColor: (d) => {
            if (d.margin > 20) return [0, 255, 65, 200];
            if (d.margin > 10) return [100, 255, 0, 200];
            if (d.margin > 5) return [255, 255, 0, 200];
            if (d.margin > 0) return [255, 120, 0, 180];
            return [100, 0, 255, 120];
          },
        })
      );
    }
    return layers;
  }, [toolMode, viewshedLayer, rfResultLayer]);

  const [initialView] = useState(() => ({
    center: [
      getRuntimeNumber('MAP_LAT', FALLBACK_MAP_LAT, { min: -90, max: 90 }),
      getRuntimeNumber('MAP_LNG', FALLBACK_MAP_LNG, { min: -180, max: 180 }),
    ],
    zoom: getRuntimeNumber('MAP_ZOOM', FALLBACK_MAP_ZOOM, { min: 0, max: 20 }),
  }));

  const rfContextFacade = useRF();

  const hasActiveMobileSheet =
    (toolMode === 'link' && nodes.length === 2) ||
    toolMode === 'viewshed' ||
    toolMode === 'rf_coverage' ||
    toolMode === 'optimize' ||
    showAnalysisResults;

  return (
    <div className="w-full h-full relative">
      <MapContainer
        center={initialView.center}
        zoom={initialView.zoom}
        style={{ height: '100%', width: '100%' }}
        zoomControl={false}
      >
        <MapInstanceTracker setMap={setMap} onCursorMove={setCursorCoords} />
        <LocateControl />

        <HandlerWrapper
          toolMode={toolMode}
          viewshed={{
            runAnalysis: runViewshedAnalysis,
            setObserver: setViewshedObserver,
            maxDist: viewshedMaxDist,
          }}
          rfCoverage={{ runAnalysis: runRFAnalysis, setObserver: setRfObserver }}
          rfContext={rfContextFacade}
        />

        <TileLayer
          key={mapStyle}
          attribution={currentStyle.attribution}
          url={currentStyle.url}
          className={currentStyle.className}
        />
        <DeckGLOverlay layers={deckLayers} />

        <LinkLayerManager
          active={toolMode === 'link'}
          locked={isLinkLocked}
          nodes={nodes}
          setNodes={setNodes}
          linkStats={linkStats}
          setLinkStats={setLinkStats}
          propagationSettings={propagationSettings}
          setPropagationSettings={setPropagationSettings}
          budget={budget}
          distance={distance}
          units={units}
          onManualClick={(e) =>
            handleNodeSelect({ lat: e.latlng.lat, lng: e.latlng.lng }, false)
          }
        />

        <ViewshedLayerManager
          active={toolMode === 'viewshed'}
          observer={viewshedObserver}
          setObserver={setViewshedObserver}
          runAnalysis={runViewshedAnalysis}
          isCalculating={isViewshedCalculating}
          progress={viewshedProgress}
          maxDist={viewshedMaxDist}
          setMaxDist={setViewshedMaxDist}
          isMobile={isMobile}
        />

        <CoverageLayerManager
          active={toolMode === 'rf_coverage'}
          observer={rfObserver}
          setObserver={setRfObserver}
          runAnalysis={runRFAnalysis}
          isCalculating={isRFCalculating}
          bounds={
            rfResultLayer?.bounds
              ? [
                  [rfResultLayer.bounds.south, rfResultLayer.bounds.west],
                  [rfResultLayer.bounds.north, rfResultLayer.bounds.east],
                ]
              : null
          }
        />

        <OptimizationLayerManager
          active={toolMode === 'optimize'}
          setActive={(active) => setToolMode(active ? 'optimize' : 'none')}
          siteAnalysisMode={siteAnalysisMode}
          lastClickedLocation={lastClickedLocation}
          setLastClickedLocation={setLastClickedLocation}
          onStateUpdate={handleOptimizationStateUpdate}
          weights={siteSelectionWeights}
          simNodes={simNodes}
          simResults={simResults}
          interNodeLinks={interNodeLinks}
          compositeOverlay={compositeOverlay}
          units={units}
        />

        {/* Batch Nodes Rendering */}
        {batchNodes.length > 0 &&
          batchNodes.map((node) => {
            const isTX = selectedBatchNodes[0]?.id === node.id;
            const isRX = selectedBatchNodes[1]?.id === node.id;
            const isSelected = isTX || isRX;

            let bgColor = '#60a5fa';
            let boxShadow = '0 0 8px rgba(96, 165, 250, 0.6)';

            if (isSelected) {
              if (isTX) {
                bgColor = '#4ade80';
                boxShadow = '0 0 12px rgba(74, 222, 128, 0.8)';
              } else if (isRX) {
                bgColor = '#f87171';
                boxShadow = '0 0 12px rgba(248, 113, 113, 0.8)';
              }
            }

            return (
              <Marker
                key={`batch-${node.id}`}
                position={[node.lat, node.lng]}
                icon={L.divIcon({
                  className: 'batch-node-icon',
                  html: `<div style="background-color: ${bgColor}; width: 12px; height: 12px; border-radius: 50%; opacity: 0.95; border: 2px solid white; box-shadow: ${boxShadow};"></div>`,
                  iconSize: [12, 12],
                  iconAnchor: [6, 6],
                })}
                eventHandlers={{
                  click: (e) => {
                    L.DomEvent.stopPropagation(e);
                    handleNodeSelect(node, true);
                  },
                }}
              >
                <Popup>{node.name}</Popup>
              </Marker>
            );
          })}

        {/* Batch Nodes Panel */}
        {showBatchPanel && batchNodes.length > 0 && (
          <BatchNodesPanelWrapper
            nodes={batchNodes}
            selectedNodes={selectedBatchNodes}
            onClear={() => {
              setBatchNodes([]);
              setShowBatchPanel(false);
              resetToolState();
            }}
            onNodeSelect={(node) => handleNodeSelect(node, true)}
            forceMinimized={isMobile && nodes.length === 2}
          />
        )}
      </MapContainer>

      {/* RF Coverage Hover Telemetry Tooltip */}
      {toolMode === 'rf_coverage' && hoveredRF && (
        <div
          style={{
            left: hoveredRF.x + 14,
            top: hoveredRF.y - 12,
          }}
          className="fixed z-[650] pointer-events-none px-2.5 py-1.5 rounded-[8px] bg-panel backdrop-blur-md border border-border-strong shadow-island font-mono text-[11px] tabular-nums"
        >
          <div
            className={[
              'font-bold',
              hoveredRF.margin > 5
                ? 'text-good'
                : hoveredRF.margin > 0
                  ? 'text-warn'
                  : 'text-bad',
            ].join(' ')}
          >
            RSSI {hoveredRF.rssi.toFixed(1)} dBm
          </div>
          <div className="text-ink-muted text-[10px]">
            Margin {hoveredRF.margin >= 0 ? '+' : ''}
            {hoveredRF.margin.toFixed(1)} dB · SNR {hoveredRF.snr.toFixed(1)}
          </div>
        </div>
      )}

      <SiteAnalysisPanel
        active={toolMode === 'optimize'}
        isResultsVisible={showAnalysisResults}
        mode={siteAnalysisMode}
        setMode={setSiteAnalysisMode}
        weights={siteSelectionWeights}
        setWeights={setSiteSelectionWeights}
        selectedLocation={lastClickedLocation}
      />

      <MapToolbar
        toolMode={toolMode}
        setToolMode={setToolMode}
        resetToolState={resetToolState}
        onJumpToLocation={handleJumpToLocation}
        hasLinkNodes={nodes.length > 0}
        isLinkLocked={isLinkLocked}
        onToggleLinkLock={() => setIsLinkLocked((prev) => !prev)}
        onClearLink={resetLinkTool}
        hasViewshed={!!viewshedObserver}
        onClearViewshed={() => {
          setViewshedObserver(null);
          clearViewshed();
        }}
        hasRFCoverage={!!rfObserver}
        onClearRFCoverage={() => {
          setRfObserver(null);
          setHoveredRF(null);
          clearRFCoverage();
        }}
      />

      <MapBottomBar
        cursorCoords={cursorCoords}
        toolMode={toolMode}
        showRFLegend={!!rfResultLayer?.data}
        showViewshedLegend={!!viewshedLayer?.data}
        hideOnMobile={hasActiveMobileSheet}
      />

      <GuidanceOverlays
        toolMode={toolMode}
        siteAnalysisMode={siteAnalysisMode}
        nodes={nodes}
        optimizeState={optimizeState}
        isResultsVisible={showAnalysisResults}
        isMobile={isMobile}
        viewshedObserver={viewshedObserver}
        rfObserver={rfObserver}
        linkHelp={linkHelp}
        setLinkHelp={setLinkHelp}
        elevationHelp={elevationHelp}
        setElevationHelp={setElevationHelp}
        viewshedHelp={viewshedHelp}
        setViewshedHelp={setViewshedHelp}
        rfHelp={rfHelp}
        setRFHelp={setRFHelp}
      />

      {/* Site Analysis Results Panel */}
      {showAnalysisResults && simResults && simResults.length > 0 && (
        <SiteAnalysisResultsPanel
          results={simResults}
          interNodeLinks={interNodeLinks}
          totalUniqueCoverageKm2={totalUniqueCoverageKm2}
          units={units}
          onCenter={(res) => {
            if (map) map.flyTo([res.lat, res.lon], 15);
          }}
          onClear={() => {
            setShowAnalysisResults(false);
            useSimulationStore.getState().reset();
          }}
          onRunNew={() => {
            setShowAnalysisResults(false);
            setToolMode('optimize');
            setSiteAnalysisMode('manual');
          }}
        />
      )}
    </div>
  );
};

const HandlerWrapper = (props) => {
  useMapEventHandlers(props);
  return null;
};

export default MapComponent;
