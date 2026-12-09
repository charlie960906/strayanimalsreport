import { TAIWAN_CITIES } from './config.js';
import { fetchShelters, fetchOpenAdoptAnimals } from './data.js';
import {
  initPageShell,
  initIcons,
  escapeHtml,
  getGoogleMapsNavUrl,
  renderErrorAlert,
  renderEmptyState,
  showToast,
} from './theme.js';

initPageShell({ activePage: 'shelters.html' });

const state = {
  shelters: [],
  adoptCounts: new Map(),
  userCoords: null,
};

function populateCityFilter() {
  const sel = document.getElementById('shelters-city');
  if (!sel) return;
  TAIWAN_CITIES.forEach((city) => {
    const opt = document.createElement('option');
    opt.value = city;
    opt.textContent = city;
    sel.appendChild(opt);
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

function renderShelters() {
  const grid = document.getElementById('shelters-grid');
  const summary = document.getElementById('shelters-summary');
  if (!grid) return;

  const city = document.getElementById('shelters-city')?.value || 'all';
  const keyword = (document.getElementById('shelters-keyword')?.value || '').trim().toLowerCase();

  let list = state.shelters.filter((s) => {
    if (city !== 'all' && s.city !== city) return false;
    if (keyword) {
      const hay = `${s.shelterName} ${s.city} ${s.address} ${s.phone}`.toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });

  if (state.userCoords) {
    list = [...list].sort((a, b) => {
      const da = a.lon && a.lat ? calcDistanceKm(state.userCoords.lon, state.userCoords.lat, a.lon, a.lat) : 99999;
      const db = b.lon && b.lat ? calcDistanceKm(state.userCoords.lon, state.userCoords.lat, b.lon, b.lat) : 99999;
      return da - db;
    });
  }

  if (summary) {
    summary.textContent = `顯示 ${list.length} 間公立動物收容所`;
  }

  if (list.length === 0) {
    grid.className = 'block';
    grid.innerHTML = renderEmptyState('查無符合條件的收容所', '請更換縣市或搜尋關鍵字。');
    initIcons();
    return;
  }

  grid.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5';
  grid.innerHTML = list
    .map((s) => {
      const detailUrl = `shelter.html?id=${encodeURIComponent(s.id)}`;
      const navUrl = getGoogleMapsNavUrl(s.lon, s.lat, `${s.shelterName} ${s.address}`);
      const adoptCount = state.adoptCounts.get(s.shelterName) || 0;
      const distText =
        state.userCoords && s.lon && s.lat
          ? ` · 距離約 ${calcDistanceKm(state.userCoords.lon, state.userCoords.lat, s.lon, s.lat).toFixed(1)} km`
          : '';
      return `
        <article class="surface-card surface-card-hover p-5 flex flex-col justify-between gap-4">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2 text-xs text-base-content/65">
              <span class="font-semibold text-secondary">${escapeHtml(s.city || '台灣')}${escapeHtml(distText)}</span>
              <span class="tabular-nums">開放認養 ${adoptCount.toLocaleString('zh-TW')} 隻</span>
            </div>
            <h2 class="font-display text-lg font-bold">
              <a href="${detailUrl}" class="hover:text-primary transition-colors">${escapeHtml(s.shelterName)}</a>
            </h2>
            <p class="text-sm text-base-content/75">${escapeHtml(s.address || '未提供地址')}</p>
            <p class="text-xs text-base-content/70 tabular-nums">電話：${escapeHtml(s.phone || '未提供')}</p>
            <p class="text-xs text-base-content/60 line-clamp-2">開放時間：${escapeHtml(s.openTime || '請洽收容所公告')}</p>
          </div>
          <div class="flex items-center justify-between gap-2 pt-3 border-t border-base-content/10">
            <a href="${detailUrl}" class="btn btn-sm btn-primary whitespace-nowrap">收容所詳情與動物</a>
            <a href="${navUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline whitespace-nowrap">導航</a>
          </div>
        </article>
      `;
    })
    .join('');

  initIcons();
}

async function loadData(forceRefresh = false) {
  const errArea = document.getElementById('shelters-error-area');
  if (errArea) errArea.innerHTML = '';

  const [sheltersRes, animalsRes] = await Promise.allSettled([
    fetchShelters({ forceRefresh }),
    fetchOpenAdoptAnimals({ forceRefresh }),
  ]);

  if (sheltersRes.status === 'rejected') {
    if (errArea) {
      errArea.innerHTML = renderErrorAlert(sheltersRes.reason?.message || '無法讀取公立收容所資料', 'retry-shelters-btn');
      document.getElementById('retry-shelters-btn')?.addEventListener('click', () => loadData(true));
    }
    initIcons();
    return;
  }

  state.shelters = sheltersRes.value;
  state.adoptCounts.clear();
  if (animalsRes.status === 'fulfilled') {
    animalsRes.value.forEach((a) => {
      state.adoptCounts.set(a.shelterName, (state.adoptCounts.get(a.shelterName) || 0) + 1);
    });
  }
  renderShelters();
}

document.getElementById('shelters-city')?.addEventListener('change', renderShelters);
document.getElementById('shelters-keyword')?.addEventListener('input', renderShelters);
document.getElementById('shelters-locate-btn')?.addEventListener('click', () => {
  if (!navigator.geolocation) {
    showToast('您的瀏覽器不支援地理定位', 'error');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      state.userCoords = { lon: pos.coords.longitude, lat: pos.coords.latitude };
      renderShelters();
      showToast('已依您目前位置由近到遠排序收容所');
    },
    () => showToast('無法取得地理定位權限', 'error')
  );
});

populateCityFilter();
loadData();
