import React, { useState, useEffect, useMemo } from 'react';
import * as turf from '@turf/turf';
import { optimizeLocation } from '../../utils/rfService';
import { useRF } from '../../context/RFContext';
import { useMapLibre, useMapEvent, useMapGeoJSON, MapMarker } from './MapContext';
import { isRegistryFeatureAtPoint } from './layers/RegistryLayerManager';
import OptimizationResultsPanel from './OptimizationResultsPanel';
import ProfileModal from './ProfileModal';

import ScanningOverlay from './UI/Optimization/ScanningOverlay';
import OptimizationAlert from './UI/Optimization/OptimizationAlert';
import OptimizationSettingsPanel from './UI/Optimization/OptimizationSettingsPanel';
import CandidateMarkers from './UI/Optimization/CandidateMarkers';
import HeatmapOverlay from './UI/Optimization/HeatmapOverlay';

const SCAN_CIRCLE_LAYERS = [
  {
    id: 'meshrf-opt-circle-fill',
    type: 'fill',
    paint: {
      'fill-color': '#60a5fa',
      'fill-opacity': 0.08,
    },
  },
  {
    id: 'meshrf-opt-circle-outline',
    type: 'line',
    paint: {
      'line-color': '#60a5fa',
      'line-width': 1.5,
      'line-dasharray': [5, 4],
    },
  },
];

const HOME_MARKER_HTML = `<div style="
  width:18px;height:18px;
  background:#60a5fa;border:2.5px solid #ffffff;
  box-shadow:0 0 10px rgba(96,165,250,0.75);
  transform:rotate(45deg);
"></div>`;

const OptimizationLayer = ({ active, onStateUpdate, weights }) => {
  const [center, setCenter] = useState(null);
  const [radiusMeters, setRadiusMeters] = useState(0);

  const [ghostNodes, setGhostNodes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [locked, setLocked] = useState(false);
  const [notification, setNotification] = useState(null);
  const [showResults, setShowResults] = useState(false);
  const [selectedNode, setSelectedNode] = useState(null);
  const [heatmapData, setHeatmapData] = useState([]);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  const { map } = useMapLibre();
  const {
    freq,
    antennaHeight,
    rxHeight,
    isMobile,
    kFactor,
    setKFactor,
    clutterHeight,
    setClutterHeight,
  } = useRF();

  const handleOptimize = async (scanCenter, scanRadius) => {
    if (!scanCenter || scanRadius < 100) return;

    setLoading(true);

    const rKm = scanRadius / 1000.0;
    const latDeg = rKm / 111.0;
    const lonDeg = rKm / (111.0 * Math.cos((scanCenter.lat * Math.PI) / 180.0));

    const bounds = {
      getSouth: () => scanCenter.lat - latDeg,
      getNorth: () => scanCenter.lat + latDeg,
      getWest: () => scanCenter.lng - lonDeg,
      getEast: () => scanCenter.lng + lonDeg,
    };

    let finalGhostNodes = ghostNodes;

    const homeNode = {
      lat: scanCenter.lat,
      lon: scanCenter.lng,
      height: rxHeight,
    };

    try {
      const result = await optimizeLocation(
        bounds,
        freq,
        antennaHeight,
        rxHeight,
        weights,
        kFactor,
        clutterHeight,
        [homeNode]
      );
      if (result.status === 'success') {
        const filtered = result.locations.filter((loc) => {
          const dMeters =
            turf.distance([loc.lon, loc.lat], [scanCenter.lng, scanCenter.lat], {
              units: 'kilometers',
            }) * 1000;
          return dMeters <= scanRadius * 1.05;
        });

        setGhostNodes(filtered);
        if (result.heatmap) setHeatmapData(result.heatmap);
        finalGhostNodes = filtered;
        setShowResults(true);
      } else {
        setNotification({ message: result.message || 'Scan failed.', type: 'error' });
        setLocked(false);
      }
    } catch (err) {
      console.error(err);
      setNotification({ message: 'Scan failed. Please try again.', type: 'error' });
      setLocked(false);
    } finally {
      setLoading(false);
      onStateUpdate?.({
        center: scanCenter,
        loading: false,
        ghostNodes: finalGhostNodes,
        showResults: true,
      });
    }
  };

  useMapEvent(
    'click',
    (e) => {
      if (!active || loading || locked || ghostNodes.length > 0) return;
      if (e.defaultPrevented || isRegistryFeatureAtPoint(map, e.point)) return;
      const pt = { lat: e.lngLat.lat, lng: e.lngLat.lng };

      if (!center) {
        setCenter(pt);
        setRadiusMeters(0);
        onStateUpdate?.({ center: pt, loading: false, ghostNodes: [] });
      } else {
        setLocked(true);
        handleOptimize(center, radiusMeters);
        onStateUpdate?.({ center, loading: true, ghostNodes: [], showResults: false });
      }
    },
    active
  );

  useMapEvent(
    'mousemove',
    (e) => {
      if (!active || !center || locked || ghostNodes.length > 0 || loading) return;
      const distMeters =
        turf.distance([center.lng, center.lat], [e.lngLat.lng, e.lngLat.lat], {
          units: 'kilometers',
        }) * 1000;
      setRadiusMeters(distMeters);
    },
    active && !!center && !locked
  );

  const handleRecalculate = () => {
    if (center && radiusMeters) {
      handleOptimize(center, radiusMeters);
    }
  };

  const reset = () => {
    setCenter(null);
    setRadiusMeters(0);
    setGhostNodes([]);
    setHeatmapData([]);
    setLocked(false);
    setNotification(null);
    setShowResults(false);
    onStateUpdate?.({ center: null, loading: false, ghostNodes: [], showResults: false });
  };

  useEffect(() => {
    if (!active) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const circleGeoJSON = useMemo(() => {
    if ((!active && !ghostNodes.length) || !center || radiusMeters < 10) {
      return { type: 'FeatureCollection', features: [] };
    }
    const circle = turf.circle([center.lng, center.lat], radiusMeters / 1000, {
      steps: 72,
      units: 'kilometers',
    });
    return { type: 'FeatureCollection', features: [circle] };
  }, [active, ghostNodes.length, center, radiusMeters]);

  useMapGeoJSON('meshrf-opt-circle', circleGeoJSON, SCAN_CIRCLE_LAYERS);

  if (!active && !ghostNodes.length) return null;

  return (
    <>
      {center && (
        <MapMarker lat={center.lat} lng={center.lng} html={HOME_MARKER_HTML} />
      )}

      <HeatmapOverlay
        heatmapData={heatmapData}
        showHeatmap={showHeatmap}
        center={center}
        radiusMeters={radiusMeters}
      />

      <CandidateMarkers ghostNodes={ghostNodes} setSelectedNode={setSelectedNode} />

      {loading && <ScanningOverlay />}

      <OptimizationAlert
        notification={notification}
        setNotification={setNotification}
        setShowResults={setShowResults}
      />

      {showResults && ghostNodes.length > 0 && (
        <OptimizationResultsPanel
          results={ghostNodes}
          weights={weights}
          onCenter={(node) => {
            if (map) map.flyTo({ center: [node.lon, node.lat], zoom: 15.5, duration: 1200 });
          }}
          onReset={reset}
          onRecalculate={handleRecalculate}
        />
      )}

      {selectedNode && center && (
        <ProfileModal
          tx={{ lat: center.lat, lon: center.lng, height: antennaHeight }}
          rx={{ lat: selectedNode.lat, lon: selectedNode.lon, height: rxHeight }}
          context={{ freq }}
          onClose={() => setSelectedNode(null)}
        />
      )}

      <OptimizationSettingsPanel
        active={active}
        ghostNodes={ghostNodes}
        isMobile={isMobile}
        showSettings={showSettings}
        setShowSettings={setShowSettings}
        locked={locked}
        radiusMeters={radiusMeters}
        setRadiusMeters={setRadiusMeters}
        handleRecalculate={handleRecalculate}
        kFactor={kFactor}
        setKFactor={setKFactor}
        clutterHeight={clutterHeight}
        setClutterHeight={setClutterHeight}
        showHeatmap={showHeatmap}
        setShowHeatmap={setShowHeatmap}
      />
    </>
  );
};

export default OptimizationLayer;
