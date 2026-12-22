import React, { useState, useRef } from 'react';
import PropTypes from 'prop-types';

const LinkProfileChart = ({
  profileWithStats,
  width = 320,
  height = 150,
  units = 'metric',
  margin = 100,
  losColor,
  onHoverPoint,
}) => {
  const [hoverIdx, setHoverIdx] = useState(null);
  const svgRef = useRef(null);

  if (!profileWithStats || profileWithStats.length === 0) return null;

  const isImperial = units === 'imperial';
  const distFactor = isImperial ? 0.621371 : 1;
  const heightFactor = isImperial ? 3.28084 : 1;
  const distUnit = isImperial ? 'mi' : 'km';
  const heightUnit = isImperial ? 'ft' : 'm';

  let finalLosColor = losColor;
  if (!finalLosColor) {
    finalLosColor = '#4ade80';
    if (margin < 0) finalLosColor = '#f87171';
    else if (margin < 10) finalLosColor = '#facc15';
  }

  let minElev = Math.min(
    ...profileWithStats.map((p) => p.effectiveTerrain ?? p.elevation),
    ...profileWithStats.map((p) => p.losHeight - p.f1Radius)
  );
  let maxElev = Math.max(
    ...profileWithStats.map((p) => p.losHeight + p.f1Radius),
    ...profileWithStats.map((p) => p.effectiveTerrain ?? p.elevation)
  );

  const range = maxElev - minElev;
  const padding = range * 0.12 || 10;
  minElev -= padding;
  maxElev += padding;

  const totalDist = profileWithStats[profileWithStats.length - 1].distance || 1;
  const totalDistLabel = (totalDist * distFactor).toFixed(2);

  const startLabel = (profileWithStats[0].losHeight * heightFactor).toFixed(0);
  const endLabel = (
    profileWithStats[profileWithStats.length - 1].losHeight * heightFactor
  ).toFixed(0);

  const padX = 12;
  const padTop = 18;
  const padBottom = 18;
  const plotW = Math.max(40, width - padX * 2);
  const plotH = Math.max(40, height - padTop - padBottom);

  const scaleX = (d) => padX + (d / totalDist) * plotW;
  const scaleY = (e) => padTop + plotH - ((e - minElev) / (maxElev - minElev)) * plotH;

  let terrainFillPath = `M ${scaleX(0)} ${height - padBottom}`;
  let terrainStrokePath = '';
  profileWithStats.forEach((pt, i) => {
    const elev = pt.effectiveTerrain !== undefined ? pt.effectiveTerrain : pt.elevation;
    const x = scaleX(pt.distance);
    const y = scaleY(elev);
    terrainFillPath += ` L ${x} ${y}`;
    terrainStrokePath += `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
  });
  terrainFillPath += ` L ${scaleX(totalDist)} ${height - padBottom} Z`;

  let bareEarthPath = '';
  if (profileWithStats[0].earthBulge !== undefined) {
    profileWithStats.forEach((pt, i) => {
      const ground = pt.elevation + pt.earthBulge;
      bareEarthPath += `${i === 0 ? 'M' : 'L'} ${scaleX(pt.distance)} ${scaleY(ground)}`;
    });
  }

  const losPath = `M ${scaleX(0)} ${scaleY(profileWithStats[0].losHeight)} L ${scaleX(
    totalDist
  )} ${scaleY(profileWithStats[profileWithStats.length - 1].losHeight)}`;

  let f1BottomPath = '';
  profileWithStats.forEach((pt, i) => {
    const f1Bottom = pt.losHeight - pt.f1Radius;
    f1BottomPath += `${i === 0 ? 'M' : 'L'} ${scaleX(pt.distance)} ${scaleY(f1Bottom)}`;
  });

  const handlePointer = (clientX) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const frac = Math.max(0, Math.min(1, (relX - padX) / plotW));
    const idx = Math.round(frac * (profileWithStats.length - 1));
    setHoverIdx(idx);
    if (onHoverPoint) {
      const pt = profileWithStats[idx];
      onHoverPoint(pt ? { lat: pt.lat, lng: pt.lng, distance: pt.distance } : null);
    }
  };

  const handleLeave = () => {
    setHoverIdx(null);
    if (onHoverPoint) onHoverPoint(null);
  };

  const hovered = hoverIdx !== null ? profileWithStats[hoverIdx] : null;
  const hoverX = hovered ? scaleX(hovered.distance) : 0;
  const hoverTerrainElev = hovered
    ? hovered.effectiveTerrain !== undefined
      ? hovered.effectiveTerrain
      : hovered.elevation
    : 0;
  const hoverClearance = hovered
    ? hovered.losHeight - hoverTerrainElev
    : 0;

  return (
    <div className="rounded-[8px] bg-surface border border-border overflow-hidden">
      {/* Live Hover Telemetry Header */}
      <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-border text-[10px] font-mono tabular-nums">
        <span className="font-sans font-semibold uppercase tracking-wider text-ink-muted">
          Terrain Profile
        </span>
        {hovered ? (
          <span className="text-warn font-medium">
            {(hovered.distance * distFactor).toFixed(2)} {distUnit} · Elev{' '}
            {(hoverTerrainElev * heightFactor).toFixed(0)} {heightUnit} · Clr{' '}
            {hoverClearance >= 0 ? '+' : ''}
            {(hoverClearance * heightFactor).toFixed(0)} {heightUnit}
          </span>
        ) : (
          <span className="text-ink-muted font-sans">Hover to inspect path</span>
        )}
      </div>

      <svg
        ref={svgRef}
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="block cursor-crosshair touch-none"
        onMouseMove={(e) => handlePointer(e.clientX)}
        onMouseLeave={handleLeave}
        onTouchMove={(e) => {
          if (e.touches[0]) handlePointer(e.touches[0].clientX);
        }}
        onTouchEnd={handleLeave}
      >
        {/* Subtle horizontal reference gridlines */}
        {[0.25, 0.5, 0.75].map((frac) => {
          const y = padTop + plotH * frac;
          return (
            <line
              key={frac}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="currentColor"
              opacity="0.08"
            />
          );
        })}

        {/* Effective terrain polygon & ridgeline */}
        <path d={terrainFillPath} fill="#785a46" opacity="0.52" />
        <path d={terrainStrokePath} fill="none" stroke="#a67c52" strokeWidth="1.4" />

        {/* Bare Earth */}
        {bareEarthPath && (
          <path d={bareEarthPath} fill="none" stroke="#8d6e63" strokeWidth="1" opacity="0.45" />
        )}

        {/* 1st Fresnel Bottom Boundary */}
        <path
          d={f1BottomPath}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="1.2"
          strokeDasharray="3,3"
          opacity="0.75"
        />

        {/* Line of Sight */}
        <path d={losPath} fill="none" stroke={finalLosColor} strokeWidth="2" />

        {/* Interactive Hover Crosshair */}
        {hovered && (
          <g>
            <line
              x1={hoverX}
              y1={padTop}
              x2={hoverX}
              y2={height - padBottom}
              stroke="var(--signal-warn)"
              strokeWidth="1"
              strokeDasharray="2,2"
            />
            <circle
              cx={hoverX}
              cy={scaleY(hovered.losHeight)}
              r="3.5"
              fill="var(--signal-warn)"
              stroke="var(--bg-panel-solid)"
              strokeWidth="1.5"
            />
            <circle
              cx={hoverX}
              cy={scaleY(hoverTerrainElev)}
              r="3"
              fill="#d6a574"
              stroke="var(--bg-panel-solid)"
              strokeWidth="1.2"
            />
          </g>
        )}

        {/* Endpoint Elevation & Distance Labels */}
        <text
          x={padX}
          y={12}
          fill="var(--signal-good)"
          fontWeight="700"
          fontSize="10"
          textAnchor="start"
        >
          A: {startLabel} {heightUnit}
        </text>
        <text
          x={width - padX}
          y={12}
          fill="var(--signal-bad)"
          fontWeight="700"
          fontSize="10"
          textAnchor="end"
        >
          B: {endLabel} {heightUnit}
        </text>

        <text
          x={padX}
          y={height - 4}
          fill="var(--text-muted)"
          fontSize="10"
          textAnchor="start"
        >
          0 {distUnit}
        </text>
        <text
          x={width - padX}
          y={height - 4}
          fill="var(--text-muted)"
          fontSize="10"
          textAnchor="end"
        >
          {totalDistLabel} {distUnit}
        </text>
      </svg>
    </div>
  );
};

LinkProfileChart.propTypes = {
  profileWithStats: PropTypes.arrayOf(
    PropTypes.shape({
      distance: PropTypes.number.isRequired,
      elevation: PropTypes.number,
      effectiveTerrain: PropTypes.number,
      losHeight: PropTypes.number,
      f1Radius: PropTypes.number,
      lat: PropTypes.number,
      lng: PropTypes.number,
    })
  ).isRequired,
  width: PropTypes.number,
  height: PropTypes.number,
  units: PropTypes.oneOf(['metric', 'imperial']),
  margin: PropTypes.number,
  losColor: PropTypes.string,
  onHoverPoint: PropTypes.func,
};

export default LinkProfileChart;
