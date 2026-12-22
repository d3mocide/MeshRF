// Hook and Provider are intentionally colocated so consumers have a single
// import surface. This only costs Fast Refresh's component-only hot-swap
// granularity in dev mode (editing this file triggers a full reload instead
// of a state-preserving hot-swap) -- it has no effect on correctness or
// production builds.
/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { getRuntimeConfig } from '../utils/runtimeConfig';

const UIContext = createContext();

export const useUI = () => useContext(UIContext);

const THEME_STORAGE_KEY = 'meshrf-theme';

function getInitialTheme() {
    try {
        const stored = localStorage.getItem(THEME_STORAGE_KEY);
        if (stored === 'light' || stored === 'dark') return stored;
    } catch {
        // Storage unavailable (private mode / SSR / test env)
    }
    return 'dark';
}

export const UIProvider = ({ children }) => {
    const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
    const [sidebarIsOpen, setSidebarIsOpen] = useState(() => window.innerWidth >= 768);
    const [sidebarTab, setSidebarTab] = useState('radio'); // 'radio' | 'sites' | 'env'
    const [toolMode, setToolMode] = useState('link'); // 'link', 'optimize', 'viewshed', 'rf_coverage', 'none'
    const [showBatchPanel, setShowBatchPanel] = useState(false);

    // Preferences
    const [theme, setThemeState] = useState(getInitialTheme);
    const [units, setUnits] = useState(getRuntimeConfig('DEFAULT_UNITS', 'imperial'));
    const [mapStyle, setMapStyle] = useState(getRuntimeConfig('DEFAULT_MAP_STYLE', 'dark_green'));

    const setTheme = useCallback((nextTheme) => {
        setThemeState(nextTheme);
        try {
            localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
        } catch {
            // ignore storage errors
        }
    }, []);

    const toggleTheme = useCallback(() => {
        setThemeState((prev) => {
            const next = prev === 'dark' ? 'light' : 'dark';
            try {
                localStorage.setItem(THEME_STORAGE_KEY, next);
            } catch {
                // ignore storage errors
            }
            return next;
        });
    }, []);

    // Keep document root data-theme and meta theme-color in sync
    useEffect(() => {
        document.documentElement.dataset.theme = theme;
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
            meta.setAttribute('content', theme === 'light' ? '#f4f5f7' : '#09090b');
        }
    }, [theme]);

    useEffect(() => {
        const handleResize = () => {
            setIsMobile(window.innerWidth < 768);
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const value = useMemo(() => ({
        sidebarIsOpen, setSidebarIsOpen,
        sidebarTab, setSidebarTab,
        isMobile,
        toolMode, setToolMode,
        showBatchPanel, setShowBatchPanel,
        theme, setTheme, toggleTheme,
        units, setUnits,
        mapStyle, setMapStyle
    }), [
        sidebarIsOpen,
        sidebarTab,
        isMobile,
        toolMode,
        showBatchPanel,
        theme,
        setTheme,
        toggleTheme,
        units,
        mapStyle
    ]);

    return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
};
