import React, { useState, useRef, useEffect } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { Crosshair, Plus, Minus, Loader2 } from 'lucide-react';
import { useUI } from '../../../context/UIContext';
import { useToast } from '../../ui';

const LocateControl = () => {
  const map = useMap();
  const { isMobile } = useUI();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (containerRef.current) {
      L.DomEvent.disableClickPropagation(containerRef.current);
      L.DomEvent.disableScrollPropagation(containerRef.current);
    }
  }, []);

  const handleLocate = () => {
    if (!navigator.geolocation) {
      toast({
        type: 'error',
        title: 'Geolocation Unsupported',
        message: 'Your browser does not support geolocation.',
      });
      return;
    }

    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        map.flyTo([latitude, longitude], 15, { duration: 1.2 });
        setLoading(false);
      },
      () => {
        toast({
          type: 'error',
          title: 'Location Unavailable',
          message: 'Check browser location permissions and try again.',
        });
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div
      ref={containerRef}
      className="fixed right-3 z-[500] flex flex-col gap-1.5"
      style={{
        bottom: isMobile ? 'auto' : 'calc(var(--safe-area-bottom) + 28px)',
        top: isMobile ? 'calc(var(--safe-area-top) + 104px)' : 'auto',
      }}
    >
      {/* Locate Button */}
      <button
        type="button"
        onClick={handleLocate}
        title="Center on my location"
        aria-label="Center on my location"
        className="w-8 h-8 rounded-[8px] bg-panel backdrop-blur-md border border-border shadow-island text-ink-secondary hover:text-ink hover:border-border-strong inline-flex items-center justify-center transition-colors cursor-pointer"
      >
        {loading ? (
          <Loader2 size={15} className="text-accent animate-spin" />
        ) : (
          <Crosshair size={15} />
        )}
      </button>

      {/* Themed Zoom Stack */}
      <div className="flex flex-col rounded-[8px] bg-panel backdrop-blur-md border border-border shadow-island overflow-hidden">
        <button
          type="button"
          onClick={() => map.zoomIn()}
          title="Zoom in"
          aria-label="Zoom in"
          className="w-8 h-8 text-ink-secondary hover:text-ink hover:bg-surface inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          <Plus size={15} />
        </button>
        <div className="h-px bg-border" />
        <button
          type="button"
          onClick={() => map.zoomOut()}
          title="Zoom out"
          aria-label="Zoom out"
          className="w-8 h-8 text-ink-secondary hover:text-ink hover:bg-surface inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          <Minus size={15} />
        </button>
      </div>
    </div>
  );
};

export default LocateControl;
