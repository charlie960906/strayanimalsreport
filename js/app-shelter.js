// Mapbox GL JS 由 HTML 以 CDN <script> 載入
const mapboxgl = window.mapboxgl;
import { MAPBOX_CONFIG } from './config.js';
import { fetchShelters, fetchOpenAdoptAnimals } from './data.js';
import {
  initPageShell,
  initIcons,
  escapeHtml,
  getGoogleMapsNavUrl,
  renderAnimalPhoto,
  renderErrorAlert,
  renderEmptyState,
  isDarkTheme,
  renderFavoriteButton,
} from './theme.js';
import { govPetSnapshot } from './favorites.js';
import { mountWeather } from './weather.js';

initPageShell({ activePage: 'shelter.html' });

const state = {
  shelter: null,
  pets: [],
  typeFilter: 'all',
  map: null,
};

function renderShelterProfile(shelter) {
  const container = document.getElementById('shelter-profile');
  if (!container) return;

  const navUrl = getGoogleMapsNavUrl(shelter.lon, shelter.lat, `${shelter.shelterName} ${shelter.address}`);
  document.title = `${shelter.shelterName} — 浪浪回家 Stray Home`;

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
      <div class="lg:col-span-6 surface-card p-6 flex flex-col justify-between">
        <div>
          <p class="text-xs font-semibold text-secondary mb-2">${escapeHtml(shelter.city || '台灣公立收容所')}</p>
          <h1 class="font-display text-2xl sm:text-3xl font-bold">${escapeHtml(shelter.shelterName)}</h1>

          <dl class="mt-6 divide-y divide-base-content/10 text-sm">
            <div class="py-3 grid grid-cols-3 gap-3">
              <dt class="text-base-content/65">地址</dt>
              <dd class="col-span-2 font-medium">${escapeHtml(shelter.address || '未提供')}</dd>
            </div>
            <div class="py-3 grid grid-cols-3 gap-3">
              <dt class="text-base-content/65">聯絡電話</dt>
              <dd class="col-span-2 font-medium tabular-nums">${escapeHtml(shelter.phone || '未提供')}</dd>
            </div>
            <div class="py-3 grid grid-cols-3 gap-3">
              <dt class="text-base-content/65">開放時間</dt>
              <dd class="col-span-2 leading-relaxed">${escapeHtml(shelter.openTime || '請電話洽詢收容所')}</dd>
            </div>
            <div class="py-3 grid grid-cols-3 gap-3">
              <dt class="text-base-content/65">經緯度</dt>
              <dd class="col-span-2 tabular-nums text-xs text-base-content/70">
                ${shelter.lon && shelter.lat ? `${shelter.lat.toFixed(5)}, ${shelter.lon.toFixed(5)}` : '尚未提供座標'}
              </dd>
            </div>
          </dl>

          <div id="shelter-weather" class="mt-4 pt-4 border-t border-base-content/10"></div>
        </div>

        <div class="mt-6 pt-4 border-t border-base-content/10 flex flex-wrap gap-3">
          <a href="${navUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary whitespace-nowrap">
            <i data-lucide="navigation" class="w-4 h-4"></i>
            <span>開啟 Google Maps 導航</span>
          </a>
          ${
            shelter.url
              ? `<a href="${escapeHtml(shelter.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline whitespace-nowrap">官方網站</a>`
              : ''
          }
        </div>
      </div>

      <div class="lg:col-span-6">
        ${
          shelter.lon && shelter.lat
            ? `<div id="shelter-mapbox" class="w-full h-80 lg:h-full min-h-[320px] rounded-2xl overflow-hidden border border-base-content/15"></div>`
            : `<div class="surface-card h-80 flex items-center justify-center p-6 text-sm text-base-content/65">此收容所暫無有效座標，不建立地圖標記，請使用地址搜尋導航。</div>`
        }
      </div>
    </div>
  `;

  initIcons();
  // 天氣卡片載入後左欄變高，地圖要重新計算尺寸才會填滿
  mountWeather(document.getElementById('shelter-weather'), shelter.lat, shelter.lon, shelter.address).then(() => state.map?.resize());

  if (shelter.lon && shelter.lat) {
    mapboxgl.accessToken = MAPBOX_CONFIG.accessToken;
    state.map = new mapboxgl.Map({
      container: 'shelter-mapbox',
      style: isDarkTheme() ? MAPBOX_CONFIG.styles.dark : MAPBOX_CONFIG.styles.light,
      center: [shelter.lon, shelter.lat],
      zoom: 14,
    });
    state.map.addControl(new mapboxgl.NavigationControl(), 'top-right');
    new mapboxgl.Marker({ color: '#1F5E3B' })
      .setLngLat([shelter.lon, shelter.lat])
      .setPopup(new mapboxgl.Popup({ offset: 22 }).setText(shelter.shelterName))
      .addTo(state.map);
  }
}

function renderShelterPets() {
  const grid = document.getElementById('shelter-pets-grid');
  const countEl = document.getElementById('shelter-pets-count');
  if (!grid) return;

  const list = state.pets.filter((p) => state.typeFilter === 'all' || p.animalType === state.typeFilter);
  if (countEl) {
    countEl.textContent = `目前共 ${list.length.toLocaleString('zh-TW')} 隻符合條件之開放認養動物（認養須現場親洽收容所辦理）`;
  }

  if (list.length === 0) {
    grid.className = 'block';
    grid.innerHTML = renderEmptyState('此分類目前尚無開放認養動物', '您可以切換上方犬/貓分類，或瀏覽全台待領養動物總覽。', 'adopt.html', '瀏覽全台待領養');
    initIcons();
    return;
  }

  grid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5';
  grid.innerHTML = list
    .map((pet) => {
      const detailUrl = `pet.html?source=gov&id=${encodeURIComponent(pet.acceptNum)}`;
      return `
        <article class="surface-card surface-card-hover overflow-hidden flex flex-col relative">
          <a href="${detailUrl}" class="block bg-base-200 overflow-hidden">
            ${renderAnimalPhoto(pet.photoUrl, pet.animalType, pet.breed, 'w-full h-52 object-cover')}
          </a>
          ${renderFavoriteButton(govPetSnapshot(pet))}
          <div class="p-4 flex-1 flex flex-col">
            <div class="text-xs text-base-content/65 mb-1">
              <span class="font-semibold text-secondary">${escapeHtml(pet.animalType)}</span> · ${escapeHtml(pet.sex)} · ${escapeHtml(pet.color)}
            </div>
            <h3 class="font-display text-base font-bold line-clamp-1">${escapeHtml(pet.breed)}</h3>
            <p class="text-xs text-base-content/60 tabular-nums mt-1">${escapeHtml(pet.acceptNum)}</p>
            <div class="mt-auto pt-3 border-t border-base-content/10 flex items-center justify-between text-xs">
              <span class="tabular-nums text-base-content/65">${pet.daysInShelter !== null ? `已入所 ${pet.daysInShelter} 天` : ''}</span>
              <a href="${detailUrl}" class="text-primary font-semibold hover:underline">查看檔案 →</a>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  const idParam = params.get('id');
  const nameParam = params.get('name');
  const errArea = document.getElementById('shelter-error-area');

  try {
    const [shelters, openPets] = await Promise.all([fetchShelters(), fetchOpenAdoptAnimals()]);
    let shelter = null;
    if (idParam) {
      shelter = shelters.find((s) => s.id === idParam);
    }
    if (!shelter && nameParam) {
      shelter =
        shelters.find((s) => s.shelterName === nameParam) ||
        shelters.find((s) => nameParam.includes(s.shelterName) || s.shelterName.includes(nameParam));
    }
    if (!shelter) {
      if (errArea) {
        errArea.innerHTML = renderEmptyState('找不到指定的收容所資料', '請從全台公立收容所列表選擇欲查看的動物之家。', 'shelters.html', '返回收容所列表');
      }
      document.getElementById('shelter-pets-count').textContent = '';
      initIcons();
      return;
    }

    state.shelter = shelter;
    state.pets = openPets.filter(
      (p) => p.shelterName === shelter.shelterName || p.shelterName.includes(shelter.shelterName)
    );
    renderShelterProfile(shelter);
    renderShelterPets();
  } catch (err) {
    if (errArea) errArea.innerHTML = renderErrorAlert(err.message || '無法載入收容所資料');
    initIcons();
  }
}

document.querySelectorAll('.sp-type-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.typeFilter = btn.getAttribute('data-sp-type') || 'all';
    document.querySelectorAll('.sp-type-btn').forEach((b) => {
      b.classList.remove('btn-primary');
      b.classList.add('btn-ghost');
    });
    btn.classList.add('btn-primary');
    btn.classList.remove('btn-ghost');
    renderShelterPets();
  });
});

window.addEventListener('strayhome:themechange', (e) => {
  state.map?.setStyle(e.detail.dark ? MAPBOX_CONFIG.styles.dark : MAPBOX_CONFIG.styles.light);
});

init();
