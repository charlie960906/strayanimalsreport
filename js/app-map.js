// Mapbox GL JS 由 HTML 以 CDN <script> 載入
const mapboxgl = window.mapboxgl;
import { MAPBOX_CONFIG, TAIWAN_CITIES } from './config.js';
import { fetchCommunityReports, fetchShelters } from './data.js';
import {
  initPageShell,
  initIcons,
  escapeHtml,
  getGoogleMapsNavUrl,
  getReportNavUrl,
  renderErrorAlert,
  showToast,
  isDarkTheme,
} from './theme.js';

initPageShell({ activePage: 'map.html' });

const state = {
  shelters: [],
  found: [],
  lost: [],
  filtered: [],
  viewMode: 'map',
  map: null,
  markers: [],
  userCoords: null,
};

function populateCities() {
  const select = document.getElementById('map-filter-city');
  if (!select) return;
  TAIWAN_CITIES.forEach((city) => {
    const opt = document.createElement('option');
    opt.value = city;
    opt.textContent = city;
    select.appendChild(opt);
  });
}

function calcDistanceKm(lon1, lat1, lon2, lat2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function buildMarkerElement(color, label) {
  const el = document.createElement('div');
  el.className = 'w-6 h-6 rounded-full border-2 border-white shadow-md cursor-pointer flex items-center justify-center text-[10px] font-bold text-white';
  el.style.backgroundColor = color;
  el.textContent = label;
  return el;
}

function applyFilters() {
  const showShelters = document.getElementById('layer-shelters')?.checked ?? true;
  const showFound = document.getElementById('layer-found')?.checked ?? true;
  const showLost = document.getElementById('layer-lost')?.checked ?? true;
  const city = document.getElementById('map-filter-city')?.value || 'all';
  const type = document.getElementById('map-filter-type')?.value || 'all';
  const keyword = (document.getElementById('map-filter-keyword')?.value || '').trim().toLowerCase();

  const combined = [];

  if (showShelters && type === 'all') {
    state.shelters.forEach((s) => {
      combined.push({
        kind: 'shelter',
        kindLabel: '公立收容所',
        color: '#1F5E3B',
        badge: '所',
        id: s.id,
        title: s.shelterName,
        city: s.city,
        subtitle: s.address,
        extra: s.openTime,
        phone: s.phone,
        lon: s.lon,
        lat: s.lat,
        detailHref: `shelter.html?id=${encodeURIComponent(s.id)}`,
      });
    });
  }

  if (showFound) {
    state.found.forEach((f) => {
      if (type !== 'all' && f.animalType !== type) return;
      combined.push({
        kind: 'found',
        kindLabel: '發現通報',
        color: '#D96B27',
        badge: '發',
        id: f.id,
        title: f.name,
        city: f.city,
        subtitle: f.location || f.city,
        extra: f.features,
        date: f.date,
        lon: f.lon,
        lat: f.lat,
        navUrl: getReportNavUrl(f),
        detailHref: `pet.html?source=found&id=${encodeURIComponent(f.id)}`,
      });
    });
  }

  if (showLost) {
    state.lost.forEach((l) => {
      if (type !== 'all' && l.animalType !== type) return;
      combined.push({
        kind: 'lost',
        kindLabel: '走失寵物',
        color: '#C87D28',
        badge: '失',
        id: l.id,
        title: l.name,
        city: l.city,
        subtitle: l.location || l.city,
        extra: l.features,
        date: l.date,
        lon: l.lon,
        lat: l.lat,
        navUrl: getReportNavUrl(l),
        detailHref: `pet.html?source=lost&id=${encodeURIComponent(l.id)}`,
      });
    });
  }

  state.filtered = combined.filter((item) => {
    if (city !== 'all' && item.city !== city) return false;
    if (keyword) {
      const hay = `${item.title} ${item.city} ${item.subtitle} ${item.extra}`.toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });

  if (state.userCoords) {
    state.filtered.sort((a, b) => {
      const da = a.lon && a.lat ? calcDistanceKm(state.userCoords.lon, state.userCoords.lat, a.lon, a.lat) : 99999;
      const db = b.lon && b.lat ? calcDistanceKm(state.userCoords.lon, state.userCoords.lat, b.lon, b.lat) : 99999;
      return da - db;
    });
  }

  renderMapMarkers();
  renderSideList();
  renderGridList();
}

// 通報：有經緯度用經緯度、沒有用地址；收容所用座標
function getItemNavUrl(item) {
  return item.navUrl || getGoogleMapsNavUrl(item.lon, item.lat, `${item.title} ${item.subtitle}`);
}

function renderMapMarkers() {
  if (!state.map) return;
  state.markers.forEach((m) => m.remove());
  state.markers = [];

  const mappable = state.filtered.filter((i) => i.lon !== null && i.lat !== null);
  const statsLine = document.getElementById('map-stats-line');
  if (statsLine) {
    statsLine.textContent = `符合條件共 ${state.filtered.length} 筆，其中 ${mappable.length} 筆標記於地圖（通報有經緯度就用經緯度，沒有則依縣市與地點定位）。`;
  }

  mappable.forEach((item) => {
    const navUrl = getItemNavUrl(item);
    const popupHtml = `
      <div class="min-w-[220px] space-y-1.5">
        <p class="text-xs font-semibold" style="color:${item.color}">${escapeHtml(item.kindLabel)} · ${escapeHtml(item.city || '')}</p>
        <p class="font-bold text-sm">${escapeHtml(item.title)}</p>
        <p class="text-xs opacity-75">${escapeHtml(item.subtitle || '')}</p>
        ${item.phone ? `<p class="text-xs opacity-75">電話：${escapeHtml(item.phone)}</p>` : ''}
        <div class="flex items-center gap-2 pt-2">
          <a href="${item.detailHref}" class="btn btn-xs btn-primary">查看詳情</a>
          <a href="${navUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-xs btn-outline">Google Maps 導航</a>
        </div>
      </div>
    `;

    const el = buildMarkerElement(item.color, item.badge);
    const marker = new mapboxgl.Marker({ element: el })
      .setLngLat([item.lon, item.lat])
      .setPopup(new mapboxgl.Popup({ offset: 18 }).setHTML(popupHtml))
      .addTo(state.map);

    item._marker = marker;
    state.markers.push(marker);
  });
}

function renderSideList() {
  const listEl = document.getElementById('map-side-list');
  if (!listEl) return;

  if (state.filtered.length === 0) {
    listEl.innerHTML = `<p class="text-sm text-base-content/60 py-8 text-center">沒有符合條件的據點或通報</p>`;
    return;
  }

  listEl.innerHTML = state.filtered
    .map((item, idx) => {
      const distText =
        state.userCoords && item.lon && item.lat
          ? ` · 距離約 ${calcDistanceKm(state.userCoords.lon, state.userCoords.lat, item.lon, item.lat).toFixed(1)} km`
          : '';
      const navUrl = getItemNavUrl(item);
      return `
        <div class="py-3 pr-1 space-y-1">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-semibold" style="color:${item.color}">${escapeHtml(item.kindLabel)} · ${escapeHtml(item.city)}${escapeHtml(distText)}</span>
            ${item.lon && item.lat ? `<button type="button" data-fly-idx="${idx}" class="text-primary hover:underline cursor-pointer">定位</button>` : '<span class="opacity-50">查無位置</span>'}
          </div>
          <a href="${item.detailHref}" class="block font-semibold text-sm hover:text-primary">${escapeHtml(item.title)}</a>
          <p class="text-xs text-base-content/70 line-clamp-2">${escapeHtml(item.subtitle || item.extra || '')}</p>
          <div class="flex gap-3 pt-1 text-xs">
            <a href="${item.detailHref}" class="underline">查看詳情</a>
            <a href="${navUrl}" target="_blank" rel="noopener noreferrer" class="underline text-secondary">Google Maps 導航</a>
          </div>
        </div>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-fly-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = state.filtered[Number(btn.getAttribute('data-fly-idx'))];
      if (item && item.lon && item.lat && state.map) {
        state.map.flyTo({ center: [item.lon, item.lat], zoom: 14 });
        item._marker?.togglePopup();
      }
    });
  });
}

function renderGridList() {
  const el = document.getElementById('map-list-wrapper');
  if (!el) return;
  if (state.filtered.length === 0) {
    el.innerHTML = `<div class="col-span-full surface-card p-8 text-center text-sm text-base-content/65">沒有符合條件的項目</div>`;
    return;
  }
  el.innerHTML = state.filtered
    .map((item) => {
      const navUrl = getItemNavUrl(item);
      return `
        <article class="surface-card p-5 flex flex-col justify-between gap-3">
          <div>
            <p class="text-xs font-semibold mb-1" style="color:${item.color}">${escapeHtml(item.kindLabel)} · ${escapeHtml(item.city)}</p>
            <h3 class="font-display text-lg font-bold">${escapeHtml(item.title)}</h3>
            <p class="text-sm text-base-content/75 mt-1">${escapeHtml(item.subtitle || '')}</p>
            ${item.extra ? `<p class="text-xs text-base-content/60 mt-2 line-clamp-2">${escapeHtml(item.extra)}</p>` : ''}
          </div>
          <div class="flex items-center justify-between gap-2 pt-3 border-t border-base-content/10">
            <a href="${item.detailHref}" class="btn btn-xs btn-primary">查看詳情</a>
            <a href="${navUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-xs btn-outline">導航前往</a>
          </div>
        </article>
      `;
    })
    .join('');
}

function initMapbox() {
  mapboxgl.accessToken = MAPBOX_CONFIG.accessToken;
  state.map = new mapboxgl.Map({
    container: 'full-mapbox-canvas',
    style: isDarkTheme() ? MAPBOX_CONFIG.styles.dark : MAPBOX_CONFIG.styles.light,
    center: MAPBOX_CONFIG.defaultCenter,
    zoom: MAPBOX_CONFIG.defaultZoom,
  });
  state.map.addControl(new mapboxgl.NavigationControl(), 'top-right');
  state.map.on('load', () => {
    renderMapMarkers();
  });
}

function setMode(mode) {
  state.viewMode = mode;
  const mapWrap = document.getElementById('map-canvas-wrapper');
  const listWrap = document.getElementById('map-list-wrapper');
  const btnMap = document.getElementById('map-mode-map');
  const btnList = document.getElementById('map-mode-list');

  if (mode === 'list') {
    mapWrap?.classList.add('hidden');
    listWrap?.classList.remove('hidden');
    btnList?.classList.add('btn-primary');
    btnList?.classList.remove('btn-ghost');
    btnMap?.classList.remove('btn-primary');
    btnMap?.classList.add('btn-ghost');
  } else {
    listWrap?.classList.add('hidden');
    mapWrap?.classList.remove('hidden');
    btnMap?.classList.add('btn-primary');
    btnMap?.classList.remove('btn-ghost');
    btnList?.classList.remove('btn-primary');
    btnList?.classList.add('btn-ghost');
    state.map?.resize();
  }
}

async function loadAllMapData() {
  const errArea = document.getElementById('map-error-area');
  const [sheltersRes, reportsRes] = await Promise.allSettled([fetchShelters(), fetchCommunityReports()]);

  const errors = [];
  if (sheltersRes.status === 'fulfilled') {
    state.shelters = sheltersRes.value;
    document.getElementById('count-shelters').textContent = String(state.shelters.length);
  } else {
    errors.push(sheltersRes.reason?.message || '收容所讀取失敗');
  }

  if (reportsRes.status === 'fulfilled') {
    state.found = reportsRes.value.found;
    state.lost = reportsRes.value.lost;
    document.getElementById('count-found').textContent = String(state.found.length);
    document.getElementById('count-lost').textContent = String(state.lost.length);
    if (reportsRes.value.partialErrors.length) {
      errors.push(...reportsRes.value.partialErrors);
    }
  } else {
    errors.push(reportsRes.reason?.message || '通報資料讀取失敗');
  }

  if (errArea) {
    errArea.innerHTML = errors.length ? renderErrorAlert(errors.join('；')) : '';
  }
  applyFilters();
  initIcons();
}

document.getElementById('btn-locate-me')?.addEventListener('click', () => {
  if (!navigator.geolocation) {
    showToast('您的瀏覽器不支援地理定位功能', 'error');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      state.userCoords = { lon: pos.coords.longitude, lat: pos.coords.latitude };
      state.map?.flyTo({ center: [state.userCoords.lon, state.userCoords.lat], zoom: 11 });
      applyFilters();
      showToast('已依據您的目前位置由近到遠排序據點');
    },
    () => {
      showToast('無法取得您的定位權限', 'error');
    }
  );
});

['layer-shelters', 'layer-found', 'layer-lost', 'map-filter-city', 'map-filter-type'].forEach((id) => {
  document.getElementById(id)?.addEventListener('change', applyFilters);
});
document.getElementById('map-filter-keyword')?.addEventListener('input', applyFilters);
document.getElementById('map-mode-map')?.addEventListener('click', () => setMode('map'));
document.getElementById('map-mode-list')?.addEventListener('click', () => setMode('list'));

window.addEventListener('strayhome:themechange', (e) => {
  state.map?.setStyle(e.detail.dark ? MAPBOX_CONFIG.styles.dark : MAPBOX_CONFIG.styles.light);
});

populateCities();
initMapbox();
loadAllMapData();
