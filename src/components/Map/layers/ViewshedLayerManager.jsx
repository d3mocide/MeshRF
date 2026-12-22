import React, { useMemo } from 'react';
import * as turf from '@turf/turf';
import { useRF } from '../../../context/RFContext';
import ViewshedControl from '../Controls/ViewshedControl';
import { MapMarker, useMapGeoJSON } from '../MapContext';

const VIEWSHED_RING_LAYERS = [
  {
    id: 'meshrf-viewshed-ring-line',
    type: 'line',
    paint: {
      'line-color': '#60a5fa',
      'line-width': 1.5,
      'line-dasharray': [5, 4],
      'line-opacity': 0.8,
    },
  },
];

const OBSERVER_PIN_HTML = `<div style="
  width:18px;height:18px;border-radius:50%;
  background:#22c55e;border:2.5px solid #ffffff;
  box-shadow:0 0 0 4px rgba(34,197,94,0.3), 0 2px 6px rgba(0,0,0,0.45);
"></div>`;

const ViewshedLayerManager = ({
  active,
  observer,
  setObserver,
  runAnalysis,
  isCalculating,
  progress,
  maxDist,
  setMaxDist,
  showShadows,
  setShowShadows,
  viewshedStats = null,
  isMobile,
}) => {
  const { antennaHeight } = useRF();
  const ringGeoJSON = useMemo(() => {
    if (!active || !observer || !maxDist) {
      return { type: 'FeatureCollection', features: [] };
    }
    const circle = turf.circle([observer.lng, observer.lat], maxDist / 1000, {
      steps: 72,
      units: 'kilometers',
    });
    return { type: 'FeatureCollection', features: [circle] };
  }, [active, observer, maxDist]);

  useMapGeoJSON('meshrf-viewshed-ring', ringGeoJSON, VIEWSHED_RING_LAYERS);

  if (!active) return null;

  return (
    <>
      {observer && (
        <MapMarker
          lat={observer.lat}
          lng={observer.lng}
          html={OBSERVER_PIN_HTML}
          draggable={true}
          popupHtml="<strong>Viewshed Observer</strong><div style='font-size:11px;opacity:.7'>Drag to move</div>"
          onDragEnd={({ lat, lng }) => {
            const currentHeight = antennaHeight || observer?.height || 2.0;
            setObserver({ lat, lng, height: currentHeight });
            runAnalysis(lat, lng, currentHeight, maxDist);
          }}
        />
      )}

      <ViewshedControl
        maxDist={maxDist}
        setMaxDist={setMaxDist}
        isCalculating={isCalculating}
        progress={progress}
        hasObserver={!!observer}
        showShadows={showShadows}
        setShowShadows={setShowShadows}
        viewshedStats={viewshedStats}
        onRecalculate={() => {
          if (observer) {
            const currentHeight = antennaHeight || observer?.height || 2.0;
            setObserver({ ...observer, height: currentHeight });
            runAnalysis(observer.lat, observer.lng, currentHeight, maxDist);
          }
        }}
        isMobile={isMobile}
      />
    </>
  );
};

export default ViewshedLayerManager;
