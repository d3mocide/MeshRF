import React, { useEffect, useState, useRef } from 'react';
import L from 'leaflet';
import { X, Loader2, AlertCircle } from 'lucide-react';
import { useUI } from '../../context/UIContext';
import ProfileChart from '../Common/ProfileChart';
import { Badge, Button } from '../ui';

const ProfileModal = ({ tx, rx, context, onClose }) => {
  const { units } = useUI();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const modalRef = useRef(null);

  useEffect(() => {
    if (modalRef.current) {
      L.DomEvent.disableScrollPropagation(modalRef.current);
      L.DomEvent.disableClickPropagation(modalRef.current);
    }
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch('/api/calculate-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tx_lat: tx.lat,
            tx_lon: tx.lon,
            rx_lat: rx.lat,
            rx_lon: rx.lon,
            tx_height: tx.height || 10,
            rx_height: rx.height || 2,
            frequency_mhz: context.freq || 915,
            model: 'bullington',
          }),
        });

        if (!response.ok) throw new Error(`API error (${response.status})`);
        const result = await response.json();
        setData(result);
      } catch (err) {
        console.error(err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    if (tx && rx) fetchData();
  }, [tx, rx, context.freq]);

  const isImperial = units === 'imperial';

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label="Candidate Link Profile"
      onClickCapture={onClose}
      className="fixed inset-0 z-[800] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClickCapture={(e) => e.stopPropagation()}
        style={{ animation: 'meshrf-fade 0.15s ease-out' }}
        className="w-full max-w-[760px] rounded-[14px] bg-panel-solid border border-border shadow-popover p-5 text-ink space-y-4"
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 className="m-0 text-base font-semibold text-ink tracking-tight">
            Candidate Link Profile
          </h2>
          <Button variant="ghost" size="iconSm" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </Button>
        </div>

        {loading && (
          <div className="h-[240px] flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 size={18} className="animate-spin text-accent" />
            <span>Loading terrain profile…</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-[8px] bg-bad-soft border border-bad/40 text-xs text-bad flex items-center gap-2">
            <AlertCircle size={15} />
            <span>Failed to load profile: {error}</span>
          </div>
        )}

        {data && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-ink-muted">Status:</span>
                <Badge tone={data.status === 'viable' ? 'good' : 'warn'}>
                  {data.status}
                </Badge>
              </div>
              <div className="flex items-center gap-4 font-mono tabular-nums text-ink-secondary">
                <span>
                  <span className="font-sans text-ink-muted">Clearance: </span>
                  {data.min_clearance_ratio.toFixed(2)} F1
                </span>
                <span>
                  <span className="font-sans text-ink-muted">Distance: </span>
                  {isImperial
                    ? `${(data.dist_km * 0.621371).toFixed(2)} mi`
                    : `${data.dist_km.toFixed(2)} km`}
                </span>
              </div>
            </div>

            <ProfileChart
              data={{
                ...data,
                terrain_profile: data.terrain_profile,
                los_profile: data.los_profile,
                fresnel_profile: data.fresnel_profile,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default ProfileModal;
