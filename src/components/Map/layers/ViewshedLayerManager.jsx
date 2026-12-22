import React from 'react';
import { Marker, Popup, Circle } from 'react-leaflet';
import ViewshedControl from '../Controls/ViewshedControl';

const ViewshedLayerManager = ({
  active,
  observer,
  setObserver,
  runAnalysis,
  isCalculating,
  progress,
  maxDist,
  setMaxDist,
  isMobile,
}) => {
  if (!active) return null;

  const debugRadiusCircle = observer && maxDist ? { center: observer, radius: maxDist } : null;

  return (
    <>
      {observer && (
        <Marker
          position={observer}
          draggable={true}
          eventHandlers={{
            dragend: (e) => {
              const { lat, lng } = e.target.getLatLng();
              const currentHeight = observer?.height || 2.0;
              setObserver({ lat, lng, height: currentHeight });
              runAnalysis({ lat, lng, height: currentHeight }, maxDist);
            },
          }}
        >
          <Popup>Viewshed Transmitter</Popup>
        </Marker>
      )}

      {debugRadiusCircle && (
        <Circle
          center={debugRadiusCircle.center}
          radius={debugRadiusCircle.radius}
          pathOptions={{ color: '#60a5fa', weight: 1, dashArray: '5, 5', fill: false }}
        />
      )}

      <ViewshedControl
        maxDist={maxDist}
        setMaxDist={setMaxDist}
        isCalculating={isCalculating}
        progress={progress}
        hasObserver={!!observer}
        onRecalculate={() => {
          if (observer) {
            runAnalysis(observer, maxDist);
          }
        }}
        isMobile={isMobile}
      />
    </>
  );
};

export default ViewshedLayerManager;
