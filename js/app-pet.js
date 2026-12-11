// Mapbox GL JS 由 HTML 以 CDN <script> 載入
const mapboxgl = window.mapboxgl;
import { MAPBOX_CONFIG } from './config.js';
import {
  fetchGovernmentAnimals,
  fetchFoundReports,
  fetchLostReports,
  fetchShelters,
} from './data.js';
import {
  initPageShell,
  initIcons,
  escapeHtml,
  renderAnimalPhoto,
  renderErrorAlert,
  renderEmptyState,
  getGoogleMapsNavUrl,
  getReportNavUrl,
  isDarkTheme,
  renderFavoriteButton,
  shareLink,
} from './theme.js';
import { govPetSnapshot, reportSnapshot } from './favorites.js';
import { renderGolden72Panel } from './golden72.js';

let currentShareText = '';

initPageShell({ activePage: 'pet.html' });

let mapInstance = null;

// 聯絡方式：Email 與電話做成可點的連結，其他（例如 LINE ID）顯示文字
function renderContact(contact) {
  const text = String(contact || '').trim();
  if (!text) return '<span class="text-base-content/60 font-normal">未提供聯絡方式</span>';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
    return `<a href="mailto:${escapeHtml(text)}" class="link link-primary">${escapeHtml(text)}</a>`;
  }
  const digits = text.replace(/[\s()-]/g, '');
  if (/^\+?\d{8,15}$/.test(digits)) {
    return `<a href="tel:${digits}" class="link link-primary tabular-nums">${escapeHtml(text)}</a>`;
  }
  return escapeHtml(text);
}

function renderMapBoxIfCoords(containerId, lon, lat, color, label) {
  if (lon === null || lat === null || !Number.isFinite(lon) || !Number.isFinite(lat)) {
    return;
  }
  const el = document.getElementById(containerId);
  if (!el) return;
  mapboxgl.accessToken = MAPBOX_CONFIG.accessToken;
  mapInstance = new mapboxgl.Map({
    container: el,
    style: isDarkTheme() ? MAPBOX_CONFIG.styles.dark : MAPBOX_CONFIG.styles.light,
    center: [lon, lat],
    zoom: 14,
  });
  mapInstance.addControl(new mapboxgl.NavigationControl(), 'top-right');
  // Tailwind CDN 的高度樣式可能比地圖晚生效，容器尺寸一變就重新調整地圖大小
  const map = mapInstance;
  new ResizeObserver(() => map.resize()).observe(el);
  new mapboxgl.Marker({ color })
    .setLngLat([lon, lat])
    .setPopup(new mapboxgl.Popup({ offset: 22 }).setText(label))
    .addTo(mapInstance);
}

function renderGovPet(pet, matchedShelter) {
  const container = document.getElementById('pet-detail-container');
  const backLink = document.getElementById('pet-back-link');
  if (backLink) backLink.href = 'adopt.html';
  if (!container) return;

  document.title = `${pet.breed} (${pet.acceptNum}) — 浪浪回家 Stray Home`;
  currentShareText = `${pet.breed}（${pet.animalType}）正在${pet.shelterName}等待一個家`;
  const shelterUrl = `shelter.html?name=${encodeURIComponent(pet.shelterName)}`;
  const lon = matchedShelter?.lon ?? null;
  const lat = matchedShelter?.lat ?? null;
  const navUrl = getGoogleMapsNavUrl(lon, lat, `${pet.shelterName} ${pet.shelterAddress}`);

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div class="lg:col-span-5 space-y-5">
        <div class="surface-card overflow-hidden bg-base-200">
          ${renderAnimalPhoto(pet.photoUrl, pet.animalType, `${pet.breed} ${pet.color}`, 'w-full h-80 sm:h-96 object-cover')}
        </div>

        ${
          lon && lat
            ? `<div class="surface-card p-4">
                 <h2 class="text-sm font-semibold mb-2">收容所位置地圖</h2>
                 <div id="pet-detail-map" class="w-full h-56 rounded-xl overflow-hidden border border-base-content/10"></div>
               </div>`
            : ''
        }
      </div>

      <div class="lg:col-span-7 surface-card p-6 sm:p-8 space-y-6">
        <div>
          <div class="text-xs text-base-content/65 flex flex-wrap items-center gap-2 mb-2">
            <span class="font-semibold text-secondary">${escapeHtml(pet.sourceLabel)}</span>
            <span aria-hidden="true">·</span>
            <span>${escapeHtml(pet.adoptStatus)}</span>
            <span aria-hidden="true">·</span>
            <span class="tabular-nums">${escapeHtml(pet.acceptNum)}</span>
          </div>
          <h1 class="font-display text-3xl font-bold">${escapeHtml(pet.breed)}（${escapeHtml(pet.animalType)}）</h1>
        </div>

        <dl class="divide-y divide-base-content/10 text-sm">
          <div class="py-3 grid grid-cols-3 gap-3">
            <dt class="text-base-content/65">性別 / 毛色</dt>
            <dd class="col-span-2 font-medium">${escapeHtml(pet.sex)} · ${escapeHtml(pet.color)}</dd>
          </div>
          <div class="py-3 grid grid-cols-3 gap-3">
            <dt class="text-base-content/65">是否絕育</dt>
            <dd class="col-span-2">${escapeHtml(pet.neutered)}</dd>
          </div>
          <div class="py-3 grid grid-cols-3 gap-3">
            <dt class="text-base-content/65">入所日期 / 天數</dt>
            <dd class="col-span-2 tabular-nums">
              ${escapeHtml(pet.intakeDate || '未詳')} ${pet.daysInShelter !== null ? `（已入所 ${pet.daysInShelter} 天）` : ''}
            </dd>
          </div>
          <div class="py-3 grid grid-cols-3 gap-3">
            <dt class="text-base-content/65">進所原因 / 來源地</dt>
            <dd class="col-span-2">${escapeHtml(pet.intakeReason)} ${pet.captureAddress ? `· ${escapeHtml(pet.captureAddress)}` : ''}</dd>
          </div>
          <div class="py-3 grid grid-cols-3 gap-3">
            <dt class="text-base-content/65">公告收容所</dt>
            <dd class="col-span-2">
              ${
                pet.hasOfficialShelterName
                  ? `<a href="${shelterUrl}" class="font-semibold text-primary hover:underline">${escapeHtml(pet.shelterName)}</a>`
                  : `<span class="font-semibold">${escapeHtml(pet.shelterName)}</span>`
              }
              <p class="text-xs text-base-content/70 mt-0.5">${escapeHtml(pet.shelterAddress || '未提供地址')}</p>
              <p class="text-xs text-base-content/70 tabular-nums mt-0.5">電話：${escapeHtml(pet.shelterPhone || '請見收容所資訊')}</p>
            </dd>
          </div>
          ${
            pet.description
              ? `<div class="py-3 grid grid-cols-3 gap-3">
                   <dt class="text-base-content/65">備註描述</dt>
                   <dd class="col-span-2 leading-relaxed">${escapeHtml(pet.description)}</dd>
                 </div>`
              : ''
          }
        </dl>

        <div class="p-4 rounded-xl bg-base-200 text-sm text-base-content/80 leading-relaxed">
          <p class="font-semibold text-base-content mb-1">認養須知</p>
          <p>本平台不提供線上認養申請表。若想認養這隻毛孩，請攜帶身分證件親臨「${escapeHtml(pet.shelterName)}」現場互動評估並辦理領養手續。</p>
        </div>

        <div class="flex flex-wrap gap-3 pt-2">
          <a href="${navUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary whitespace-nowrap">
            <i data-lucide="navigation" class="w-4 h-4"></i>
            <span>導航前往收容所</span>
          </a>
          ${renderFavoriteButton(govPetSnapshot(pet), 'button')}
          ${
            matchedShelter
              ? `<a href="shelter.html?id=${encodeURIComponent(matchedShelter.id)}" class="btn btn-outline whitespace-nowrap">查看該收容所詳情</a>`
              : pet.hasOfficialShelterName
                ? `<a href="${shelterUrl}" class="btn btn-outline whitespace-nowrap">查看該收容所詳情</a>`
                : ''
          }
          ${
            pet.detailUrl
              ? `<a href="${escapeHtml(pet.detailUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost whitespace-nowrap">農業部原始公告 ↗</a>`
              : ''
          }
        </div>
      </div>
    </div>
  `;

  initIcons();
  renderMapBoxIfCoords('pet-detail-map', lon, lat, '#1F5E3B', pet.shelterName);
}

function renderCommunityPet(item) {
  const container = document.getElementById('pet-detail-container');
  const backLink = document.getElementById('pet-back-link');
  if (backLink) backLink.href = 'index.html';
  if (!container) return;

  document.title = `${item.name} — 浪浪回家 Stray Home`;
  currentShareText =
    item.source === 'lost'
      ? `幫忙協尋！${item.name} 在 ${item.city} ${item.location} 走失`
      : `${item.city} ${item.location} 有一隻${item.animalType}需要幫忙`;
  const hasCoords = item.lon !== null && item.lat !== null;
  const navUrl = getReportNavUrl(item);
  const markerColor = item.source === 'lost' ? '#C87D28' : '#D96B27';

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div class="lg:col-span-5 space-y-5">
        <div class="surface-card overflow-hidden bg-base-200">
          ${renderAnimalPhoto(item.photoUrl, item.animalType, item.name, 'w-full h-80 sm:h-96 object-cover')}
        </div>
        ${
          hasCoords
            ? `<div class="surface-card p-4">
                 <h2 class="text-sm font-semibold mb-2">通報位置地圖</h2>
                 <div id="pet-detail-map" class="w-full h-56 rounded-xl overflow-hidden border border-base-content/10"></div>
                 <p class="text-xs text-base-content/60 mt-2">${
                   item.coordsSource === 'gps'
                     ? '地圖位置為通報附帶的經緯度座標。'
                     : item.coordsSource === 'city'
                       ? '通報沒有經緯度，也查不到確切地點，地圖標示為縣市的大概位置。'
                       : '通報沒有經緯度，地圖位置依「縣市＋地點」自動查詢，僅供參考。'
                 }</p>
               </div>`
            : `<div class="surface-card p-4 text-xs text-base-content/65">通報沒有經緯度，也無法依縣市與地點查到位置，因此不建立地圖標記。</div>`
        }
      </div>

      <div class="lg:col-span-7 surface-card p-6 sm:p-8 space-y-6">
        <div>
          <div class="text-xs text-base-content/65 flex items-center gap-2 mb-2">
            <span class="font-semibold text-primary">${escapeHtml(item.sourceLabel)}</span>
            <span aria-hidden="true">·</span>
            <span>${escapeHtml(item.animalType)}</span>
            <span aria-hidden="true">·</span>
            <span>${escapeHtml(item.city || '未填縣市')}</span>
          </div>
          <h1 class="font-display text-3xl font-bold">${escapeHtml(item.name)}</h1>
        </div>

        ${item.source === 'lost' ? renderGolden72Panel(item) : ''}

        <dl class="divide-y divide-base-content/10 text-sm">
          <div class="py-3 grid grid-cols-3 gap-3">
            <dt class="text-base-content/65">${item.source === 'lost' ? '走失日期' : '發現日期'}</dt>
            <dd class="col-span-2 tabular-nums">${escapeHtml(item.date || '未提供')}</dd>
          </div>
          <div class="py-3 grid grid-cols-3 gap-3">
            <dt class="text-base-content/65">縣市與地點</dt>
            <dd class="col-span-2 font-medium">${escapeHtml(item.city)} ${escapeHtml(item.location)}</dd>
          </div>
          <div class="py-3 grid grid-cols-3 gap-3">
            <dt class="text-base-content/65">外觀特徵</dt>
            <dd class="col-span-2 leading-relaxed">${escapeHtml(item.features || '未提供特徵描述')}</dd>
          </div>
          ${
            item.machineTranslated
              ? `<div class="py-3 grid grid-cols-3 gap-3">
            <dt class="text-base-content/65">英文原文</dt>
            <dd class="col-span-2 text-xs text-base-content/70 leading-relaxed space-y-1">
              <p class="font-medium">以上內容由英文自動翻譯，原文如下：</p>
              ${Object.values(item.original).map((v) => `<p lang="en">${escapeHtml(v)}</p>`).join('')}
            </dd>
          </div>`
              : ''
          }
          <div class="py-3 grid grid-cols-3 gap-3">
            <dt class="text-base-content/65">聯絡方式</dt>
            <dd class="col-span-2 font-medium break-all">${renderContact(item.contact)}</dd>
          </div>
        </dl>

        <div class="flex flex-wrap gap-3 pt-2">
          <a href="${navUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary whitespace-nowrap">
            <i data-lucide="navigation" class="w-4 h-4"></i>
            <span>Google Maps 檢視地點</span>
          </a>
          ${
            item.source === 'lost'
              ? `<a href="poster.html?id=${encodeURIComponent(item.id)}" class="btn btn-accent whitespace-nowrap">
                   <i data-lucide="qr-code" class="w-4 h-4"></i>
                   <span>製作協尋海報</span>
                 </a>`
              : ''
          }
          ${renderFavoriteButton(reportSnapshot(item), 'button')}
          <a href="${item.source === 'lost' ? 'report-found.html' : 'report-lost.html'}" class="btn btn-outline whitespace-nowrap">
            ${item.source === 'lost' ? '我看到了這隻毛孩（通報發現）' : '這是我走失的毛孩（刊登協尋）'}
          </a>
        </div>
      </div>
    </div>
  `;

  initIcons();
  renderMapBoxIfCoords('pet-detail-map', item.lon, item.lat, markerColor, item.name);
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  const source = params.get('source') || 'gov';
  const id = params.get('id') || '';
  const container = document.getElementById('pet-detail-container');
  const errArea = document.getElementById('pet-error-area');

  if (!id) {
    if (container) {
      container.innerHTML = renderEmptyState('缺少動物識別編號', '請從首頁或待領養頁面點選任一動物卡片進入查看詳細資料。', 'adopt.html', '前往待領養名單');
      initIcons();
    }
    return;
  }

  try {
    if (source === 'found') {
      const foundList = await fetchFoundReports();
      const pet = foundList.find((p) => p.id === id);
      if (!pet) {
        container.innerHTML = renderEmptyState('找不到此筆發現通報', '可能尚未同步或已移除。', 'index.html', '返回首頁');
        initIcons();
        return;
      }
      renderCommunityPet(pet);
    } else if (source === 'lost') {
      const lostList = await fetchLostReports();
      const pet = lostList.find((p) => p.id === id);
      if (!pet) {
        container.innerHTML = renderEmptyState('找不到此筆走失協尋', '可能尚未同步或已移除。', 'index.html', '返回首頁');
        initIcons();
        return;
      }
      renderCommunityPet(pet);
    } else {
      const [govList, shelters] = await Promise.all([fetchGovernmentAnimals(), fetchShelters()]);
      const pet = govList.find((p) => p.acceptNum === id || p.id === id);
      if (!pet) {
        container.innerHTML = renderEmptyState('找不到此收容動物檔案', '該編號可能已更新或結案。', 'adopt.html', '瀏覽目前開放認養');
        initIcons();
        return;
      }
      const matchedShelter =
        shelters.find((s) => s.shelterName === pet.shelterName) ||
        shelters.find(
          (s) =>
            pet.hasOfficialShelterName &&
            (pet.shelterName.includes(s.shelterName) || s.shelterName.includes(pet.shelterName))
        ) ||
        null;
      renderGovPet(pet, matchedShelter);
    }
  } catch (err) {
    if (container) container.innerHTML = '';
    if (errArea) {
      errArea.innerHTML = renderErrorAlert(err.message || '無法載入動物詳細資料', 'retry-pet-btn');
      document.getElementById('retry-pet-btn')?.addEventListener('click', () => init());
    }
    initIcons();
  }
}

document.getElementById('pet-share-btn')?.addEventListener('click', () => {
  shareLink({ title: document.title, text: currentShareText });
});

window.addEventListener('strayhome:themechange', (e) => {
  mapInstance?.setStyle(e.detail.dark ? MAPBOX_CONFIG.styles.dark : MAPBOX_CONFIG.styles.light);
});

init();
