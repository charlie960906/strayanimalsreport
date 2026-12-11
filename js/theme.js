// Lucide 圖示由 HTML 以 CDN <script> 載入
const { createIcons, icons } = window.lucide;
import { SITE_CONFIG } from './config.js';
import { isEnglish, toggleLang, t } from './i18n.js';
import { getFavorites, isFavorite, toggleFavorite, favoriteKey } from './favorites.js';
import { buildAddressQuery } from './geocode.js';
import { initAiChat } from './ai-chat.js';
import { renderGolden72Badge } from './golden72.js';

const THEME_STORAGE_KEY = 'strayhome-theme';

export function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'strayhomedark' || saved === 'strayhome') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'strayhome';
}

export function isDarkTheme() {
  return document.documentElement.getAttribute('data-theme') === 'strayhomedark';
}

export function applyTheme(theme) {
  const target = theme === 'strayhomedark' ? 'strayhomedark' : 'strayhome';
  document.documentElement.setAttribute('data-theme', target);
  if (target === 'strayhomedark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, target);
  } catch {
    // Ignore storage errors
  }
  updateThemeButtonVisuals();
  window.dispatchEvent(new CustomEvent('strayhome:themechange', { detail: { theme: target, dark: target === 'strayhomedark' } }));
}

export function toggleTheme() {
  applyTheme(isDarkTheme() ? 'strayhome' : 'strayhomedark');
}

function updateThemeButtonVisuals() {
  const dark = isDarkTheme();
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(dark));
    btn.setAttribute('title', dark ? '切換為日間模式' : '切換為黑夜模式');
    const iconName = dark ? 'sun' : 'moon';
    btn.innerHTML = `<i data-lucide="${iconName}" class="w-4 h-4"></i>`;
  });
  initIcons();
}

// Apply saved theme immediately on module evaluation
applyTheme(getSavedTheme());

export function initIcons() {
  try {
    createIcons({ icons });
  } catch {
    // Safe fallback if no icons present
  }
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDateTime(isoOrStr) {
  if (!isoOrStr) return '未提供日期';
  const d = new Date(isoOrStr);
  if (Number.isNaN(d.getTime())) return String(isoOrStr);
  return d.toLocaleDateString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export function getGoogleMapsNavUrl(lon, lat, queryFallback = '') {
  if (lon !== null && lon !== undefined && lat !== null && lat !== undefined && Number.isFinite(Number(lon)) && Number.isFinite(Number(lat))) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lon}`)}`;
  }
  if (queryFallback) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryFallback)}`;
  }
  return 'https://www.google.com/maps';
}

// 把地址文字交給 Google Maps 規劃路線
export function getAddressNavUrl(address) {
  if (!address) return 'https://www.google.com/maps';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}

// 民眾通報導航：通報有經緯度就用經緯度，沒有就用「縣市＋地點」
export function getReportNavUrl(item) {
  if (item.coordsSource === 'gps') return getGoogleMapsNavUrl(item.lon, item.lat);
  return getAddressNavUrl(buildAddressQuery(item.city, item.location));
}

function renderAnimalSvgFallback(animalType, extraClasses) {
  const isCat = animalType === '貓';
  const iconName = isCat ? 'cat' : 'dog';
  const label = isCat ? '貓咪暫無實拍照片' : animalType === '犬' ? '犬隻暫無實拍照片' : '動物暫無實拍照片';
  return `
    <div class="${escapeHtml(extraClasses)} bg-base-200 flex flex-col items-center justify-center gap-2 text-base-content/50 px-4 text-center">
      <i data-lucide="${iconName}" class="w-10 h-10 text-primary/70"></i>
      <span class="text-xs font-medium">${escapeHtml(label)}</span>
    </div>
  `;
}

export function renderAnimalPhoto(photoUrl, animalType, altText, extraClasses = 'w-full h-52 object-cover') {
  if (!photoUrl) {
    return renderAnimalSvgFallback(animalType, extraClasses);
  }
  return `
    <div class="relative ${escapeHtml(extraClasses)} bg-base-200 overflow-hidden">
      <img
        src="${escapeHtml(photoUrl)}"
        alt="${escapeHtml(altText || '流浪動物照片')}"
        referrerpolicy="no-referrer"
        loading="lazy"
        class="w-full h-full object-cover"
        onerror="this.style.display='none';if(this.nextElementSibling){this.nextElementSibling.classList.remove('hidden');this.nextElementSibling.classList.add('flex');}"
      />
      <div class="hidden w-full h-full flex-col items-center justify-center gap-2 text-base-content/50 px-4 text-center">
        <i data-lucide="${animalType === '貓' ? 'cat' : 'dog'}" class="w-10 h-10 text-primary/70"></i>
        <span class="text-xs font-medium">照片暫時無法顯示</span>
      </div>
    </div>
  `;
}

export function renderErrorAlert(message, retryId = '') {
  const retryBtn = retryId
    ? `<button id="${escapeHtml(retryId)}" type="button" class="btn btn-sm btn-outline whitespace-nowrap shrink-0">重新載入</button>`
    : '';
  return `
    <div role="alert" class="alert alert-error rounded-xl shadow-sm my-4">
      <i data-lucide="alert-circle" class="w-5 h-5 shrink-0"></i>
      <div class="flex-1 text-sm">
        <p class="font-semibold">資料連線失敗</p>
        <p class="opacity-90">${escapeHtml(message)}</p>
      </div>
      ${retryBtn}
    </div>
  `;
}

export function renderEmptyState(title, description, ctaHref = '', ctaLabel = '') {
  const cta =
    ctaHref && ctaLabel
      ? `<a href="${escapeHtml(ctaHref)}" class="btn btn-primary btn-sm mt-4 whitespace-nowrap">${escapeHtml(ctaLabel)}</a>`
      : '';
  return `
    <div class="surface-card p-10 text-center max-w-xl mx-auto my-6">
      <div class="w-12 h-12 rounded-full bg-base-200 flex items-center justify-center mx-auto mb-3 text-primary">
        <i data-lucide="paw-print" class="w-6 h-6"></i>
      </div>
      <h3 class="text-lg font-semibold mb-2">${escapeHtml(title)}</h3>
      <p class="text-sm text-base-content/70 leading-relaxed">${escapeHtml(description)}</p>
      ${cta}
    </div>
  `;
}

export function showToast(message, type = 'success') {
  let container = document.getElementById('strayhome-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'strayhome-toast-container';
    container.className = 'toast toast-end toast-bottom z-50';
    document.body.appendChild(container);
  }
  const toastEl = document.createElement('div');
  const alertClass = type === 'error' ? 'alert-error' : type === 'info' ? 'alert-info' : 'alert-success';
  toastEl.className = `alert ${alertClass} shadow-lg text-sm`;
  toastEl.textContent = message;
  container.appendChild(toastEl);
  setTimeout(() => {
    toastEl.remove();
  }, 3600);
}

const NAV_SUBMENU = [
  { href: 'stats.html', label: '政府收容統計', desc: '全台入所統計與分布圖表' },
  { href: 'stats-reports.html', label: '本站通報統計', desc: '發現通報與走失協尋趨勢' },
  { href: 'news.html', label: '最新消息', desc: '新文易數動保新聞聚合' },
  { href: 'timeline.html', label: '零撲殺時間軸', desc: '救援流程與政策發展脈絡' },
  { href: 'adopt-guide.html', label: '領養小幫手', desc: '毛孩配對測驗與花費試算' },
];

export function initPageShell({ activePage = '' } = {}) {
  const headerMount = document.getElementById('site-header');
  const footerMount = document.getElementById('site-footer');

  const isSubActive = NAV_SUBMENU.some((item) => item.href === activePage);
  const isReportsActive = ['reports.html', 'pet.html', 'poster.html'].includes(activePage);

  if (headerMount) {
    headerMount.innerHTML = `
      <header class="sticky top-0 z-40 border-b border-base-content/10 bg-base-100/95 backdrop-blur-md">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a href="index.html" class="font-display text-xl font-bold tracking-tight text-base-content whitespace-nowrap shrink-0 hover:text-primary transition-colors">
            ${escapeHtml(SITE_CONFIG.brandName)}
          </a>

          <nav aria-label="主導覽列" class="hidden lg:flex items-center gap-6 text-sm font-medium text-base-content/80">
            <a href="index.html" class="whitespace-nowrap shrink-0 py-1 hover:text-primary transition-colors ${activePage === 'index.html' ? 'text-primary font-semibold underline underline-offset-8 decoration-2' : ''}">首頁</a>
            <a href="map.html" class="whitespace-nowrap shrink-0 py-1 hover:text-primary transition-colors ${activePage === 'map.html' ? 'text-primary font-semibold underline underline-offset-8 decoration-2' : ''}">探索地圖</a>
            <a href="adopt.html" class="whitespace-nowrap shrink-0 py-1 hover:text-primary transition-colors ${activePage === 'adopt.html' ? 'text-primary font-semibold underline underline-offset-8 decoration-2' : ''}">待領養</a>
            <a href="shelters.html" class="whitespace-nowrap shrink-0 py-1 hover:text-primary transition-colors ${activePage === 'shelters.html' || activePage === 'shelter.html' ? 'text-primary font-semibold underline underline-offset-8 decoration-2' : ''}">收容所</a>
            <a href="reports.html" class="whitespace-nowrap shrink-0 py-1 hover:text-primary transition-colors ${isReportsActive ? 'text-primary font-semibold underline underline-offset-8 decoration-2' : ''}">通報與協尋</a>
            <div class="relative" id="nav-more-wrapper">
              <button type="button" id="nav-more-btn" aria-expanded="false" class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1 hover:text-primary transition-colors cursor-pointer ${isSubActive ? 'text-primary font-semibold underline underline-offset-8 decoration-2' : ''}">
                <span>統計與資訊</span>
                <i data-lucide="chevron-down" class="w-4 h-4"></i>
              </button>
              <div id="nav-more-menu" class="hidden absolute left-0 top-full mt-2 w-64 rounded-xl border border-base-content/10 bg-base-100 shadow-xl p-2 z-50">
                ${NAV_SUBMENU.map(
                  (item) => `
                  <a href="${item.href}" class="block rounded-lg px-3 py-2.5 hover:bg-base-200 transition-colors ${activePage === item.href ? 'bg-base-200 text-primary font-semibold' : ''}">
                    <div class="text-sm font-medium text-base-content">${escapeHtml(item.label)}</div>
                    <div class="text-xs text-base-content/60 mt-0.5">${escapeHtml(item.desc)}</div>
                  </a>
                `
                ).join('')}
              </div>
            </div>
          </nav>

          <div class="flex items-center gap-2.5 shrink-0">
            <a href="favorites.html" aria-label="我的收藏" title="我的收藏" class="btn btn-ghost btn-sm btn-square shrink-0 relative ${activePage === 'favorites.html' ? 'text-primary' : ''}">
              <i data-lucide="heart" class="w-4 h-4"></i>
              <span data-fav-count class="hidden absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-content text-[10px] leading-4 font-bold tabular-nums"></span>
            </a>
            <button type="button" data-lang-toggle lang="${isEnglish ? 'zh-Hant' : 'en'}" aria-label="${isEnglish ? '切換為中文' : 'Switch to English'}" title="${isEnglish ? '切換為中文' : 'Switch to English'}" class="btn btn-ghost btn-sm shrink-0 px-2 font-semibold">
              <i data-lucide="languages" class="w-4 h-4"></i>
              <span>${isEnglish ? '中文' : 'EN'}</span>
            </button>
            <button type="button" data-theme-toggle aria-label="切換深淺色模式" class="btn btn-ghost btn-sm btn-square shrink-0"></button>
            <a href="report-found.html" class="btn btn-primary btn-sm whitespace-nowrap shrink-0 hidden sm:inline-flex">通報與刊登</a>
            <button type="button" id="mobile-menu-toggle" aria-label="開啟選單" aria-expanded="false" class="btn btn-ghost btn-sm btn-square lg:hidden shrink-0">
              <i data-lucide="menu" class="w-5 h-5"></i>
            </button>
          </div>
        </div>

        <div id="mobile-nav-drawer" class="hidden lg:hidden absolute left-0 right-0 top-full z-50 max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-b border-base-content/10 bg-base-100 shadow-xl px-4 py-4 space-y-1">
          <a href="index.html" class="block px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-base-200 ${activePage === 'index.html' ? 'bg-base-200 text-primary font-semibold' : ''}">首頁</a>
          <a href="map.html" class="block px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-base-200 ${activePage === 'map.html' ? 'bg-base-200 text-primary font-semibold' : ''}">探索地圖</a>
          <a href="adopt.html" class="block px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-base-200 ${activePage === 'adopt.html' ? 'bg-base-200 text-primary font-semibold' : ''}">政府待領養動物</a>
          <a href="shelters.html" class="block px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-base-200 ${activePage === 'shelters.html' ? 'bg-base-200 text-primary font-semibold' : ''}">全台公立收容所</a>
          <a href="reports.html" class="block px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-base-200 ${isReportsActive ? 'bg-base-200 text-primary font-semibold' : ''}">通報與協尋</a>
          <a href="report-found.html" class="block px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-base-200 ${activePage === 'report-found.html' ? 'bg-base-200 text-primary font-semibold' : ''}">通報路上發現</a>
          <a href="report-lost.html" class="block px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-base-200 ${activePage === 'report-lost.html' ? 'bg-base-200 text-primary font-semibold' : ''}">刊登走失寵物</a>
          <a href="favorites.html" class="block px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-base-200 ${activePage === 'favorites.html' ? 'bg-base-200 text-primary font-semibold' : ''}">我的收藏</a>
          <div class="pt-2 mt-2 border-t border-base-content/10">
            ${NAV_SUBMENU.map(
              (item) => `<a href="${item.href}" class="block px-3 py-2 rounded-lg text-sm hover:bg-base-200 ${activePage === item.href ? 'bg-base-200 text-primary font-semibold' : ''}">${escapeHtml(item.label)}</a>`
            ).join('')}
          </div>
        </div>
      </header>
    `;

    // Wire dropdown & mobile drawer
    const moreBtn = document.getElementById('nav-more-btn');
    const moreMenu = document.getElementById('nav-more-menu');
    const moreWrapper = document.getElementById('nav-more-wrapper');
    if (moreBtn && moreMenu && moreWrapper) {
      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = !moreMenu.classList.contains('hidden');
        moreMenu.classList.toggle('hidden', open);
        moreBtn.setAttribute('aria-expanded', String(!open));
      });
      document.addEventListener('click', (e) => {
        if (!moreWrapper.contains(e.target)) {
          moreMenu.classList.add('hidden');
          moreBtn.setAttribute('aria-expanded', 'false');
        }
      });
    }

    const mobileToggle = document.getElementById('mobile-menu-toggle');
    const mobileDrawer = document.getElementById('mobile-nav-drawer');
    if (mobileToggle && mobileDrawer) {
      mobileToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const isHidden = mobileDrawer.classList.contains('hidden');
        mobileDrawer.classList.toggle('hidden', !isHidden);
        mobileToggle.setAttribute('aria-expanded', String(isHidden));
      });
      // 點選單外的地方就收起（選單浮在內容上方，不會把頁面往下推）
      document.addEventListener('click', (e) => {
        if (!mobileDrawer.classList.contains('hidden') && !mobileDrawer.contains(e.target)) {
          mobileDrawer.classList.add('hidden');
          mobileToggle.setAttribute('aria-expanded', 'false');
        }
      });
    }
  }

  if (footerMount) {
    footerMount.innerHTML = `
      <footer class="border-t border-base-content/10 bg-base-200/70 mt-16">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-6">
          <div class="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div class="md:col-span-1">
              <a href="index.html" class="font-display text-xl font-bold text-base-content">${escapeHtml(SITE_CONFIG.brandName)}</a>
              <p class="text-sm text-base-content/70 mt-3 leading-relaxed">
                串聯民眾發現通報、走失協尋、全台公立動物收容所與動保數據，讓每一隻等待的毛孩都有回家的可能。
              </p>
            </div>

            <div>
              <h3 class="text-sm font-semibold text-base-content mb-3">通報與協尋</h3>
              <ul class="space-y-2 text-sm text-base-content/75">
                <li><a href="report-found.html" class="hover:text-primary transition-colors">通報路上發現</a></li>
                <li><a href="report-lost.html" class="hover:text-primary transition-colors">刊登走失寵物</a></li>
                <li><a href="map.html" class="hover:text-primary transition-colors">互動救援地圖</a></li>
                <li><a href="stats-reports.html" class="hover:text-primary transition-colors">本站通報統計</a></li>
              </ul>
            </div>

            <div>
              <h3 class="text-sm font-semibold text-base-content mb-3">認養與收容所</h3>
              <ul class="space-y-2 text-sm text-base-content/75">
                <li><a href="adopt.html" class="hover:text-primary transition-colors">政府開放認養動物</a></li>
                <li><a href="shelters.html" class="hover:text-primary transition-colors">全台公立收容所</a></li>
                <li><a href="adopt-guide.html" class="hover:text-primary transition-colors">領養小幫手與花費試算</a></li>
                <li><a href="stats.html" class="hover:text-primary transition-colors">政府收容統計</a></li>
              </ul>
            </div>

            <div>
              <h3 class="text-sm font-semibold text-base-content mb-3">生命教育與訊息</h3>
              <ul class="space-y-2 text-sm text-base-content/75">
                <li><a href="timeline.html" class="hover:text-primary transition-colors">救援流程與零撲殺時間軸</a></li>
                <li><a href="news.html" class="hover:text-primary transition-colors">動保最新消息</a></li>
              </ul>
            </div>
          </div>

          <div class="site-footer-bottom border-t border-base-content/10 mt-10 pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-base-content/60">
            <p>© ${new Date().getFullYear()} 浪浪回家 Stray Home · 台灣流浪動物資訊平台</p>
            <p>資料串接：Google Sheets 公開資料 · 新文易數 tag.observe.tw · Mapbox</p>
          </div>
        </div>
      </footer>
    `;
  }

  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', toggleTheme);
  });
  document.querySelectorAll('[data-lang-toggle]').forEach((btn) => {
    btn.addEventListener('click', toggleLang);
  });

  updateThemeButtonVisuals();
  updateFavoriteCount();
  installFavoriteHandler();
  installBackToTop();
  initAiChat();
  registerServiceWorker();
  initIcons();
}

// ── 我的收藏：愛心按鈕與導覽列數字 ──
function updateFavoriteCount() {
  const count = getFavorites().length;
  document.querySelectorAll('[data-fav-count]').forEach((el) => {
    el.textContent = count > 99 ? '99+' : String(count);
    el.classList.toggle('hidden', count === 0);
  });
}

function setFavoriteButtonState(btn, active) {
  btn.setAttribute('aria-pressed', String(active));
  const label = t(active ? '取消收藏' : '加入收藏');
  btn.setAttribute('aria-label', label);
  btn.setAttribute('title', label);
  const text = btn.querySelector('[data-fav-text]');
  if (text) text.textContent = t(active ? '已收藏' : '收藏');
}

let favoriteHandlerInstalled = false;
function installFavoriteHandler() {
  if (favoriteHandlerInstalled) return;
  favoriteHandlerInstalled = true;
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fav]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    let snapshot;
    try {
      snapshot = JSON.parse(btn.getAttribute('data-fav'));
    } catch {
      return;
    }
    const active = toggleFavorite(snapshot);
    const key = favoriteKey(snapshot.source, snapshot.id);
    document.querySelectorAll(`[data-fav-key="${CSS.escape(key)}"]`).forEach((b) => setFavoriteButtonState(b, active));
    showToast(t(active ? '已加入我的收藏' : '已從收藏移除'), active ? 'success' : 'info');
  });
  window.addEventListener('strayhome:favoriteschange', updateFavoriteCount);
  // 其他分頁改了收藏時同步數字
  window.addEventListener('storage', (e) => {
    if (e.key === 'strayhome-favorites') updateFavoriteCount();
  });
}

// variant: 'overlay'（卡片右上角圓形按鈕）或 'button'（詳細頁一般按鈕）
export function renderFavoriteButton(snapshot, variant = 'overlay') {
  const active = isFavorite(snapshot.source, snapshot.id);
  const key = favoriteKey(snapshot.source, snapshot.id);
  const label = active ? '取消收藏' : '加入收藏';
  const attrs = `type="button" data-fav="${escapeHtml(JSON.stringify(snapshot))}" data-fav-key="${escapeHtml(key)}" aria-pressed="${active}" aria-label="${label}" title="${label}"`;
  if (variant === 'button') {
    return `<button ${attrs} class="fav-btn btn btn-outline whitespace-nowrap">
      <i data-lucide="heart" class="w-4 h-4"></i>
      <span data-fav-text>${active ? '已收藏' : '收藏'}</span>
    </button>`;
  }
  return `<button ${attrs} class="fav-btn fav-btn-overlay">
    <i data-lucide="heart" class="w-4 h-4"></i>
  </button>`;
}

// ── 分享：手機用系統分享選單（可分享到 LINE 等），桌機改為複製連結 ──
export async function shareLink({ title = document.title, text = '', url = window.location.href } = {}) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast(t('已複製連結，可以貼給朋友'));
  } catch {
    showToast(t('請從瀏覽器網址列複製連結'), 'info');
  }
}

// ── 回到頂部 ──
function installBackToTop() {
  if (document.getElementById('back-to-top')) return;
  const btn = document.createElement('button');
  btn.id = 'back-to-top';
  btn.type = 'button';
  btn.className = 'back-to-top btn btn-primary btn-circle shadow-lg';
  btn.setAttribute('aria-label', '回到頂部');
  btn.setAttribute('title', '回到頂部');
  btn.innerHTML = '<i data-lucide="arrow-up" class="w-5 h-5"></i>';
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  document.body.appendChild(btn);
  const update = () => btn.classList.toggle('is-visible', window.scrollY > 600);
  window.addEventListener('scroll', update, { passive: true });
  update();
}

// ── PWA：註冊 Service Worker（本機 file:// 開啟時瀏覽器不支援，直接略過） ──
function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

// ── 骨架畫面：資料載入前顯示的灰色占位卡片 ──
export function renderSkeletonCards(count = 6, { photo = true } = {}) {
  return Array.from({ length: count })
    .map(
      () => `
    <div class="surface-card overflow-hidden" aria-hidden="true">
      ${photo ? '<div class="skeleton-block w-full h-52 rounded-none"></div>' : ''}
      <div class="p-5 space-y-3">
        <div class="skeleton-block h-3 w-1/3"></div>
        <div class="skeleton-block h-5 w-2/3"></div>
        <div class="skeleton-block h-3 w-full"></div>
        <div class="skeleton-block h-3 w-4/5"></div>
      </div>
    </div>`
    )
    .join('');
}

// 本站通報 / 走失協尋卡片（首頁與全部通報頁共用）
export function renderReportCard(item) {
  const detailUrl = `pet.html?source=${encodeURIComponent(item.source)}&id=${encodeURIComponent(item.id)}`;
  const typeTone = item.source === 'lost' ? 'text-accent' : 'text-primary';
  return `
    <article class="surface-card surface-card-hover overflow-hidden flex flex-col relative">
      <a href="${detailUrl}" class="block relative bg-base-200 overflow-hidden">
        ${renderAnimalPhoto(item.photoUrl, item.animalType, item.name, 'w-full h-52 object-cover')}
        ${item.source === 'lost' ? `<div class="absolute left-3 bottom-3">${renderGolden72Badge(item)}</div>` : ''}
      </a>
      ${renderFavoriteButton({ source: item.source, id: item.id, name: item.name, animalType: item.animalType, photoUrl: item.photoUrl, subtitle: `${item.sourceLabel} · ${item.city || ''}`.trim() })}
      <div class="p-5 flex-1 flex flex-col">
        <div class="flex items-center gap-2 text-xs text-base-content/65 mb-2">
          <span class="font-semibold ${typeTone}">${escapeHtml(item.sourceLabel)}</span>
          <span aria-hidden="true">·</span>
          <span>${escapeHtml(item.animalType)}</span>
          <span aria-hidden="true">·</span>
          <span>${escapeHtml(item.city || '未填縣市')}</span>
          ${item.machineTranslated ? '<span class="ml-auto badge badge-ghost badge-sm whitespace-nowrap" title="由英文自動翻譯">自動翻譯</span>' : ''}
        </div>
        <h3 class="font-display text-lg font-bold text-base-content line-clamp-1">${escapeHtml(item.name)}</h3>
        <p class="text-sm text-base-content/75 mt-2 line-clamp-2 flex-1">
          ${escapeHtml(item.features || item.location || '尚未填寫詳細特徵')}
        </p>
        <div class="mt-4 pt-3 border-t border-base-content/10 flex items-center justify-between gap-3 text-xs text-base-content/65">
          <span class="truncate">${escapeHtml(item.location || '地點未詳')} · ${escapeHtml(item.date || '日期未詳')}</span>
          <a href="${detailUrl}" class="text-primary font-semibold whitespace-nowrap shrink-0 hover:underline">查看詳情 →</a>
        </div>
      </div>
    </article>
  `;
}
