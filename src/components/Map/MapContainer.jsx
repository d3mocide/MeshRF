import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Map as MapLibreMap, ScaleControl, setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

// Point MapLibre v6 explicitly at its self-contained worker asset so Vite
// dev pre-bundling and production builds always resolve the worker cleanly.
setWorkerUrl(maplibreWorkerUrl);

// Context & Stores
import { useRF } from '../../context/RFContext';
import useSimulationStore from '../../store/useSimulationStore';
import {
  MapContext,
  MapMarker,
  useMapImageOverlay,
  useMapEvent,
} from './MapContext';
import { getMapStyleSpec, applyTerrainAndHillshade } from './mapStyles';
import {
  renderRFCoverageToDataURL,
  renderViewshedToDataURL,
  sampleRFGrid,
} from './rasterRenderers';

// Hooks
import { useLinkTool } from './hooks/useLinkTool';
import { useViewshedTool } from '../../hooks/useViewshedTool';
import { useRFCoverageTool } from '../../hooks/useRFCoverageTool';
import { useNodeRegistry } from '../../hooks/useNodeRegistry';
import { useMapEventHandlers } from './hooks/useMapEventHandlers';

// Layers & Managers
import LinkLayerManager from './layers/LinkLayerManager';
import ViewshedLayerManager from './layers/ViewshedLayerManager';
import CoverageLayerManager from './layers/CoverageLayerManager';
import OptimizationLayerManager from './layers/OptimizationLayerManager';
import RegistryLayerManager from './layers/RegistryLayerManager';

// Controls & UI
import LocateControl from './Controls/LocateControl';
import MapToolbar from './UI/MapToolbar';
import MapBottomBar from './UI/MapBottomBar';
import GuidanceOverlays from './UI/GuidanceOverlays';
import SiteAnalysisPanel from './UI/SiteAnalysisPanel';
import SiteAnalysisResultsPanel from './UI/SiteAnalysisResultsPanel';
import BatchNodesPanelWrapper from './Controls/BatchNodesPanelWrapper';
import RegistryOverlayControl from './UI/RegistryOverlayControl';
import RegistryNodeCard from './UI/RegistryNodeCard';
import RegistryHeightModal from './UI/RegistryHeightModal';
import { useToast } from '../ui';

// Runtime config
import { getRuntimeNumber } from '../../utils/runtimeConfig';

const FALLBACK_MAP_LAT = 45.5152;
const FALLBACK_MAP_LNG = -122.6784;
const FALLBACK_MAP_ZOOM = 12.5;

const DARK_BASEMAPS = new Set(['dark', 'dark_green', 'topo_dark', 'satellite']);

// Child component inside MapContext so it can use useMapImageOverlay & useMapEvent
const RasterLayersAndEvents = ({
  toolMode,
  viewshed,
  rfCoverage,
  rfContext,
  rfOverlay,
  viewshedOverlay,
  rfResultLayer,
  overlayOpacity,
  onCursorMove,
  onHoverRF,
}) => {
  useMapEventHandlers({ toolMode, viewshed, rfCoverage, rfContext });

  useMapImageOverlay(
    'meshrf-rf-coverage',
    toolMode === 'rf_coverage' ? rfOverlay?.url : null,
    toolMode === 'rf_coverage' ? rfOverlay?.coordinates : null,
    overlayOpacity
  );

  useMapImageOverlay(
    'meshrf-viewshed',
    toolMode === 'viewshed' ? viewshedOverlay?.url : null,
    toolMode === 'viewshed' ? viewshedOverlay?.coordinates : null,
    overlayOpacity
  );

  useMapEvent('mousemove', (e) => {
    const { lat, lng } = e.lngLat;
    onCursorMove({ lat, lng });
    if (toolMode === 'rf_coverage' && rfResultLayer?.data) {
      const sample = sampleRFGrid(rfResultLayer, lat, lng);
      if (sample) {
        onHoverRF({
          x: e.originalEvent.clientX,
          y: e.originalEvent.clientY,
          ...sample,
        });
      } else {
        onHoverRF(null);
      }
    } else {
      onHoverRF(null);
    }
  });

  useMapEvent('mouseout', () => onHoverRF(null));

  return null;
};

const MapComponent = () => {
  const {
    isMobile,
    toolMode,
    setToolMode,
    mapStyle,
    units,
    theme,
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

  const mapContainerRef = useRef(null);
  const scaleControlRef = useRef(null);
  const styleIdRef = useRef(mapStyle);

  const [map, setMap] = useState(null);
  const [styleVersion, setStyleVersion] = useState(0);
  const [is3D, setIs3D] = useState(false);
  const [showHillshade, setShowHillshade] = useState(true);
  const [overlayOpacity, setOverlayOpacity] = useState(0.72);
  const [showViewshedShadows, setShowViewshedShadows] = useState(false);

  const [cursorCoords, setCursorCoords] = useState(null);
  const [hoveredRF, setHoveredRF] = useState(null);
  const [pendingRegistryPlacement, setPendingRegistryPlacement] = useState(null);

  const { toast } = useToast();

  // Public Node Registry Overlay
  const registry = useNodeRegistry(map);
  const { setSelectedNode: setRegistrySelectedNode } = registry;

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
  const [rfMaxDist, setRfMaxDist] = useState(25000);
  const {
    runAnalysis: runRFAnalysis,
    resultLayer: rfResultLayer,
    isCalculating: isRFCalculating,
    clear: clearRFCoverage,
    error: rfError,
    wasmError: rfWasmError,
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
    setNodeEndpoint,
    reset: resetLinkTool,
  } = useLinkTool();

  // Guidance Help State
  const [viewshedHelp, setViewshedHelp] = useState(false);
  const [rfHelp, setRFHelp] = useState(false);
  const [linkHelp, setLinkHelp] = useState(false);
  const [elevationHelp, setElevationHelp] = useState(false);

  // Initial view resolved once
  const [initialView] = useState(() => ({
    center: [
      getRuntimeNumber('MAP_LNG', FALLBACK_MAP_LNG, { min: -180, max: 180 }),
      getRuntimeNumber('MAP_LAT', FALLBACK_MAP_LAT, { min: -90, max: 90 }),
    ],
    zoom: getRuntimeNumber('MAP_ZOOM', FALLBACK_MAP_ZOOM, { min: 0, max: 20 }),
  }));

  // Mount MapLibre GL JS instance once
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const instance = new MapLibreMap({
      container: mapContainerRef.current,
      style: getMapStyleSpec(styleIdRef.current),
      center: initialView.center,
      zoom: initialView.zoom,
      maxPitch: 75,
      dragRotate: true,
      pitchWithRotate: true,
      touchPitch: true,
      attributionControl: { compact: true },
    });

    const scaleCtrl = new ScaleControl({
      maxWidth: 110,
      unit: units === 'imperial' ? 'imperial' : 'metric',
    });
    instance.addControl(scaleCtrl, 'bottom-right');
    scaleControlRef.current = scaleCtrl;

    const onStyleLoad = () => {
      setStyleVersion((v) => v + 1);
    };

    instance.on('style.load', onStyleLoad);
    instance.on('load', () => {
      setMap(instance);
      setStyleVersion((v) => v + 1);
    });

    // Expose early so resize/controls attach cleanly
    setMap(instance);

    return () => {
      instance.off('style.load', onStyleLoad);
      instance.remove();
      scaleControlRef.current = null;
      setMap(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch basemap style cleanly
  useEffect(() => {
    if (!map || styleIdRef.current === mapStyle) return;
    styleIdRef.current = mapStyle;
    map.setStyle(getMapStyleSpec(mapStyle));
  }, [map, mapStyle]);

  // Sync ScaleControl unit with user's imperial/metric setting
  useEffect(() => {
    if (scaleControlRef.current) {
      scaleControlRef.current.setUnit(units === 'imperial' ? 'imperial' : 'metric');
    }
  }, [units]);

  // Apply 3D Terrain & DEM Hillshade whenever style loads or toggles change
  useEffect(() => {
    if (!map || styleVersion === 0) return;
    const isDark = DARK_BASEMAPS.has(mapStyle) || theme === 'dark';
    applyTerrainAndHillshade(map, { is3D, showHillshade, isDark });
  }, [map, styleVersion, is3D, showHillshade, mapStyle, theme]);

  // Auto-show Multi-Site results when scan finishes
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

  // Global keyboard shortcuts (1-4 switch tools)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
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
        map.flyTo({ center: [lng, lat], zoom, duration: 1200 });
      }
    },
    [map]
  );

  // Render smooth continuous RGBA textures for MapLibre image layers
  const rfOverlay = useMemo(
    () => (toolMode === 'rf_coverage' ? renderRFCoverageToDataURL(rfResultLayer) : null),
    [toolMode, rfResultLayer]
  );

  const viewshedOverlay = useMemo(
    () =>
      toolMode === 'viewshed'
        ? renderViewshedToDataURL(viewshedLayer, { showShadows: showViewshedShadows })
        : null,
    [toolMode, viewshedLayer, showViewshedShadows]
  );

  const viewshedStats = useMemo(() => {
    if (toolMode !== 'viewshed' || !viewshedLayer?.data || !viewshedLayer?.gsd) return null;
    const { width, height, data, observerCoords, radiusPixels, gsd } = viewshedLayer;
    const obsX = observerCoords ? observerCoords.x : width / 2;
    const obsY = observerCoords ? observerCoords.y : height / 2;
    const maxR2 = radiusPixels > 0 ? radiusPixels * radiusPixels : Infinity;
    let totalInCircle = 0;
    let visibleCount = 0;
    for (let y = 0; y < height; y++) {
      const dy = y - obsY;
      for (let x = 0; x < width; x++) {
        const dx = x - obsX;
        if (dx * dx + dy * dy > maxR2) continue;
        totalInCircle++;
        if (data[y * width + x] > 0) visibleCount++;
      }
    }
    if (totalInCircle === 0) return null;
    const pixelAreaKm2 = (gsd * gsd) / 1e6;
    return {
      visibleKm2: visibleCount * pixelAreaKm2,
      visiblePct: (visibleCount / totalInCircle) * 100,
    };
  }, [toolMode, viewshedLayer]);

  const mapContextValue = useMemo(
    () => ({
      map,
      styleVersion,
      is3D,
      setIs3D,
      showHillshade,
      setShowHillshade,
      overlayOpacity,
      setOverlayOpacity,
    }),
    [map, styleVersion, is3D, showHillshade, overlayOpacity]
  );

  const rfContextFacade = useRF();

  const handleUseRegistryNode = useCallback((slot, node) => {
    setPendingRegistryPlacement({ slot, node });
  }, []);

  const handleConfirmRegistryHeight = useCallback(
    (heightMeters) => {
      if (!pendingRegistryPlacement) return;
      const { slot, node } = pendingRegistryPlacement;
      setNodeEndpoint(slot, node, heightMeters);
      setToolMode('link');
      setPendingRegistryPlacement(null);
      setRegistrySelectedNode(null);

      const heightLabel =
        units === 'imperial'
          ? `${(heightMeters * 3.28084).toFixed(0)} ft`
          : `${heightMeters.toFixed(1)} m`;
      toast({
        type: 'success',
        title: `Node ${slot} (${slot === 'A' ? 'TX' : 'RX'}) Set`,
        message: `${node.name || 'Registry node'} placed at ${heightLabel} AGL.`,
      });
    },
    [pendingRegistryPlacement, setNodeEndpoint, setToolMode, setRegistrySelectedNode, units, toast]
  );

  const hasActiveMobileSheet =
    (toolMode === 'link' && nodes.length === 2) ||
    toolMode === 'viewshed' ||
    toolMode === 'rf_coverage' ||
    toolMode === 'optimize' ||
    showAnalysisResults ||
    !!registry.selectedNode;

  return (
    <MapContext.Provider value={mapContextValue}>
      <div
        className="w-full h-full relative"
        data-mobile-sheet={isMobile && hasActiveMobileSheet ? 'open' : undefined}
      >
        {/* MapLibre WebGL Canvas */}
        <div
          ref={mapContainerRef}
          onContextMenu={(e) => e.preventDefault()}
          className="w-full h-full"
        />

        {/* Declarative Map Layers & Event Handlers */}
        {map && (
          <>
            <RasterLayersAndEvents
              toolMode={toolMode}
              viewshed={{
                runAnalysis: runViewshedAnalysis,
                setObserver: setViewshedObserver,
                maxDist: viewshedMaxDist,
              }}
              rfCoverage={{ runAnalysis: runRFAnalysis, setObserver: setRfObserver, maxDist: rfMaxDist }}
              rfContext={rfContextFacade}
              rfOverlay={rfOverlay}
              viewshedOverlay={viewshedOverlay}
              rfResultLayer={rfResultLayer}
              overlayOpacity={overlayOpacity}
              onCursorMove={setCursorCoords}
              onHoverRF={setHoveredRF}
            />

            <LocateControl />

            <RegistryLayerManager
              active={registry.overlayEnabled}
              nodes={registry.nodes}
              selectedNode={registry.selectedNode}
              onSelectNode={registry.setSelectedNode}
            />

            {registry.overlayEnabled && registry.selectedNode && (
              <RegistryNodeCard
                node={registry.selectedNode}
                enabledSources={registry.enabledSources}
                units={units}
                isMobile={isMobile}
                onClose={() => registry.setSelectedNode(null)}
                onUseAsNode={handleUseRegistryNode}
              />
            )}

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
                handleNodeSelect({ lat: e.lngLat.lat, lng: e.lngLat.lng }, false)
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
              showShadows={showViewshedShadows}
              setShowShadows={setShowViewshedShadows}
              viewshedStats={viewshedStats}
              isMobile={isMobile}
            />

            <CoverageLayerManager
              active={toolMode === 'rf_coverage'}
              observer={rfObserver}
              setObserver={setRfObserver}
              runAnalysis={runRFAnalysis}
              isCalculating={isRFCalculating}
              maxDist={rfMaxDist}
              setMaxDist={setRfMaxDist}
              cellM={rfResultLayer?.cellM ?? null}
              error={rfError || rfWasmError}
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

            {/* Batch Nodes Markers */}
            {batchNodes.length > 0 &&
              batchNodes.map((node) => {
                const isTX = selectedBatchNodes[0]?.id === node.id;
                const isRX = selectedBatchNodes[1]?.id === node.id;
                let bgColor = '#60a5fa';
                let glow = 'rgba(96, 165, 250, 0.55)';
                if (isTX) {
                  bgColor = '#4ade80';
                  glow = 'rgba(74, 222, 128, 0.75)';
                } else if (isRX) {
                  bgColor = '#f87171';
                  glow = 'rgba(248, 113, 113, 0.75)';
                }

                return (
                  <MapMarker
                    key={`batch-${node.id}`}
                    lat={node.lat}
                    lng={node.lng}
                    html={`<div style="background:${bgColor};width:13px;height:13px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 10px ${glow};"></div>`}
                    popupHtml={`<strong>${node.name}</strong>`}
                    onClick={() => handleNodeSelect(node, true)}
                  />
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
          </>
        )}

        {/* RF Coverage Hover Telemetry Tooltip */}
        {toolMode === 'rf_coverage' && hoveredRF && (
          <div
            style={{
              left: Math.min(window.innerWidth - 210, hoveredRF.x + 14),
              top: Math.max(12, hoveredRF.y - 12),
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
          registryControl={
            registry.hasEnabledSources ? (
              <RegistryOverlayControl
                enabledSources={registry.enabledSources}
                overlayEnabled={registry.overlayEnabled}
                onToggleOverlay={registry.toggleOverlay}
                activeSourceIds={registry.activeSourceIds}
                onToggleSource={registry.toggleSource}
                infraOnly={registry.infraOnly}
                onSetInfraOnly={registry.setInfraOnly}
                maxAgeDays={registry.maxAgeDays}
                onSetMaxAgeDays={registry.setMaxAgeDays}
                nodeCount={registry.nodes.length}
                truncated={registry.truncated}
                sourcesStatus={registry.sourcesStatus}
                loading={registry.loading}
                error={registry.error}
                onRefresh={registry.refreshNow}
              />
            ) : null
          }
        />

        <MapBottomBar
          cursorCoords={cursorCoords}
          toolMode={toolMode}
          showRFLegend={!!rfResultLayer?.data}
          showViewshedLegend={!!viewshedLayer?.data}
          showViewshedShadows={showViewshedShadows}
          showHillshade={showHillshade}
          onToggleHillshade={() => setShowHillshade((prev) => !prev)}
          registryAttributions={registry.visibleAttributions}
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

        {pendingRegistryPlacement && (
          <RegistryHeightModal
            node={pendingRegistryPlacement.node}
            slot={pendingRegistryPlacement.slot}
            units={units}
            onCancel={() => setPendingRegistryPlacement(null)}
            onConfirm={handleConfirmRegistryHeight}
          />
        )}

        {/* Site Analysis Results Panel */}
        {showAnalysisResults && simResults && simResults.length > 0 && (
          <SiteAnalysisResultsPanel
            results={simResults}
            interNodeLinks={interNodeLinks}
            totalUniqueCoverageKm2={totalUniqueCoverageKm2}
            units={units}
            onCenter={(res) => {
              if (map) map.flyTo({ center: [res.lon, res.lat], zoom: 14.5, duration: 1200 });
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
    </MapContext.Provider>
  );
};

export default MapComponent;
