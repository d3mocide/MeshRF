import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  DEFAULT_MAX_AGE_DAYS,
  boundsContains,
  fetchRegistryNodes,
  fetchRegistrySources,
  getVisibleAttributions,
  normalizeViewportBounds,
  padBounds,
} from '../utils/registryService';

// Debounce map moves and space requests so sustained panning stays strictly
// under rf-engine's 30 requests/minute limit (60s / 2.2s = 27.3 req/min max).
export const MOVE_DEBOUNCE_MS = 650;
export const MIN_REQUEST_INTERVAL_MS = 2200;
export const RATE_LIMIT_BACKOFF_MS = 10_000;

export function useNodeRegistry(map) {
  const [enabledSources, setEnabledSources] = useState([]);
  const [sourcesLoaded, setSourcesLoaded] = useState(false);

  const [overlayEnabled, setOverlayEnabled] = useState(false);
  const [activeSourceIds, setActiveSourceIds] = useState([]);
  const [infraOnly, setInfraOnly] = useState(true);
  const [maxAgeDays, setMaxAgeDays] = useState(DEFAULT_MAX_AGE_DAYS);

  const [nodes, setNodes] = useState([]);
  const [truncated, setTruncated] = useState(false);
  const [sourcesStatus, setSourcesStatus] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);

  const timerRef = useRef(null);
  const abortRef = useRef(null);
  const cacheRef = useRef(null);
  const lastRequestAtRef = useRef(0);
  const rateLimitUntilRef = useRef(0);

  // Discover which registry sources are enabled on the RF engine once at startup.
  useEffect(() => {
    const controller = new AbortController();
    fetchRegistrySources({ signal: controller.signal })
      .then(({ sources }) => {
        const enabled = sources.filter((s) => s && s.enabled);
        setEnabledSources(enabled);
        setActiveSourceIds(enabled.map((s) => s.id));
        setSourcesLoaded(true);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        // Engine offline or endpoint unavailable: keep overlay toggle hidden.
        setEnabledSources([]);
        setActiveSourceIds([]);
        setSourcesLoaded(true);
      });

    return () => controller.abort();
  }, []);

  const cancelPending = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const filterKey = useMemo(
    () => `${[...activeSourceIds].sort().join(',')}|${infraOnly}|${maxAgeDays}`,
    [activeSourceIds, infraOnly, maxAgeDays]
  );

  const scheduleFetch = useCallback(
    ({ immediate = false, bypassCache = false } = {}) => {
      if (!overlayEnabled || !map) return;

      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      if (activeSourceIds.length === 0) {
        if (abortRef.current) {
          abortRef.current.abort();
          abortRef.current = null;
        }
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          setNodes([]);
          setTruncated(false);
          setSourcesStatus({});
          setError(null);
          setLoading(false);
          setSelectedNode(null);
        }, 0);
        return;
      }

      const now = Date.now();
      const baseDelay = immediate ? 0 : MOVE_DEBOUNCE_MS;
      const rateLimitWait = Math.max(0, rateLimitUntilRef.current - now);
      const spacingWait = immediate
        ? 0
        : Math.max(0, lastRequestAtRef.current + MIN_REQUEST_INTERVAL_MS - now);
      const delay = Math.max(baseDelay, rateLimitWait, spacingWait);

      timerRef.current = setTimeout(async () => {
        timerRef.current = null;
        if (!map) return;

        const normBounds = normalizeViewportBounds(map.getBounds());
        if (!normBounds) return;

        if (normBounds.tooLarge) {
          if (abortRef.current) {
            abortRef.current.abort();
            abortRef.current = null;
          }
          cacheRef.current = null;
          setNodes([]);
          setTruncated(false);
          setSourcesStatus({});
          setSelectedNode(null);
          setLoading(false);
          setError({
            code: 'AREA_TOO_LARGE',
            message: 'Zoom in to load public nodes (max 10° area).',
          });
          return;
        }

        // Reuse the last padded fetch when the viewport stays inside it and
        // results were not truncated.
        const cached = cacheRef.current;
        if (
          !bypassCache &&
          cached &&
          cached.filterKey === filterKey &&
          !cached.truncated &&
          boundsContains(cached.paddedBounds, normBounds)
        ) {
          setError((prev) => (prev?.code === 'AREA_TOO_LARGE' ? null : prev));
          return;
        }

        const padded = padBounds(normBounds, 0.25);
        if (abortRef.current) {
          abortRef.current.abort();
        }
        const controller = new AbortController();
        abortRef.current = controller;
        lastRequestAtRef.current = Date.now();

        setLoading(true);
        setError(null);

        try {
          const result = await fetchRegistryNodes(
            {
              ...padded,
              sources: activeSourceIds,
              infraOnly,
              maxAgeDays,
            },
            { signal: controller.signal }
          );
          if (controller.signal.aborted) return;

          cacheRef.current = {
            paddedBounds: padded,
            filterKey,
            truncated: result.truncated,
          };
          setNodes(result.nodes);
          setTruncated(result.truncated);
          setSourcesStatus(result.sources);
          setSelectedNode((prev) => {
            if (!prev) return null;
            return result.nodes.find((n) => n.id === prev.id) || null;
          });
          setLoading(false);
        } catch (err) {
          if (err?.name === 'AbortError' || controller.signal.aborted) return;
          if (err?.code === 'RATE_LIMITED') {
            rateLimitUntilRef.current = Date.now() + RATE_LIMIT_BACKOFF_MS;
          }
          if (err?.code === 'AREA_TOO_LARGE') {
            cacheRef.current = null;
            setNodes([]);
            setTruncated(false);
            setSourcesStatus({});
            setSelectedNode(null);
          }
          setError({
            code: err?.code || 'FETCH_ERROR',
            message: err?.message || 'Failed to load public nodes.',
          });
          setLoading(false);
        }
      }, delay);
    },
    [overlayEnabled, map, activeSourceIds, infraOnly, maxAgeDays, filterKey]
  );

  // Trigger a fetch when the overlay is switched on or filters change, and
  // subscribe to MapLibre `moveend` while the overlay is active.
  useEffect(() => {
    if (!overlayEnabled || !map) {
      cancelPending();
      return undefined;
    }

    scheduleFetch({ immediate: true });

    const onMoveEnd = () => {
      scheduleFetch({ immediate: false });
    };
    map.on('moveend', onMoveEnd);

    return () => {
      map.off('moveend', onMoveEnd);
      cancelPending();
    };
  }, [overlayEnabled, map, scheduleFetch, cancelPending]);

  const toggleOverlay = useCallback(() => {
    setOverlayEnabled((prev) => {
      const next = !prev;
      if (!next) {
        cancelPending();
        setSelectedNode(null);
        setError(null);
        setLoading(false);
      } else {
        // If user previously unchecked every source, re-enable all available sources.
        setActiveSourceIds((curr) =>
          curr.length > 0 ? curr : enabledSources.map((s) => s.id)
        );
      }
      return next;
    });
  }, [cancelPending, enabledSources]);

  const toggleSource = useCallback((sourceId) => {
    cacheRef.current = null;
    setActiveSourceIds((prev) =>
      prev.includes(sourceId)
        ? prev.filter((id) => id !== sourceId)
        : [...prev, sourceId]
    );
  }, []);

  const updateInfraOnly = useCallback((next) => {
    cacheRef.current = null;
    setInfraOnly(Boolean(next));
  }, []);

  const updateMaxAgeDays = useCallback((days) => {
    cacheRef.current = null;
    setMaxAgeDays(Number(days));
  }, []);

  const refreshNow = useCallback(() => {
    cacheRef.current = null;
    rateLimitUntilRef.current = 0;
    scheduleFetch({ immediate: true, bypassCache: true });
  }, [scheduleFetch]);

  const visibleAttributions = useMemo(() => {
    if (!overlayEnabled) return [];
    return getVisibleAttributions(sourcesStatus, enabledSources, nodes);
  }, [overlayEnabled, sourcesStatus, enabledSources, nodes]);

  return {
    sourcesLoaded,
    enabledSources,
    hasEnabledSources: enabledSources.length > 0,
    overlayEnabled,
    toggleOverlay,
    activeSourceIds,
    toggleSource,
    infraOnly,
    setInfraOnly: updateInfraOnly,
    maxAgeDays,
    setMaxAgeDays: updateMaxAgeDays,
    nodes,
    truncated,
    sourcesStatus,
    loading,
    error,
    selectedNode,
    setSelectedNode,
    visibleAttributions,
    refreshNow,
  };
}
