/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useRef } from 'react';
import { Marker, Popup } from 'maplibre-gl';

export const MapContext = createContext({
  map: null,
  styleVersion: 0,
  is3D: false,
  setIs3D: () => {},
  showHillshade: true,
  setShowHillshade: () => {},
  overlayOpacity: 0.72,
  setOverlayOpacity: () => {},
});

export const useMapLibre = () => useContext(MapContext);

/**
 * Subscribe to a MapLibre map event safely without stale closures.
 */
export function useMapEvent(eventName, handler, enabled = true) {
  const { map } = useMapLibre();
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!map || !enabled) return;
    const listener = (e) => handlerRef.current?.(e);
    map.on(eventName, listener);
    return () => {
      map.off(eventName, listener);
    };
  }, [map, eventName, enabled]);
}

/**
 * Declarative GeoJSON source + layers hook. Automatically re-attaches
 * whenever the basemap style reloads (`styleVersion`).
 *
 * Uses `styleVersion > 0 && map.getStyle()` instead of `map.isStyleLoaded()`
 * because MapLibre's `isStyleLoaded()` returns false whenever any tile is
 * still in flight, which would silently drop dynamic overlays.
 */
export function useMapGeoJSON(sourceId, data, layers) {
  const { map, styleVersion } = useMapLibre();
  const layersRef = useRef(layers);
  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);

  useEffect(() => {
    if (!map || styleVersion === 0 || !map.getStyle()) return;

    const emptyCollection = { type: 'FeatureCollection', features: [] };
    try {
      if (!map.getSource(sourceId)) {
        map.addSource(sourceId, {
          type: 'geojson',
          data: data || emptyCollection,
        });
      } else if (data) {
        map.getSource(sourceId).setData(data);
      }

      const activeLayers = layersRef.current || [];
      activeLayers.forEach((layerDef) => {
        if (!map.getLayer(layerDef.id)) {
          map.addLayer({ ...layerDef, source: sourceId });
        }
      });
    } catch (err) {
      console.warn(`MapGeoJSON mount skipped for ${sourceId}:`, err);
    }

    return () => {
      if (!map || !map.getStyle()) return;
      try {
        (layersRef.current || []).forEach((layerDef) => {
          if (map.getLayer(layerDef.id)) {
            map.removeLayer(layerDef.id);
          }
        });
        if (map.getSource(sourceId)) {
          map.removeSource(sourceId);
        }
      } catch {
        // Map already removed or style mid-swap
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, sourceId, styleVersion]);

  // Fast data update without tearing down layers
  useEffect(() => {
    if (!map || styleVersion === 0 || !map.getStyle()) return;
    const src = map.getSource(sourceId);
    if (src) {
      src.setData(data || { type: 'FeatureCollection', features: [] });
    }
  }, [map, sourceId, data, styleVersion]);
}

/**
 * Declarative MapLibre `image` source + `raster` layer draped over 3D terrain.
 */
export function useMapImageOverlay(id, url, coordinates, opacity = 0.72) {
  const { map, styleVersion } = useMapLibre();
  const layerId = `${id}-layer`;

  useEffect(() => {
    if (!map || styleVersion === 0 || !map.getStyle()) return;

    // If cleared (no url/coordinates), ensure existing overlay is removed
    if (!url || !coordinates) {
      try {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(id)) map.removeSource(id);
      } catch {
        // ignore cleanup race
      }
      return;
    }

    try {
      const existingSource = map.getSource(id);
      if (existingSource) {
        existingSource.updateImage({ url, coordinates });
      } else {
        map.addSource(id, {
          type: 'image',
          url,
          coordinates,
        });
      }

      if (!map.getLayer(layerId)) {
        const styleLayers = map.getStyle()?.layers || [];
        const firstSymbol = styleLayers.find(
          (l) => l.type === 'symbol' || l.id === 'base-labels-layer'
        );
        map.addLayer(
          {
            id: layerId,
            type: 'raster',
            source: id,
            paint: {
              'raster-opacity': opacity,
              'raster-resampling': 'linear',
              'raster-fade-duration': 0,
            },
          },
          firstSymbol?.id
        );
      }
    } catch (err) {
      console.warn(`MapImageOverlay mount skipped for ${id}:`, err);
    }

    return () => {
      if (!map || !map.getStyle()) return;
      try {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(id)) map.removeSource(id);
      } catch {
        // ignore cleanup race
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, id, layerId, url, coordinates, styleVersion]);

  useEffect(() => {
    if (!map || styleVersion === 0 || !map.getStyle()) return;
    if (map.getLayer(layerId)) {
      map.setPaintProperty(layerId, 'raster-opacity', opacity);
    }
  }, [map, layerId, opacity, styleVersion]);
}

/**
 * Declarative MapLibre Marker wrapper supporting custom HTML, drag, click, and popups.
 */
export function MapMarker({
  lat,
  lng,
  html,
  draggable = false,
  interactive = true,
  anchor = 'center',
  popupHtml = null,
  onClick,
  onDrag,
  onDragEnd,
}) {
  const { map } = useMapLibre();
  const markerRef = useRef(null);
  const elRef = useRef(null);
  const callbacksRef = useRef({ onClick, onDrag, onDragEnd });

  useEffect(() => {
    callbacksRef.current = { onClick, onDrag, onDragEnd };
  }, [onClick, onDrag, onDragEnd]);

  useEffect(() => {
    if (!map) return;

    const el = document.createElement('div');
    el.className = 'meshrf-marker';
    if (!interactive) {
      el.style.pointerEvents = 'none';
    } else {
      el.style.cursor = draggable ? 'grab' : 'pointer';
    }
    el.innerHTML = html || '';
    elRef.current = el;

    const handleClick = (e) => {
      e.stopPropagation();
      callbacksRef.current.onClick?.(e);
    };
    if (interactive) {
      el.addEventListener('click', handleClick);
    }

    const marker = new Marker({
      element: el,
      draggable,
      anchor,
      occludedOpacity: 1,
    })
      .setLngLat([lng, lat])
      .addTo(map);

    if (popupHtml) {
      const popup = new Popup({
        offset: anchor === 'bottom' ? 36 : 16,
        closeButton: true,
        closeOnClick: false,
      }).setHTML(popupHtml);
      marker.setPopup(popup);
    }

    const handleDrag = () => {
      const pos = marker.getLngLat();
      callbacksRef.current.onDrag?.({ lat: pos.lat, lng: pos.lng });
    };
    const handleDragEnd = () => {
      const pos = marker.getLngLat();
      callbacksRef.current.onDragEnd?.({ lat: pos.lat, lng: pos.lng });
    };

    marker.on('drag', handleDrag);
    marker.on('dragend', handleDragEnd);
    markerRef.current = marker;

    return () => {
      if (interactive) el.removeEventListener('click', handleClick);
      marker.off('drag', handleDrag);
      marker.off('dragend', handleDragEnd);
      marker.remove();
      markerRef.current = null;
      elRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, anchor, interactive]);

  useEffect(() => {
    if (markerRef.current && Number.isFinite(lat) && Number.isFinite(lng)) {
      markerRef.current.setLngLat([lng, lat]);
    }
  }, [lat, lng]);

  useEffect(() => {
    if (elRef.current && html !== undefined) {
      elRef.current.innerHTML = html;
    }
  }, [html]);

  useEffect(() => {
    if (markerRef.current) {
      markerRef.current.setDraggable(draggable);
      if (elRef.current && interactive) {
        elRef.current.style.cursor = draggable ? 'grab' : 'pointer';
      }
    }
  }, [draggable, interactive]);

  useEffect(() => {
    if (!markerRef.current) return;
    if (popupHtml) {
      const existing = markerRef.current.getPopup();
      if (existing) {
        existing.setHTML(popupHtml);
      } else {
        markerRef.current.setPopup(
          new Popup({
            offset: anchor === 'bottom' ? 36 : 16,
            closeButton: true,
            closeOnClick: false,
          }).setHTML(popupHtml)
        );
      }
    }
  }, [popupHtml, anchor]);

  return null;
}
