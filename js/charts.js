// Chart.js 由 HTML 以 CDN <script> 載入
const Chart = window.Chart;
import { isDarkTheme } from './theme.js';
import { t } from './i18n.js';

const activeCharts = new Map();

const LIGHT_PALETTE = [
  '#D96B27', // warm orange
  '#1F5E3B', // forest green
  '#C87D28', // warm amber
  '#3D7A5A', // sage green
  '#8C4A27', // earthy sienna
  '#5D7052', // moss
  '#E09F5A', // apricot
  '#4A5D4E', // deep pine
];

const DARK_PALETTE = [
  '#E88342',
  '#3B9462',
  '#DFA04E',
  '#56B27E',
  '#C46C3B',
  '#7A996C',
  '#F0B574',
  '#6B8E76',
];

function getChartThemeColors() {
  const dark = isDarkTheme();
  return {
    dark,
    textColor: dark ? '#E5E0D5' : '#292524',
    mutedColor: dark ? '#9CA39D' : '#78716C',
    gridColor: dark ? 'rgba(243, 239, 230, 0.08)' : 'rgba(28, 25, 23, 0.08)',
    borderColor: dark ? '#1A221D' : '#FBF9F5',
    palette: dark ? DARK_PALETTE : LIGHT_PALETTE,
  };
}

export function destroyChart(canvasId) {
  const existing = activeCharts.get(canvasId);
  if (existing) {
    existing.destroy();
    activeCharts.delete(canvasId);
  }
}

export function renderBarChart(canvasId, { labels, datasets, horizontal = false, stacked = false }) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;
  destroyChart(canvasId);
  labels = labels.map((l) => t(l));

  const theme = getChartThemeColors();
  const formattedDatasets = datasets.map((ds, idx) => ({
    ...ds,
    label: t(ds.label),
    backgroundColor: ds.backgroundColor || theme.palette[idx % theme.palette.length],
    borderRadius: 6,
    maxBarThickness: 36,
  }));

  const chart = new Chart(canvas, {
    type: 'bar',
    data: { labels, datasets: formattedDatasets },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: formattedDatasets.length > 1,
          labels: { color: theme.textColor, font: { family: '"Plus Jakarta Sans", "Noto Sans TC", sans-serif' } },
        },
        tooltip: {
          titleFont: { family: '"Plus Jakarta Sans", "Noto Sans TC", sans-serif' },
          bodyFont: { family: '"JetBrains Mono", "Noto Sans TC", monospace' },
        },
      },
      scales: {
        x: {
          stacked,
          ticks: { color: theme.mutedColor },
          grid: { color: horizontal ? theme.gridColor : 'transparent' },
        },
        y: {
          stacked,
          beginAtZero: true,
          ticks: { color: theme.mutedColor, precision: 0 },
          grid: { color: horizontal ? 'transparent' : theme.gridColor },
        },
      },
    },
  });

  activeCharts.set(canvasId, chart);
  return chart;
}

export function renderDoughnutChart(canvasId, { labels, data, colors }) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;
  destroyChart(canvasId);
  labels = labels.map((l) => t(l));

  const theme = getChartThemeColors();
  const chart = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [
        {
          data,
          backgroundColor: colors || labels.map((_, i) => theme.palette[i % theme.palette.length]),
          borderColor: theme.borderColor,
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: theme.textColor,
            padding: 16,
            usePointStyle: true,
            font: { family: '"Plus Jakarta Sans", "Noto Sans TC", sans-serif', size: 12 },
          },
        },
      },
    },
  });

  activeCharts.set(canvasId, chart);
  return chart;
}

export function renderLineChart(canvasId, { labels, datasets }) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;
  destroyChart(canvasId);
  labels = labels.map((l) => t(l));

  const theme = getChartThemeColors();
  const formattedDatasets = datasets.map((ds, idx) => {
    const color = ds.borderColor || theme.palette[idx % theme.palette.length];
    return {
      tension: 0.3,
      fill: ds.fill ?? false,
      pointRadius: 4,
      pointHoverRadius: 6,
      borderWidth: 2.5,
      ...ds,
      label: t(ds.label),
      borderColor: color,
      backgroundColor: ds.backgroundColor || `${color}24`,
    };
  });

  const chart = new Chart(canvas, {
    type: 'line',
    data: { labels, datasets: formattedDatasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: formattedDatasets.length > 1,
          labels: { color: theme.textColor, usePointStyle: true },
        },
      },
      scales: {
        x: {
          ticks: { color: theme.mutedColor },
          grid: { color: 'transparent' },
        },
        y: {
          beginAtZero: true,
          ticks: { color: theme.mutedColor, precision: 0 },
          grid: { color: theme.gridColor },
        },
      },
    },
  });

  activeCharts.set(canvasId, chart);
  return chart;
}

export function onThemeChangeRenderCharts(callback) {
  window.addEventListener('strayhome:themechange', () => {
    callback();
  });
}
