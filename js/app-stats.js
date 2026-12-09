import { TAIWAN_CITIES } from './config.js';
import { fetchGovernmentAnimals } from './data.js';
import { renderBarChart, renderDoughnutChart, renderLineChart, onThemeChangeRenderCharts } from './charts.js';
import { initPageShell, initIcons, renderErrorAlert } from './theme.js';

initPageShell({ activePage: 'stats.html' });

let allGovAnimals = [];

function populateCityFilter() {
  const sel = document.getElementById('gov-stats-city');
  if (!sel) return;
  TAIWAN_CITIES.forEach((city) => {
    const opt = document.createElement('option');
    opt.value = city;
    opt.textContent = city;
    sel.appendChild(opt);
  });
}

function countBy(items, keyFn) {
  const map = new Map();
  items.forEach((item) => {
    const k = keyFn(item) || '未標示';
    map.set(k, (map.get(k) || 0) + 1);
  });
  return map;
}

function renderAllCharts() {
  if (allGovAnimals.length === 0) return;

  const scope = document.getElementById('gov-stats-scope')?.value || 'all';
  const city = document.getElementById('gov-stats-city')?.value || 'all';

  const list = allGovAnimals.filter((a) => {
    if (scope === 'open' && !a.isOpenForAdoption) return false;
    if (city !== 'all' && a.city !== city) return false;
    return true;
  });

  // KPIs
  const openCount = list.filter((a) => a.isOpenForAdoption).length;
  const validDays = list.map((a) => a.daysInShelter).filter((d) => d !== null && d >= 0);
  const avgDays = validDays.length ? Math.round(validDays.reduce((s, d) => s + d, 0) / validDays.length) : 0;
  const distinctCities = new Set(list.map((a) => a.city).filter(Boolean)).size;

  document.getElementById('gs-kpi-total').textContent = list.length.toLocaleString('zh-TW');
  document.getElementById('gs-kpi-open').textContent = openCount.toLocaleString('zh-TW');
  document.getElementById('gs-kpi-avg-days').textContent = `${avgDays.toLocaleString('zh-TW')} 天`;
  document.getElementById('gs-kpi-cities').textContent = distinctCities.toLocaleString('zh-TW');

  // 1. 種類
  const typeMap = countBy(list, (a) => a.animalType);
  const typeEntries = Array.from(typeMap.entries()).sort((a, b) => b[1] - a[1]);
  renderDoughnutChart('chart-gov-type', {
    labels: typeEntries.map((e) => e[0]),
    data: typeEntries.map((e) => e[1]),
  });

  // 2. 性別
  const sexMap = countBy(list, (a) => a.sex);
  const sexEntries = Array.from(sexMap.entries()).sort((a, b) => b[1] - a[1]);
  renderDoughnutChart('chart-gov-sex', {
    labels: sexEntries.map((e) => e[0]),
    data: sexEntries.map((e) => e[1]),
  });

  // 3. 縣市 Top 12
  const cityMap = countBy(list.filter((a) => a.city), (a) => a.city);
  const cityEntries = Array.from(cityMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12);
  renderBarChart('chart-gov-city', {
    labels: cityEntries.map((e) => e[0]),
    datasets: [{ label: '動物數', data: cityEntries.map((e) => e[1]) }],
    horizontal: true,
  });

  // 4. 品種 Top 10
  const breedMap = countBy(list, (a) => a.breed);
  const breedEntries = Array.from(breedMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);
  renderBarChart('chart-gov-breed', {
    labels: breedEntries.map((e) => e[0]),
    datasets: [{ label: '動物數', data: breedEntries.map((e) => e[1]) }],
    horizontal: true,
  });

  // 5. 入所天數區間
  const buckets = [
    { label: '0–7 天', count: 0 },
    { label: '8–30 天', count: 0 },
    { label: '31–90 天', count: 0 },
    { label: '91–365 天', count: 0 },
    { label: '365 天以上', count: 0 },
  ];
  list.forEach((a) => {
    const d = a.daysInShelter;
    if (d === null || d < 0) return;
    if (d <= 7) buckets[0].count++;
    else if (d <= 30) buckets[1].count++;
    else if (d <= 90) buckets[2].count++;
    else if (d <= 365) buckets[3].count++;
    else buckets[4].count++;
  });
  renderBarChart('chart-gov-days', {
    labels: buckets.map((b) => b.label),
    datasets: [{ label: '入所動物數', data: buckets.map((b) => b.count) }],
  });

  // 6. 每月入所數趨勢（近 12 個月）
  const monthMap = new Map();
  list.forEach((a) => {
    const m = (a.intakeDate || '').match(/^(\d{4})[\/\-](\d{1,2})/);
    if (!m) return;
    const ym = `${m[1]}-${m[2].padStart(2, '0')}`;
    monthMap.set(ym, (monthMap.get(ym) || 0) + 1);
  });
  const monthEntries = Array.from(monthMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12);
  renderLineChart('chart-gov-monthly', {
    labels: monthEntries.map((e) => e[0]),
    datasets: [{ label: '每月入所動物數', data: monthEntries.map((e) => e[1]), fill: true }],
  });
}

async function init() {
  const errEl = document.getElementById('gov-stats-error');
  try {
    allGovAnimals = await fetchGovernmentAnimals();
    renderAllCharts();
  } catch (err) {
    if (errEl) {
      errEl.innerHTML = renderErrorAlert(err.message || '無法載入政府收容統計資料', 'retry-gov-stats');
      document.getElementById('retry-gov-stats')?.addEventListener('click', () => init());
    }
    initIcons();
  }
}

document.getElementById('gov-stats-scope')?.addEventListener('change', renderAllCharts);
document.getElementById('gov-stats-city')?.addEventListener('change', renderAllCharts);
onThemeChangeRenderCharts(renderAllCharts);

populateCityFilter();
init();
