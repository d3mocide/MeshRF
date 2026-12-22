// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import RegistryOverlayControl from '../RegistryOverlayControl';
import { RegistryNodeDetails } from '../RegistryNodeCard';
import RegistryHeightModal from '../RegistryHeightModal';
import { useNodeRegistry, MOVE_DEBOUNCE_MS, MIN_REQUEST_INTERVAL_MS } from '../../../../hooks/useNodeRegistry';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function mount(element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  return {
    container,
    rerender: (next) =>
      act(() => {
        root.render(next);
      }),
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('RegistryOverlayControl', () => {
  it('renders nothing when no sources are enabled', () => {
    const view = mount(
      <RegistryOverlayControl
        enabledSources={[]}
        overlayEnabled={false}
        onToggleOverlay={() => {}}
        activeSourceIds={[]}
        onToggleSource={() => {}}
        infraOnly={true}
        onSetInfraOnly={() => {}}
        maxAgeDays={30}
        onSetMaxAgeDays={() => {}}
        nodeCount={0}
        truncated={false}
        sourcesStatus={{}}
        loading={false}
        error={null}
        onRefresh={() => {}}
      />
    );
    expect(view.container.innerHTML).toBe('');
    view.unmount();
  });

  it('offers only enabled sources in the filter popover', () => {
    const view = mount(
      <RegistryOverlayControl
        enabledSources={[
          { id: 'meshcore', label: 'MeshCore', attribution: 'MeshCore map', enabled: true },
        ]}
        overlayEnabled={true}
        onToggleOverlay={() => {}}
        activeSourceIds={['meshcore']}
        onToggleSource={() => {}}
        infraOnly={true}
        onSetInfraOnly={() => {}}
        maxAgeDays={30}
        onSetMaxAgeDays={() => {}}
        nodeCount={12}
        truncated={false}
        sourcesStatus={{ meshcore: { status: 'ok', matched: 12 } }}
        loading={false}
        error={null}
        onRefresh={() => {}}
      />
    );

    const filterBtn = view.container.querySelector('button[aria-label="Public node filters"]');
    expect(filterBtn).not.toBeNull();
    act(() => {
      filterBtn.click();
    });

    expect(view.container.textContent).toContain('MeshCore');
    expect(view.container.textContent).not.toContain('Meshtastic');
    view.unmount();
  });
});

describe('RegistryNodeDetails plain-text safety and telemetry', () => {
  it('renders untrusted stranger-authored node names strictly as plain text', () => {
    const xssName = '<img src=x onerror="alert(1)"><b>Repeater</b>';
    const xssHw = '<script>window.__xss=1</script>TBEAM';
    const onUseAsNode = vi.fn();

    const view = mount(
      <RegistryNodeDetails
        node={{
          id: 'meshtastic:42',
          source: 'meshtastic',
          name: xssName,
          kind: 'router',
          infrastructure: true,
          lat: 45.52,
          lon: -122.68,
          position_precision_m: 2915,
          altitude_m: 142,
          last_heard: '2026-12-22T06:03:00Z',
          radio: { region: 'US', modem_preset: 'LONG_FAST' },
          hw_model: xssHw,
        }}
        sourceLabel="Meshtastic"
        units="metric"
        onClose={() => {}}
        onUseAsNode={onUseAsNode}
      />
    );

    // No HTML tags from untrusted strings were parsed into DOM elements
    expect(view.container.querySelector('img')).toBeNull();
    expect(view.container.querySelector('script')).toBeNull();
    expect(view.container.querySelector('b')).toBeNull();

    // Literal plain text is visible
    expect(view.container.textContent).toContain(xssName);
    expect(view.container.textContent).toContain(xssHw);
    // Low-precision warning, uncertainty, GPS altitude disclaimer, and last heard are shown
    expect(view.container.textContent).toContain('±2.9 km');
    expect(view.container.textContent).toContain('Position is blurred');
    expect(view.container.textContent).toContain('142 m MSL (not antenna height)');
    expect(view.container.textContent).toContain('2026-12-22 06:03 UTC');

    // Clicking "Use as Node A" invokes callback with slot 'A'
    const buttons = Array.from(view.container.querySelectorAll('button'));
    const useABtn = buttons.find((b) => b.textContent.includes('Use as Node A'));
    act(() => {
      useABtn.click();
    });
    expect(onUseAsNode).toHaveBeenCalledWith('A', expect.objectContaining({ id: 'meshtastic:42' }));
    view.unmount();
  });
});

describe('RegistryHeightModal', () => {
  it('requires an explicit antenna height and converts imperial feet to meters', () => {
    const onConfirm = vi.fn();
    const view = mount(
      <RegistryHeightModal
        node={{
          id: 'meshcore:1',
          name: '<svg onload=alert(1)>Summit',
          lat: 45.5339,
          lon: -122.836,
          position_precision_m: 55.7,
          altitude_m: null,
        }}
        slot="B"
        units="imperial"
        onCancel={() => {}}
        onConfirm={onConfirm}
      />
    );

    expect(view.container.querySelector('svg[onload]')).toBeNull();
    expect(view.container.textContent).toContain('<svg onload=alert(1)>Summit');

    const submitBtn = view.container.querySelector('button[type="submit"]');
    // No height invented by default: submit is disabled until user enters/picks one
    expect(submitBtn.disabled).toBe(true);

    // Click the "30 ft Mast" preset chip
    const presetBtn = Array.from(view.container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('30 ft')
    );
    act(() => {
      presetBtn.click();
    });
    expect(submitBtn.disabled).toBe(false);

    act(() => {
      view.container.querySelector('form').dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm.mock.calls[0][0]).toBeCloseTo(30 / 3.28084, 4);
    view.unmount();
  });
});

describe('useNodeRegistry debouncing, caching, and rate-limit safety', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function createMockMap(initialBounds) {
    let bounds = initialBounds;
    const listeners = new Map();
    return {
      setBounds(next) {
        bounds = next;
      },
      getBounds() {
        return {
          getSouth: () => bounds.south,
          getWest: () => bounds.west,
          getNorth: () => bounds.north,
          getEast: () => bounds.east,
        };
      },
      on(event, fn) {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event).add(fn);
      },
      off(event, fn) {
        listeners.get(event)?.delete(fn);
      },
      emit(event) {
        listeners.get(event)?.forEach((fn) => fn());
      },
    };
  }

  it('debounces rapid map moves, caches padded viewport, and guards >10 degree spans', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/nodes/registry/sources')) {
        return {
          ok: true,
          json: async () => ({
            sources: [
              { id: 'meshcore', label: 'MeshCore', attribution: 'MeshCore map', enabled: true },
              { id: 'meshtastic', label: 'Meshtastic', attribution: 'meshmap.net', enabled: false },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          nodes: [
            {
              id: 'meshcore:1',
              source: 'meshcore',
              name: 'Hilltop',
              kind: 'repeater',
              infrastructure: true,
              lat: 45.5,
              lon: -122.7,
              position_precision_m: 55.7,
              altitude_m: null,
              last_heard: '2026-12-22T06:00:00Z',
            },
          ],
          count: 1,
          truncated: false,
          sources: {
            meshcore: { status: 'ok', matched: 1, attribution: 'MeshCore map' },
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const mockMap = createMockMap({
      south: 45.4,
      west: -122.9,
      north: 45.6,
      east: -122.5,
    });

    let latest;
    function Harness() {
      latest = useNodeRegistry(mockMap);
      return null;
    }

    const view = mount(<Harness />);

    // Wait for initial /sources fetch
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(latest.hasEnabledSources).toBe(true);
    expect(latest.enabledSources.map((s) => s.id)).toEqual(['meshcore']);
    expect(latest.visibleAttributions).toEqual([]);

    // Toggle overlay ON -> triggers initial nodes fetch
    await act(async () => {
      latest.toggleOverlay();
    });
    await act(async () => {
      vi.advanceTimersByTime(10);
      await Promise.resolve();
      await Promise.resolve();
    });

    const nodeCallsAfterEnable = fetchMock.mock.calls.filter(([u]) =>
      u.includes('/nodes/registry?')
    ).length;
    expect(nodeCallsAfterEnable).toBe(1);
    expect(latest.nodes).toHaveLength(1);
    expect(latest.visibleAttributions).toEqual(['MeshCore map']);

    // Small pan within padded bounds -> 0 additional requests
    mockMap.setBounds({ south: 45.42, west: -122.86, north: 45.62, east: -122.46 });
    await act(async () => {
      mockMap.emit('moveend');
      vi.advanceTimersByTime(MIN_REQUEST_INTERVAL_MS + MOVE_DEBOUNCE_MS);
      await Promise.resolve();
    });
    expect(
      fetchMock.mock.calls.filter(([u]) => u.includes('/nodes/registry?')).length
    ).toBe(1);

    // 5 rapid large pans -> debounced into a single request
    for (let i = 1; i <= 5; i++) {
      mockMap.setBounds({
        south: 45.4 + i * 0.5,
        west: -122.9,
        north: 45.6 + i * 0.5,
        east: -122.5,
      });
      await act(async () => {
        mockMap.emit('moveend');
        vi.advanceTimersByTime(200);
      });
    }
    await act(async () => {
      vi.advanceTimersByTime(MIN_REQUEST_INTERVAL_MS + MOVE_DEBOUNCE_MS);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(
      fetchMock.mock.calls.filter(([u]) => u.includes('/nodes/registry?')).length
    ).toBe(2);

    // Zoom out past 10 degrees -> 0 requests sent, AREA_TOO_LARGE error shown
    mockMap.setBounds({ south: 35, west: -130, north: 50, east: -115 });
    await act(async () => {
      mockMap.emit('moveend');
      vi.advanceTimersByTime(MIN_REQUEST_INTERVAL_MS + MOVE_DEBOUNCE_MS);
      await Promise.resolve();
    });
    expect(
      fetchMock.mock.calls.filter(([u]) => u.includes('/nodes/registry?')).length
    ).toBe(2);
    expect(latest.error?.code).toBe('AREA_TOO_LARGE');
    expect(latest.nodes).toEqual([]);
    expect(latest.visibleAttributions).toEqual([]);

    view.unmount();
  });
});
