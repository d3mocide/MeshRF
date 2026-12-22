import React, { useState, useEffect } from 'react';
import {
  Crosshair,
  Plus,
  Minus,
  Loader2,
  Compass,
  RotateCcw,
  RotateCw,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { useUI } from '../../../context/UIContext';
import { useMapLibre } from '../MapContext';
import { useToast } from '../../ui';

const LocateControl = () => {
  const { map, is3D, setIs3D } = useMapLibre();
  const { isMobile } = useUI();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [bearing, setBearing] = useState(0);

  useEffect(() => {
    if (!map) return;
    const onRotate = () => setBearing(map.getBearing());
    map.on('rotate', onRotate);
    return () => map.off('rotate', onRotate);
  }, [map]);

  const handleToggle3D = () => {
    if (!map) return;
    const next = !is3D;
    setIs3D(next);
    map.easeTo({
      pitch: next ? 55 : 0,
      bearing: next ? map.getBearing() : 0,
      duration: 500,
    });
  };

  const handleTilt = (delta) => {
    if (!map) return;
    const nextPitch = Math.max(0, Math.min(75, map.getPitch() + delta));
    if (nextPitch > 5 && !is3D) setIs3D(true);
    map.easeTo({ pitch: nextPitch, duration: 220 });
  };

  const handleRotate = (delta) => {
    if (!map) return;
    map.easeTo({ bearing: map.getBearing() + delta, duration: 220 });
  };

  const handleResetNorth = () => {
    if (!map) return;
    map.easeTo({ bearing: 0, pitch: is3D ? 55 : 0, duration: 400 });
  };

  const handleLocate = () => {
    if (!map) return;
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
        map.flyTo({ center: [longitude, latitude], zoom: 14.5, duration: 1200 });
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
      className="fixed right-3 z-[500] flex flex-col items-end gap-1.5"
      style={{
        bottom: isMobile ? 'auto' : 'calc(var(--safe-area-bottom) + 46px)',
        top: isMobile ? 'calc(var(--safe-area-top) + 104px)' : 'auto',
      }}
    >
      {/* On-Screen 3D Camera Controls (Tilt & Rotate) when in 3D mode */}
      {is3D && (
        <div className="flex flex-col rounded-[8px] bg-panel backdrop-blur-md border border-border shadow-island overflow-hidden">
          <button
            type="button"
            onClick={() => handleTilt(15)}
            title="Tilt camera up (more 3D)"
            aria-label="Tilt up"
            className="w-8 h-7 text-ink-secondary hover:text-ink hover:bg-surface inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronUp size={14} />
          </button>
          <div className="h-px bg-border" />
          <button
            type="button"
            onClick={() => handleTilt(-15)}
            title="Tilt camera down (flatter)"
            aria-label="Tilt down"
            className="w-8 h-7 text-ink-secondary hover:text-ink hover:bg-surface inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronDown size={14} />
          </button>
          <div className="h-px bg-border" />
          <button
            type="button"
            onClick={() => handleRotate(-30)}
            title="Rotate map left"
            aria-label="Rotate left"
            className="w-8 h-7 text-ink-secondary hover:text-ink hover:bg-surface inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCcw size={13} />
          </button>
          <div className="h-px bg-border" />
          <button
            type="button"
            onClick={() => handleRotate(30)}
            title="Rotate map right"
            aria-label="Rotate right"
            className="w-8 h-7 text-ink-secondary hover:text-ink hover:bg-surface inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCw size={13} />
          </button>
        </div>
      )}

      {/* 3D Terrain Toggle */}
      <button
        type="button"
        onClick={handleToggle3D}
        aria-pressed={is3D}
        title={is3D ? 'Switch to 2D flat map' : 'Enable 3D terrain relief (Right-drag or use arrows to tilt/rotate)'}
        className={[
          'w-8 h-8 rounded-[8px] backdrop-blur-md border shadow-island text-[11px] font-mono font-bold inline-flex items-center justify-center transition-colors cursor-pointer',
          is3D
            ? 'bg-accent text-accent-fg border-transparent'
            : 'bg-panel text-ink-secondary border-border hover:text-ink hover:border-border-strong',
        ].join(' ')}
      >
        3D
      </button>

      {/* Compass (reset north) */}
      {(Math.abs(bearing) > 1 || is3D) && (
        <button
          type="button"
          onClick={handleResetNorth}
          title="Reset north"
          aria-label="Reset north"
          className="w-8 h-8 rounded-[8px] bg-panel backdrop-blur-md border border-border shadow-island text-ink-secondary hover:text-ink hover:border-border-strong inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          <Compass
            size={15}
            style={{ transform: `rotate(${-bearing}deg)` }}
            className="transition-transform duration-75"
          />
        </button>
      )}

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
          onClick={() => map?.zoomIn({ duration: 250 })}
          title="Zoom in"
          aria-label="Zoom in"
          className="w-8 h-8 text-ink-secondary hover:text-ink hover:bg-surface inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          <Plus size={15} />
        </button>
        <div className="h-px bg-border" />
        <button
          type="button"
          onClick={() => map?.zoomOut({ duration: 250 })}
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
