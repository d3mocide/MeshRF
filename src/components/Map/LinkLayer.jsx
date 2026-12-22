import React, { useEffect, useCallback, memo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useRF, GROUND_TYPES } from '../../context/RFContext';
import { toVariabilityParams } from '../../context/EnvironmentContext';
import { DEVICE_PRESETS } from '../../data/presets';
import {
  calculateLinkBudget,
  calculateFresnelPolygon,
  analyzeLinkProfile,
  calculateBullingtonDiffraction,
  calculateClientPathLoss,
  isClientSideModel,
} from '../../utils/rfMath';
import { fetchElevationPath } from '../../utils/elevation';
import { calculateLink } from '../../utils/rfService';
import { useWasmITM } from '../../hooks/useWasmITM';
import * as turf from '@turf/turf';
import LinkPolyline from './UI/LinkPolyline';
import { getLinkStyle } from '../../utils/linkStyleHelpers';
import { MapMarker, useMapEvent, useMapLibre } from './MapContext';
import { isRegistryFeatureAtPoint } from './layers/RegistryLayerManager';

const buildNodeMarkerHtml = (type, isEditing) => {
  const isTx = type === 'tx';
  const color = isTx ? '#4ade80' : '#f87171';
  const label = isTx ? 'A' : 'B';
  const size = isEditing ? 24 : 20;
  const ring = isEditing ? `0 0 0 4px ${isTx ? 'rgba(74,222,128,0.32)' : 'rgba(248,113,113,0.32)'}` : '0 2px 6px rgba(0,0,0,0.5)';

  return `<div style="
    width:${size}px;height:${size}px;border-radius:50%;
    background:${color};border:2.5px solid #ffffff;
    box-shadow:${ring};
    display:flex;align-items:center;justify-content:center;
    font-size:10px;font-weight:800;color:#09090b;font-family:system-ui,sans-serif;
    transition:all 0.15s ease;
  ">${label}</div>`;
};

const LinkLayer = ({
  nodes,
  setNodes,
  linkStats,
  setLinkStats,
  active = true,
  locked = false,
  propagationSettings,
  onManualClick,
  hoverPoint = null,
}) => {
  const {
    freq,
    sf,
    bw,
    kFactor,
    clutterHeight,
    recalcTimestamp,
    editMode,
    setEditMode,
    nodeConfigs,
    fadeMargin,
    groundType,
    climate,
    variability,
  } = useRF();

  const { map } = useMapLibre();
  const configRef = useRef({ nodeConfigs, freq, kFactor, clutterHeight });
  const [dragPositions, setDragPositions] = useState(null);

  useEffect(() => {
    configRef.current = { nodeConfigs, freq, kFactor, clutterHeight };
  }, [nodeConfigs, freq, kFactor, clutterHeight]);

  const { calculatePathLoss: calculateITM, isReady: itmReady } = useWasmITM();

  const runAnalysis = useCallback(
    (p1, p2) => {
      if (!p1 || !p2) return;

      setLinkStats((prev) => ({ ...prev, loading: true }));

      const currentConfig = configRef.current;
      const h1 = parseFloat(currentConfig.nodeConfigs.A.antennaHeight);
      const h2 = parseFloat(currentConfig.nodeConfigs.B.antennaHeight);
      const currentFreq = currentConfig.freq;
      const currentModel = propagationSettings?.model?.toLowerCase() || 'itm_wasm';
      const currentEnv = propagationSettings?.environment || 'suburban';

      const needsBackend = currentModel === 'bullington' || currentModel === 'itm';
      const ground = GROUND_TYPES[groundType] || GROUND_TYPES['Average Ground'];
      const varParams = toVariabilityParams(variability);
      const itmParams =
        currentModel === 'itm'
          ? {
              epsilon: ground.epsilon,
              sigma: ground.sigma,
              climate,
              time_pct: varParams.timePct,
              loc_pct: varParams.locPct,
              sit_pct: varParams.sitPct,
            }
          : null;

      Promise.all([
        fetchElevationPath(p1, p2),
        needsBackend
          ? calculateLink(
              p1,
              p2,
              currentFreq,
              h1,
              h2,
              currentModel,
              currentEnv,
              currentConfig.kFactor,
              currentConfig.clutterHeight,
              itmParams
            )
          : Promise.resolve(null),
      ])
        .then(async ([profile, backendResult]) => {
          if (isClientSideModel(currentModel) && profile && profile.length > 0) {
            const distanceKm = profile[profile.length - 1].distance;
            const clientLoss = calculateClientPathLoss({
              model: currentModel,
              distanceKm,
              freqMHz: currentFreq,
              txHeightM: h1,
              rxHeightM: h2,
              environment: currentEnv,
            });

            if (clientLoss !== null && Number.isFinite(clientLoss)) {
              backendResult = { path_loss_db: clientLoss };
            }
          }

          if (currentModel === 'itm_wasm' && itmReady && profile && profile.length > 1) {
            try {
              const elevationData = new Float32Array(profile.map((p) => p.elevation));
              const totalDistMeters = profile[profile.length - 1].distance * 1000;
              const stepSize = totalDistMeters / (profile.length - 1);

              const ground = GROUND_TYPES[groundType] || GROUND_TYPES['Average Ground'];
              const loss = await calculateITM({
                elevationProfile: elevationData,
                stepSizeMeters: stepSize,
                frequencyMHz: currentFreq,
                txHeightM: h1,
                rxHeightM: h2,
                groundEpsilon: ground.epsilon,
                groundSigma: ground.sigma,
                climate,
                ...toVariabilityParams(variability),
              });

              if (loss && loss !== Infinity) {
                backendResult = { path_loss_db: loss };
              }
            } catch (e) {
              console.error('WASM ITM Failed', e);
            }
          }

          const stats = analyzeLinkProfile(
            profile,
            currentFreq,
            h1,
            h2,
            currentConfig.kFactor,
            currentConfig.clutterHeight
          );

          if (backendResult && backendResult.path_loss_db) {
            stats.backendPathLoss = backendResult.path_loss_db;
          }

          setLinkStats((prev) => ({ ...prev, ...stats, loading: false }));
        })
        .catch((err) => {
          console.error('Link Analysis Failed', err);
          setLinkStats((prev) => ({
            ...prev,
            loading: false,
            isObstructed: false,
            minClearance: 0,
          }));
        });
    },
    [propagationSettings, itmReady, calculateITM, groundType, climate, variability, setLinkStats]
  );

  useEffect(() => {
    if (nodes.length === 2) {
      runAnalysis(nodes[0], nodes[1]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, recalcTimestamp, propagationSettings]);

  useMapEvent(
    'click',
    (e) => {
      if (!active || locked) return;
      if (e.defaultPrevented || isRegistryFeatureAtPoint(map, e.point)) return;
      if (onManualClick) {
        onManualClick(e);
        return;
      }

      const { lat, lng } = e.lngLat;
      if (nodes.length >= 2) {
        setNodes([{ lat, lng, locked: false }]);
        setEditMode('A');
        setLinkStats({ minClearance: 0, isObstructed: false, loading: false });
        return;
      }

      const newNodes = [...nodes, { lat, lng, locked: false }];
      setNodes(newNodes);
      setEditMode(newNodes.length === 1 ? 'A' : 'B');
    },
    active && !locked
  );

  const handleDrag = (index, pos) => {
    if (nodes.length === 2) {
      setDragPositions(index === 0 ? [pos, nodes[1]] : [nodes[0], pos]);
    }
  };

  const handleDragEnd = (index, pos) => {
    setDragPositions(null);
    setNodes((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], lat: pos.lat, lng: pos.lng };
      return copy;
    });
  };

  if (nodes.length < 2) {
    return (
      <>
        {nodes.map((pos, idx) => {
          if (pos.isBatch) return null;
          const isRx = pos.slot === 'B' || idx === 1;
          const slot = isRx ? 'B' : 'A';
          const isEditing = editMode === slot;
          return (
            <MapMarker
              key={idx}
              lat={pos.lat}
              lng={pos.lng}
              html={buildNodeMarkerHtml(isRx ? 'rx' : 'tx', isEditing)}
              draggable={!pos.locked && active && !locked}
              onClick={() => setEditMode(slot)}
              onDragEnd={(nextPos) => handleDragEnd(idx, nextPos)}
              popupHtml={`<div><strong>${isRx ? 'RX (Node B)' : 'TX (Node A)'}</strong></div><div style="font-size:11px;opacity:.7;margin-top:2px">${isEditing ? 'Editing in Radio dock' : 'Click to edit'}</div>`}
            />
          );
        })}
      </>
    );
  }

  const [p1, p2] = nodes;
  const distance = turf.distance([p1.lng, p1.lat], [p2.lng, p2.lat], {
    units: 'kilometers',
  });

  const configA = nodeConfigs.A;
  const configB = nodeConfigs.B;

  const budget = calculateLinkBudget({
    txPower: configA.txPower,
    txGain: configA.antennaGain,
    txLoss: DEVICE_PRESETS[configA.device]?.loss || 0,
    rxGain: configB.antennaGain,
    rxLoss: DEVICE_PRESETS[configB.device]?.loss || 0,
    distanceKm: distance,
    freqMHz: freq,
    sf,
    bw,
    pathLossOverride: linkStats.backendPathLoss || null,
    fadeMargin,
  });

  let diffractionLoss = 0;
  if (propagationSettings?.model?.toLowerCase() === 'hata' && linkStats.profileWithStats) {
    diffractionLoss = calculateBullingtonDiffraction(
      linkStats.profileWithStats,
      freq,
      configA.antennaHeight,
      configB.antennaHeight
    );
  }

  const { color: finalColor, dashArray } = getLinkStyle(budget, linkStats, diffractionLoss);
  const fresnelPolygon = dragPositions ? null : calculateFresnelPolygon(p1, p2, freq);

  return (
    <>
      {!p1.isBatch && (
        <MapMarker
          lat={p1.lat}
          lng={p1.lng}
          html={buildNodeMarkerHtml('tx', editMode === 'A')}
          draggable={!p1.locked && active && !locked}
          onClick={() => setEditMode('A')}
          onDrag={(pos) => handleDrag(0, pos)}
          onDragEnd={(pos) => handleDragEnd(0, pos)}
          popupHtml={`<div><strong>TX (Node A)</strong></div><div style="font-size:11px;opacity:.7;margin-top:2px">${editMode === 'A' ? 'Editing in Radio dock' : 'Click to edit'}</div>`}
        />
      )}
      {!p2.isBatch && (
        <MapMarker
          lat={p2.lat}
          lng={p2.lng}
          html={buildNodeMarkerHtml('rx', editMode === 'B')}
          draggable={!p2.locked && active && !locked}
          onClick={() => setEditMode('B')}
          onDrag={(pos) => handleDrag(1, pos)}
          onDragEnd={(pos) => handleDragEnd(1, pos)}
          popupHtml={`<div><strong>RX (Node B)</strong></div><div style="font-size:11px;opacity:.7;margin-top:2px">${editMode === 'B' ? 'Editing in Radio dock' : 'Click to edit'}</div>`}
        />
      )}

      <LinkPolyline
        positions={dragPositions || [p1, p2]}
        color={finalColor}
        dashArray={dashArray}
        fresnelPolygon={fresnelPolygon}
        isObstructed={linkStats.isObstructed}
        profileWithStats={dragPositions ? null : linkStats.profileWithStats}
      />

      {hoverPoint && Number.isFinite(hoverPoint.lat) && Number.isFinite(hoverPoint.lng) && (
        <MapMarker
          lat={hoverPoint.lat}
          lng={hoverPoint.lng}
          interactive={false}
          html='<div style="width:12px;height:12px;border-radius:50%;background:#facc15;border:2px solid #09090b;box-shadow:0 0 0 3px rgba(250,204,21,0.45);"></div>'
        />
      )}
    </>
  );
};

LinkLayer.propTypes = {
  nodes: PropTypes.arrayOf(
    PropTypes.shape({
      lat: PropTypes.number.isRequired,
      lng: PropTypes.number.isRequired,
      locked: PropTypes.bool,
    })
  ).isRequired,
  setNodes: PropTypes.func.isRequired,
  linkStats: PropTypes.object.isRequired,
  setLinkStats: PropTypes.func.isRequired,
  active: PropTypes.bool,
  locked: PropTypes.bool,
  onManualClick: PropTypes.func,
  hoverPoint: PropTypes.shape({
    lat: PropTypes.number,
    lng: PropTypes.number,
  }),
  propagationSettings: PropTypes.shape({
    model: PropTypes.string,
    environment: PropTypes.string,
  }),
};

export default memo(LinkLayer);
