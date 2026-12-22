import { useMapEvent, useMapLibre } from '../MapContext';
import { isRegistryFeatureAtPoint } from '../layers/RegistryLayerManager';
import { GROUND_TYPES, toVariabilityParams } from '../../../context/EnvironmentContext';

export const useMapEventHandlers = ({
  toolMode,
  viewshed: { runAnalysis: runViewshed, setObserver: setViewshedObserver, maxDist: viewshedMaxDist },
  rfCoverage: { runAnalysis: runRF, setObserver: setRfObserver, maxDist: rfMaxDist },
  rfContext,
}) => {
  const { map } = useMapLibre();

  useMapEvent(
    'click',
    (e) => {
      if (toolMode !== 'viewshed' && toolMode !== 'rf_coverage') return;
      if (e.defaultPrevented || isRegistryFeatureAtPoint(map, e.point)) return;
      const { lat, lng } = e.lngLat;

      const h = rfContext.getAntennaHeightMeters
        ? rfContext.getAntennaHeightMeters()
        : rfContext.antennaHeight || 2.0;

      if (toolMode === 'viewshed') {
        const dist = viewshedMaxDist || 25000;
        setViewshedObserver({ lat, lng, height: h });
        runViewshed(lat, lng, h, dist);
      } else if (toolMode === 'rf_coverage') {
        const dist = rfMaxDist || 25000;
        setRfObserver({ lat, lng, height: h });

        const ground = GROUND_TYPES[rfContext.groundType] || GROUND_TYPES['Average Ground'];

        const rfParams = {
          freq: rfContext.freq,
          txPower: rfContext.txPower,
          txGain: rfContext.antennaGain,
          txLoss: rfContext.cableLoss || 0,
          rxLoss: 0,
          rxGain: rfContext.nodeConfigs.B.antennaGain || 2.15,
          rxSensitivity: rfContext.calculateSensitivity
            ? rfContext.calculateSensitivity()
            : -126,
          bw: rfContext.bw,
          sf: rfContext.sf,
          cr: rfContext.cr,
          rxHeight: rfContext.rxHeight,
          epsilon: ground.epsilon,
          sigma: ground.sigma,
          climate: rfContext.climate,
          ...toVariabilityParams(rfContext.variability),
        };

        runRF(lat, lng, h, dist, rfParams);
      }
    },
    toolMode === 'viewshed' || toolMode === 'rf_coverage'
  );
};
