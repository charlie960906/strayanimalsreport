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
  renderSkeletonCards,
} from './theme.js';
import { t } from './i18n.js';

const ITINERARY_KEY = 'strayhome-itinerary';
const ITINERARY_MAX = 10; // Google Maps 網址最多 1 起點 + 9 中途點 + 終點

initPageShell({ activePage: 'shelters.html' });

const state = {
  shelters: [],
  adoptCounts: new Map(),
  userCoords: null,
  itinerary: loadItinerary(), // 收容所 id 陣列（依參訪順序）
};

// ── 參訪路線規劃 ──
function loadItinerary() {
  try {
    const list = JSON.parse(localStorage.getItem(ITINERARY_KEY) || '[]');
    return Array.isArray(list) ? list.slice(0, ITINERARY_MAX) : [];
  } catch {
    return [];
  }
}

function saveItinerary() {
  try {
    localStorage.setItem(ITINERARY_KEY, JSON.stringify(state.itinerary));
  } catch {
    // Ignore storage errors
  }
}

function getItineraryStops() {
  return state.itinerary.map((id) => state.shelters.find((s) => s.id === id)).filter(Boolean);
}

function hasCoords(s) {
  return Number.isFinite(s.lon) && Number.isFinite(s.lat) && s.lon !== 0 && s.lat !== 0;
}

function stopToMapsParam(s) {
  return hasCoords(s) ? `${s.lat},${s.lon}` : `${s.shelterName} ${s.address}`;
}

// Google Maps 多點路線網址：未指定起點時，Google Maps 會以使用者目前位置為起點
function buildGoogleMapsRouteUrl(stops) {
  const params = new URLSearchParams({ api: '1', travelmode: 'driving' });
  if (state.userCoords) params.set('origin', `${state.userCoords.lat},${state.userCoords.lon}`);
  params.set('destination', stopToMapsParam(stops[stops.length - 1]));
  if (stops.length > 1) params.set('waypoints', stops.slice(0, -1).map(stopToMapsParam).join('|'));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

function estimateRouteKm(stops) {
  const points = [];
  if (state.userCoords) points.push(state.userCoords);
  stops.forEach((s) => hasCoords(s) && points.push({ lon: s.lon, lat: s.lat }));
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += calcDistanceKm(points[i - 1].lon, points[i - 1].lat, points[i].lon, points[i].lat);
  }
  return total;
}

// 最近鄰居法：從目前位置（或第一站）出發，每次走到最近的下一站
function optimizeItinerary() {
  const stops = getItineraryStops();
  const withCoords = stops.filter(hasCoords);
  const noCoords = stops.filter((s) => !hasCoords(s));
  if (withCoords.length < 2) {
    showToast(t('至少需要兩個有座標的收容所才能自動排序'), 'info');
    return;
  }
  const remaining = [...withCoords];
  const ordered = [];
  let current = state.userCoords || remaining.shift();
  if (!state.userCoords) ordered.push(current);
  while (remaining.length) {
    let bestIdx = 0;
    let bestDist = Infinity;
    remaining.forEach((s, i) => {
      const d = calcDistanceKm(current.lon, current.lat, s.lon, s.lat);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    });
    current = remaining.splice(bestIdx, 1)[0];
    ordered.push(current);
  }
  state.itinerary = [...ordered, ...noCoords].map((s) => s.id);
  saveItinerary();
  renderItinerary();
  showToast(t(state.userCoords ? '已從您目前位置排出最順路線' : '已從第一站排出最順路線'));
}

function toggleItineraryStop(id) {
  const idx = state.itinerary.indexOf(id);
  if (idx >= 0) {
    state.itinerary.splice(idx, 1);
  } else {
    if (state.itinerary.length >= ITINERARY_MAX) {
      showToast(t(`路線最多 ${ITINERARY_MAX} 站`), 'info');
      return;
    }
    state.itinerary.push(id);
  }
  saveItinerary();
  renderItinerary();
  renderShelters();
}

function moveItineraryStop(id, delta) {
  const idx = state.itinerary.indexOf(id);
  const target = idx + delta;
  if (idx < 0 || target < 0 || target >= state.itinerary.length) return;
  [state.itinerary[idx], state.itinerary[target]] = [state.itinerary[target], state.itinerary[idx]];
  saveItinerary();
  renderItinerary();
}

function renderItinerary() {
  const listEl = document.getElementById('itinerary-list');
  const footerEl = document.getElementById('itinerary-footer');
  const optimizeBtn = document.getElementById('itinerary-optimize-btn');
  const clearBtn = document.getElementById('itinerary-clear-btn');
  if (!listEl || !footerEl) return;
  const stops = getItineraryStops();
  optimizeBtn?.classList.toggle('hidden', stops.length < 2);
  clearBtn?.classList.toggle('hidden', stops.length === 0);

  if (stops.length === 0) {
    listEl.innerHTML = `<li class="rounded-xl border border-dashed border-base-content/20 p-4 text-center text-sm text-base-content/60">尚未加入任何收容所</li>`;
    footerEl.innerHTML = '';
    initIcons();
    return;
  }

  listEl.innerHTML = stops
    .map(
      (s, i) => `
      <li class="flex items-center gap-3 rounded-xl bg-base-200 px-3 py-2">
        <span class="w-7 h-7 shrink-0 rounded-full bg-secondary text-secondary-content text-xs font-bold flex items-center justify-center tabular-nums">${i + 1}</span>
        <div class="min-w-0 flex-1">
          <a href="shelter.html?id=${encodeURIComponent(s.id)}" class="text-sm font-semibold hover:text-primary line-clamp-1">${escapeHtml(s.shelterName)}</a>
          <p class="text-xs text-base-content/60 line-clamp-1">${escapeHtml(s.address || '未提供地址')}</p>
        </div>
        <div class="flex items-center gap-0.5 shrink-0">
          <button type="button" data-itin-move="${escapeHtml(s.id)}" data-delta="-1" class="btn btn-ghost btn-xs btn-square" aria-label="往前移" title="往前移" ${i === 0 ? 'disabled' : ''}><i data-lucide="chevron-up" class="w-4 h-4"></i></button>
          <button type="button" data-itin-move="${escapeHtml(s.id)}" data-delta="1" class="btn btn-ghost btn-xs btn-square" aria-label="往後移" title="往後移" ${i === stops.length - 1 ? 'disabled' : ''}><i data-lucide="chevron-down" class="w-4 h-4"></i></button>
          <button type="button" data-itin-remove="${escapeHtml(s.id)}" class="btn btn-ghost btn-xs btn-square text-error" aria-label="移除" title="移除"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
      </li>`
    )
    .join('');

  const km = estimateRouteKm(stops);
  footerEl.innerHTML = `
    <p class="text-xs text-base-content/65 tabular-nums">
      共 ${stops.length} 站${km > 0 ? ` · 直線距離合計約 ${km.toFixed(1)} km` : ''}${state.userCoords ? '（含從目前位置出發）' : ''}
    </p>
    <a href="${buildGoogleMapsRouteUrl(stops)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm whitespace-nowrap">
      <i data-lucide="navigation" class="w-4 h-4"></i>
      <span>用 Google Maps 開啟路線</span>
    </a>`;
  initIcons();
}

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
      const inRoute = state.itinerary.includes(s.id);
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
            <div class="flex items-center gap-2">
              <button type="button" data-itin-toggle="${escapeHtml(s.id)}" aria-pressed="${inRoute}" class="btn btn-sm whitespace-nowrap ${inRoute ? 'btn-secondary' : 'btn-ghost'}">
                <i data-lucide="${inRoute ? 'check' : 'plus'}" class="w-4 h-4"></i>
                <span>${inRoute ? '已在路線' : '加入路線'}</span>
              </button>
              <a href="${navUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline whitespace-nowrap">導航</a>
            </div>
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
  const grid = document.getElementById('shelters-grid');
  if (grid && state.shelters.length === 0) grid.innerHTML = renderSkeletonCards(6, { photo: false });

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
  // 移除已不存在的收容所
  state.itinerary = state.itinerary.filter((id) => state.shelters.some((s) => s.id === id));
  saveItinerary();
  renderItinerary();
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
      renderItinerary();
      showToast('已依您目前位置由近到遠排序收容所');
    },
    () => showToast('無法取得地理定位權限', 'error')
  );
});

document.getElementById('shelters-grid')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-itin-toggle]');
  if (btn) toggleItineraryStop(btn.getAttribute('data-itin-toggle'));
});
document.getElementById('itinerary-list')?.addEventListener('click', (e) => {
  const move = e.target.closest('[data-itin-move]');
  if (move) {
    moveItineraryStop(move.getAttribute('data-itin-move'), Number(move.getAttribute('data-delta')));
    return;
  }
  const remove = e.target.closest('[data-itin-remove]');
  if (remove) toggleItineraryStop(remove.getAttribute('data-itin-remove'));
});
document.getElementById('itinerary-optimize-btn')?.addEventListener('click', optimizeItinerary);
document.getElementById('itinerary-clear-btn')?.addEventListener('click', () => {
  state.itinerary = [];
  saveItinerary();
  renderItinerary();
  renderShelters();
});

populateCityFilter();
renderItinerary();
loadData();
