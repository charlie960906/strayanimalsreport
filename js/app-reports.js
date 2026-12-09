// Mapbox GL JS 由 HTML 以 CDN <script> 載入
const mapboxgl = window.mapboxgl;
import { MAPBOX_CONFIG, TAIWAN_CITIES } from './config.js';
import { fetchCommunityReports } from './data.js';
import {
  initPageShell,
  initIcons,
  renderSkeletonCards,
  escapeHtml,
  renderErrorAlert,
  renderEmptyState,
  renderReportCard,
  getReportNavUrl,
  isDarkTheme,
} from './theme.js';

initPageShell({ activePage: 'reports.html' });

const state = {
  reports: [],
  filteredReports: [],
  viewMode: 'list',
  map: null,
  markers: [],
};

function populateCityFilter() {
  const select = document.getElementById('filter-city');
  if (!select) return;
  TAIWAN_CITIES.forEach((city) => {
    const opt = document.createElement('option');
    opt.value = city;
    opt.textContent = city;
    select.appendChild(opt);
  });
}

function applyReportFilters() {
  const source = document.getElementById('filter-source')?.value || 'all';
  const type = document.getElementById('filter-type')?.value || 'all';
  const city = document.getElementById('filter-city')?.value || 'all';
  const keyword = (document.getElementById('filter-keyword')?.value || '').trim().toLowerCase();

  state.filteredReports = state.reports.filter((item) => {
    if (source !== 'all' && item.source !== source) return false;
    if (type !== 'all') {
      if (type === '其他') {
        if (item.animalType === '犬' || item.animalType === '貓') return false;
      } else if (item.animalType !== type) {
        return false;
      }
    }
    if (city !== 'all' && item.city !== city) return false;
    if (keyword) {
      const hay = `${item.name} ${item.city} ${item.location} ${item.features} ${item.animalType}`.toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });

  renderReports();
  if (state.viewMode === 'map') {
    updateMapMarkers();
  }
}

function renderReports() {
  const container = document.getElementById('reports-list-container');
  const countEl = document.getElementById('reports-count');
  if (countEl) {
    countEl.textContent = `共 ${state.filteredReports.length.toLocaleString('zh-TW')} 筆（全部 ${state.reports.length.toLocaleString('zh-TW')} 筆）`;
  }
  if (!container) return;

  if (state.filteredReports.length === 0) {
    const noDataAtAll = state.reports.length === 0;
    container.className = 'block';
    container.innerHTML = noDataAtAll
      ? renderEmptyState(
          '目前尚無民眾通報或走失協尋紀錄',
          '資料表目前為空白狀態（真實讀取自 Google Sheets）。若您在路上發現需要幫助的浪浪或遺失毛孩，歡迎立即填寫表單通報。',
          'report-found.html',
          '立即通報發現'
        )
      : renderEmptyState(
          '沒有符合篩選條件的通報案件',
          '請嘗試放寬縣市、類別或關鍵字條件，查看其他地區的通報紀錄。'
        );
    initIcons();
    return;
  }

  container.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6';
  container.innerHTML = state.filteredReports.map(renderReportCard).join('');
  initIcons();
}

function initOrUpdateMap() {
  const mapEl = document.getElementById('reports-mapbox-canvas');
  if (!mapEl) return;

  if (!state.map) {
    mapboxgl.accessToken = MAPBOX_CONFIG.accessToken;
    state.map = new mapboxgl.Map({
      container: mapEl,
      style: isDarkTheme() ? MAPBOX_CONFIG.styles.dark : MAPBOX_CONFIG.styles.light,
      center: MAPBOX_CONFIG.defaultCenter,
      zoom: MAPBOX_CONFIG.defaultZoom,
    });
    state.map.addControl(new mapboxgl.NavigationControl(), 'top-right');
    state.map.on('load', () => {
      updateMapMarkers();
    });
  } else {
    state.map.resize();
    updateMapMarkers();
  }
}

function updateMapMarkers() {
  if (!state.map) return;
  state.markers.forEach((m) => m.remove());
  state.markers = [];

  const withCoords = state.filteredReports.filter(
    (item) => item.lon !== null && item.lat !== null && Number.isFinite(item.lon) && Number.isFinite(item.lat)
  );

  const notice = document.getElementById('reports-map-notice');
  if (notice) {
    notice.textContent = `目前篩選共 ${state.filteredReports.length} 筆通報，其中 ${withCoords.length} 筆已標記於地圖（有經緯度就用經緯度，沒有則依縣市與地點定位）。`;
  }

  withCoords.forEach((item) => {
    const color = item.source === 'lost' ? '#C87D28' : '#D96B27';
    const detailUrl = `pet.html?source=${encodeURIComponent(item.source)}&id=${encodeURIComponent(item.id)}`;
    const navUrl = getReportNavUrl(item);
    const popupHtml = `
      <div class="min-w-[200px] space-y-1.5">
        <p class="text-xs font-semibold text-primary">${escapeHtml(item.sourceLabel)} · ${escapeHtml(item.animalType)}</p>
        <p class="font-bold text-sm">${escapeHtml(item.name)}</p>
        <p class="text-xs opacity-75">${escapeHtml(item.city)} ${escapeHtml(item.location)}</p>
        <div class="flex items-center gap-2 pt-2">
          <a href="${detailUrl}" class="btn btn-xs btn-primary">詳細資料</a>
          <a href="${navUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-xs btn-outline">導航</a>
        </div>
      </div>
    `;
    const marker = new mapboxgl.Marker({ color })
      .setLngLat([item.lon, item.lat])
      .setPopup(new mapboxgl.Popup({ offset: 22 }).setHTML(popupHtml))
      .addTo(state.map);
    state.markers.push(marker);
  });

  if (withCoords.length > 0) {
    const bounds = new mapboxgl.LngLatBounds();
    withCoords.forEach((i) => bounds.extend([i.lon, i.lat]));
    state.map.fitBounds(bounds, { padding: 60, maxZoom: 13 });
  }
}

function setViewMode(mode) {
  state.viewMode = mode;
  const listEl = document.getElementById('reports-list-container');
  const mapEl = document.getElementById('reports-map-container');
  const listBtn = document.getElementById('btn-view-list');
  const mapBtn = document.getElementById('btn-view-map');
  const isMap = mode === 'map';

  listEl?.classList.toggle('hidden', isMap);
  mapEl?.classList.toggle('hidden', !isMap);
  listBtn?.classList.toggle('btn-primary', !isMap);
  listBtn?.classList.toggle('btn-ghost', isMap);
  mapBtn?.classList.toggle('btn-primary', isMap);
  mapBtn?.classList.toggle('btn-ghost', !isMap);
  if (isMap) initOrUpdateMap();
}

async function loadReports(forceRefresh = false) {
  const statusArea = document.getElementById('reports-status-area');
  const listContainer = document.getElementById('reports-list-container');
  if (listContainer) {
    listContainer.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6';
    listContainer.innerHTML = renderSkeletonCards(6);
  }
  try {
    const res = await fetchCommunityReports({ forceRefresh });
    state.reports = res.items;
    if (statusArea) {
      statusArea.innerHTML = res.partialErrors.length
        ? renderErrorAlert(`部分通報資料讀取失敗：${res.partialErrors.join('；')}`)
        : '';
    }
    applyReportFilters();
  } catch (err) {
    if (statusArea) {
      statusArea.innerHTML = renderErrorAlert(err.message || '無法讀取民眾通報資料', 'retry-reports-btn');
      document.getElementById('retry-reports-btn')?.addEventListener('click', () => loadReports(true));
    }
    if (listContainer) listContainer.innerHTML = '';
    initIcons();
  }
}

// 支援從網址帶入類別，例如 reports.html?source=lost
function applyUrlParams() {
  const params = new URLSearchParams(location.search);
  const source = params.get('source');
  const sourceSelect = document.getElementById('filter-source');
  if (sourceSelect && (source === 'found' || source === 'lost')) sourceSelect.value = source;
}

populateCityFilter();
applyUrlParams();

['filter-source', 'filter-type', 'filter-city'].forEach((id) => {
  document.getElementById(id)?.addEventListener('change', applyReportFilters);
});
document.getElementById('filter-keyword')?.addEventListener('input', applyReportFilters);
document.getElementById('btn-reset-filters')?.addEventListener('click', () => {
  document.getElementById('filter-source').value = 'all';
  document.getElementById('filter-type').value = 'all';
  document.getElementById('filter-city').value = 'all';
  document.getElementById('filter-keyword').value = '';
  applyReportFilters();
});

document.getElementById('btn-view-list')?.addEventListener('click', () => setViewMode('list'));
document.getElementById('btn-view-map')?.addEventListener('click', () => setViewMode('map'));
document.getElementById('btn-refresh-reports')?.addEventListener('click', () => loadReports(true));

window.addEventListener('strayhome:themechange', (e) => {
  if (state.map) {
    state.map.setStyle(e.detail.dark ? MAPBOX_CONFIG.styles.dark : MAPBOX_CONFIG.styles.light);
  }
});

loadReports();
