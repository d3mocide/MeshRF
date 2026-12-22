import React from 'react';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { useUI } from '../../context/UIContext';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const ProfileChart = ({ data }) => {
  const { units, theme } = useUI();

  if (!data || !data.terrain_profile) return null;

  const isImperial = units === 'imperial';
  const distFactor = isImperial ? 0.621371 : 1;
  const elevFactor = isImperial ? 3.28084 : 1;
  const distUnit = isImperial ? 'mi' : 'km';
  const elevUnit = isImperial ? 'ft' : 'm';

  const terrain = data.terrain_profile.map((h) => Number((h * elevFactor).toFixed(1)));
  const los = data.los_profile.map((h) => Number((h * elevFactor).toFixed(1)));
  const fresnel = data.fresnel_profile.map((r) => r * elevFactor);
  const dist = data.dist_km * distFactor;

  const labels = terrain.map((_, i) => ((i / (terrain.length - 1)) * dist).toFixed(2));
  const fresnelTop = los.map((h, i) => h + fresnel[i]);
  const fresnelBottom = los.map((h, i) => h - fresnel[i]);

  const isLight = theme === 'light';
  const textColor = isLight ? '#334155' : '#a1a1aa';
  const titleColor = isLight ? '#0f172a' : '#fafafa';
  const gridColor = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)';

  const chartData = {
    labels,
    datasets: [
      {
        label: 'Terrain',
        data: terrain,
        borderColor: '#a67c52',
        backgroundColor: 'rgba(120, 90, 70, 0.45)',
        fill: true,
        pointRadius: 0,
        borderWidth: 2,
        tension: 0.1,
      },
      {
        label: 'Line of Sight',
        data: los,
        borderColor:
          data.min_clearance_ratio >= 0.6
            ? '#4ade80'
            : data.min_clearance_ratio >= 0
              ? '#facc15'
              : '#f87171',
        borderWidth: 2,
        pointRadius: 0,
        borderDash: [5, 4],
        fill: false,
      },
      {
        label: '1st Fresnel Zone',
        data: fresnelTop,
        borderColor: 'rgba(96, 165, 250, 0.45)',
        backgroundColor: 'rgba(96, 165, 250, 0.12)',
        borderWidth: 1,
        pointRadius: 0,
        fill: '+1',
      },
      {
        label: 'Fresnel Bottom',
        data: fresnelBottom,
        borderColor: 'rgba(96, 165, 250, 0.45)',
        borderWidth: 1,
        pointRadius: 0,
        fill: false,
        hidden: true,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        labels: { color: textColor, boxWidth: 12, font: { size: 11 } },
      },
      tooltip: {
        mode: 'index',
        intersect: false,
      },
      title: {
        display: true,
        text: `Link Profile (${dist.toFixed(2)} ${distUnit})`,
        color: titleColor,
        font: { size: 12, weight: '600' },
      },
    },
    scales: {
      x: {
        title: { display: true, text: `Distance (${distUnit})`, color: textColor },
        ticks: { color: textColor, maxTicksLimit: 10 },
        grid: { color: gridColor },
      },
      y: {
        title: { display: true, text: `Elevation (${elevUnit})`, color: textColor },
        ticks: { color: textColor },
        grid: { color: gridColor },
      },
    },
    interaction: {
      mode: 'nearest',
      axis: 'x',
      intersect: false,
    },
  };

  return (
    <div className="h-[320px] w-full rounded-[8px] bg-surface border border-border p-3">
      <Line data={chartData} options={options} />
    </div>
  );
};

export default ProfileChart;
