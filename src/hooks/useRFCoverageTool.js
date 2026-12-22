import { useState, useEffect, useRef, useCallback } from 'react';
import { buildCoverageRequest, fetchCoverage } from '../utils/coverageService';

/**
 * RF Coverage: received signal strength around a transmitter, computed by
 * rf-engine (NTIA ITM over full-resolution terrain; see rf-engine/core/coverage.py).
 *
 * Contract used by the UI:
 *   runAnalysis(lat, lng, txHeightM, maxDistM, rfParams)
 *   resultLayer: { data (dBm, -999 = no data), width, height,
 *                  bounds: { west, south, east, north }, rfParams, cellM }
 *   isCalculating, clear(), error (string | null), wasmError (always null;
 *   kept for compatibility -- the coverage engine no longer runs in WASM)
 *
 * @param {boolean} active - Whether the tool is currently active
 */
export const useRFCoverageTool = (active) => {
  const [resultLayer, setResultLayer] = useState(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  const runAnalysis = useCallback(async (lat, lng, txHeightM, maxDistM, rfParams = {}) => {
    // A newer request (e.g. after dragging the marker) supersedes an older one.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsCalculating(true);
    setError(null);
    try {
      const body = buildCoverageRequest(lat, lng, txHeightM, maxDistM, rfParams);
      const layer = await fetchCoverage(body, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setResultLayer({ ...layer, data: Array.from(layer.data), rfParams });
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error('[RF Coverage]', err);
      setError(err.message || 'RF coverage failed.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsCalculating(false);
      }
    }
  }, []);

  const clear = useCallback(() => {
    abortRef.current?.abort();
    setResultLayer(null);
    setError(null);
  }, []);

  // Leaving the tool cancels an in-flight request; the last result is hidden
  // while inactive and shown again on return (call clear() to drop it).
  useEffect(() => {
    if (!active) abortRef.current?.abort();
  }, [active]);

  useEffect(() => () => abortRef.current?.abort(), []);

  return {
    runAnalysis,
    resultLayer: active ? resultLayer : null,
    isCalculating: active && isCalculating,
    clear,
    error: active ? error : null,
    wasmError: null,
  };
};
