// 走失協尋海報：帶入走失協尋資料，產生 A4 海報與 QR Code（qrcode-generator 由 HTML 以 CDN <script> 載入）
import { fetchLostReports } from './data.js';
import { initPageShell, initIcons, escapeHtml, renderErrorAlert, renderEmptyState } from './theme.js';

initPageShell({ activePage: 'poster.html' });

const qrcode = window.qrcode;

function getPetPageUrl(id) {
  // 以目前網站位置組出協尋檔案的完整網址，部署到任何網域都能正確指回
  const url = new URL('pet.html', window.location.href);
  url.search = new URLSearchParams({ source: 'lost', id }).toString();
  return url.toString();
}

function renderQrSvg(text) {
  if (typeof qrcode !== 'function') return '';
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

function getHeadline(animalType) {
  if (animalType === '犬') return '協尋走失狗狗';
  if (animalType === '貓') return '協尋走失貓咪';
  return '協尋走失毛孩';
}

function renderPhoto(item) {
  const fallbackIcon = item.animalType === '貓' ? 'cat' : 'dog';
  const fallback = `
    <div class="poster-photo-fallback ${item.photoUrl ? 'hidden' : 'flex'}">
      <i data-lucide="${fallbackIcon}" class="w-24 h-24"></i>
      <span>未提供照片</span>
    </div>`;
  if (!item.photoUrl) return fallback;
  return `
    <img src="${escapeHtml(item.photoUrl)}" alt="${escapeHtml(item.name)}" referrerpolicy="no-referrer"
      onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');this.nextElementSibling.classList.add('flex');" />
    ${fallback}`;
}

function renderPoster(item) {
  const sheet = document.getElementById('poster-sheet');
  if (!sheet) return;
  const petUrl = getPetPageUrl(item.id);
  const place = `${item.city || ''} ${item.location || ''}`.trim();

  sheet.innerHTML = `
    <header class="poster-banner">
      <p class="poster-banner-kicker">LOST PET · 請幫我回家</p>
      <h2 class="poster-banner-title">${getHeadline(item.animalType)}</h2>
    </header>

    <div class="poster-photo">${renderPhoto(item)}</div>

    <section class="poster-body">
      <h3 class="poster-name">${escapeHtml(item.name)}</h3>

      <p id="poster-reward-line" class="poster-reward hidden"></p>

      <dl class="poster-facts">
        <div><dt>走失日期</dt><dd>${escapeHtml(item.date || '未提供')}</dd></div>
        <div><dt>走失地點</dt><dd>${escapeHtml(place || '未提供')}</dd></div>
        <div><dt>外觀特徵</dt><dd>${escapeHtml(item.features || '未提供特徵描述')}</dd></div>
      </dl>
    </section>

    <footer class="poster-footer">
      <div class="poster-contact">
        <p class="poster-contact-label">看到牠請聯絡</p>
        <p id="poster-contact-value" class="poster-contact-value is-blank">&nbsp;</p>
        <p class="poster-contact-hint">請勿驚嚇追趕，記下時間地點並拍照即可</p>
      </div>
      <div class="poster-qr">
        <div class="poster-qr-code">${renderQrSvg(petUrl)}</div>
        <p>掃描查看最新協尋資訊</p>
      </div>
    </footer>

    <p class="poster-credit">浪浪回家 Stray Home · 台灣流浪動物公益通報平台</p>
  `;

  initIcons();
  syncOptionalFields();
  fitPosterPreview();
}

// 聯絡電話與酬謝說明只存在於這個頁面，不送出、不儲存
function syncOptionalFields() {
  const contact = document.getElementById('poster-contact')?.value.trim() || '';
  const reward = document.getElementById('poster-reward')?.value.trim() || '';
  const contactEl = document.getElementById('poster-contact-value');
  const rewardEl = document.getElementById('poster-reward-line');
  if (contactEl) {
    contactEl.textContent = contact || ' ';
    contactEl.classList.toggle('is-blank', !contact);
  }
  if (rewardEl) {
    rewardEl.textContent = reward;
    rewardEl.classList.toggle('hidden', !reward);
  }
}

// 預覽時把 A4 海報等比縮小塞進版面，列印時恢復原尺寸
function fitPosterPreview() {
  const scaler = document.querySelector('.poster-scaler');
  const sheet = document.getElementById('poster-sheet');
  if (!scaler || !sheet) return;
  const scale = Math.min(1, scaler.clientWidth / sheet.offsetWidth);
  sheet.style.transform = scale < 1 ? `scale(${scale})` : '';
  scaler.style.height = `${sheet.offsetHeight * scale}px`;
}

function showLocalNotice() {
  const host = window.location.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '' || host === '[::1]';
  const el = document.getElementById('poster-local-notice');
  if (!isLocal || !el) return;
  el.textContent = '目前在本機預覽，QR Code 指向本機網址，別人的手機掃了打不開。網站部署上線後再列印，QR Code 就會指向正式網址。';
  el.classList.remove('hidden');
}

function showEmpty(title, description) {
  const sheet = document.getElementById('poster-sheet');
  const scaler = document.querySelector('.poster-scaler');
  if (scaler) scaler.outerHTML = renderEmptyState(title, description, 'reports.html?source=lost', '瀏覽走失協尋');
  else if (sheet) sheet.innerHTML = '';
  initIcons();
}

async function init() {
  const id = new URLSearchParams(window.location.search).get('id') || '';
  const backLink = document.getElementById('poster-back-link');
  if (!id) {
    showEmpty('缺少協尋編號', '請從走失協尋的詳細頁面點選「製作協尋海報」進入。');
    return;
  }
  if (backLink) backLink.href = `pet.html?source=lost&id=${encodeURIComponent(id)}`;

  try {
    const list = await fetchLostReports();
    const item = list.find((p) => p.id === id);
    if (!item) {
      showEmpty('找不到此筆走失協尋', '可能尚未同步或已移除。');
      return;
    }
    document.title = `${item.name} 協尋海報 — 浪浪回家 Stray Home`;
    renderPoster(item);
    document.getElementById('poster-print-btn')?.removeAttribute('disabled');
  } catch (err) {
    const errArea = document.getElementById('poster-error-area');
    if (errArea) {
      errArea.innerHTML = renderErrorAlert(err.message || '無法載入走失協尋資料', 'retry-poster-btn');
      document.getElementById('retry-poster-btn')?.addEventListener('click', () => init());
    }
    initIcons();
  }
}

document.getElementById('poster-contact')?.addEventListener('input', syncOptionalFields);
document.getElementById('poster-reward')?.addEventListener('input', syncOptionalFields);
document.getElementById('poster-print-btn')?.addEventListener('click', () => window.print());
window.addEventListener('resize', fitPosterPreview);

showLocalNotice();
init();
