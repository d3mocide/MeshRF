import { useState, useRef, useEffect } from 'react';
import { useUI } from '../context/UIContext';

export const useDraggablePanel = (initialWidth = 390, initialHeight = null) => {
  const { isMobile } = useUI();
  const [panelSize, setPanelSize] = useState({
    width: initialWidth,
    height: initialHeight, // null = auto-size to fit content cleanly
  });
  const [isResizing, setIsResizing] = useState(false);
  const draggingRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });
  const cleanupRef = useRef(null);

  const handleMouseMove = (e) => {
    if (!draggingRef.current) return;

    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    lastPosRef.current = { x: e.clientX, y: e.clientY };

    const maxW = Math.max(360, window.innerWidth - 360);
    const maxH = Math.max(340, window.innerHeight - 36);

    setPanelSize((prev) => ({
      width: Math.min(maxW, Math.max(340, prev.width - dx)),
      height: Math.min(maxH, Math.max(340, (prev.height ?? 580) + dy)),
    }));
  };

  const handleMouseUp = () => {
    draggingRef.current = false;
    setIsResizing(false);
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
    cleanupRef.current = null;
  };

  const handleMouseDown = (e, currentRectHeight) => {
    draggingRef.current = true;
    setIsResizing(true);
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    if (panelSize.height === null && Number.isFinite(currentRectHeight)) {
      setPanelSize((prev) => ({ ...prev, height: Math.round(currentRectHeight) }));
    }
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    cleanupRef.current = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    e.preventDefault();
  };

  useEffect(() => {
    return () => {
      if (cleanupRef.current) cleanupRef.current();
    };
  }, []);

  return {
    isMobile,
    panelSize: isMobile
      ? { width: window.innerWidth, height: null }
      : panelSize,
    isResizing,
    handleMouseDown,
  };
};
