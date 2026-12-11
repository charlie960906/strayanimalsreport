import { SITE_CONFIG } from './config.js';
import {
  fetchCommunityReports,
  fetchOpenAdoptAnimals,
  fetchShelters,
  fetchAnimalNews,
} from './data.js';
import {
  initPageShell,
  initIcons,
  renderSkeletonCards,
  escapeHtml,
  formatDateTime,
  renderAnimalPhoto,
  renderErrorAlert,
  renderEmptyState,
  renderReportCard,
} from './theme.js';

initPageShell({ activePage: 'index.html' });

const state = {
  reports: [],
  wheelCandidates: [],
  wheelRotation: 0,
  isSpinning: false,
  selectedPet: null,
};

const HOME_REPORT_LIMIT = 6;

function renderReports() {
  const container = document.getElementById('reports-list-container');
  if (!container) return;

  if (state.reports.length === 0) {
    container.className = 'block';
    container.innerHTML = renderEmptyState(
      '目前尚無民眾通報或走失協尋紀錄',
      '資料表目前為空白狀態（真實讀取自 Google Sheets）。若您在路上發現需要幫助的浪浪或遺失毛孩，歡迎立即填寫表單通報。',
      'report-found.html',
      '立即通報發現'
    );
    initIcons();
    return;
  }

  container.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6';
  container.innerHTML = state.reports.slice(0, HOME_REPORT_LIMIT).map(renderReportCard).join('');
  initIcons();
}

// 緣分推薦轉盤繪製
function drawRouletteWheel(candidates) {
  const canvas = document.getElementById('roulette-canvas');
  if (!canvas || candidates.length === 0) return;
  // 依顯示尺寸與螢幕像素密度建立高解析度畫布，避免在高 DPI 螢幕與旋轉時模糊
  const size = canvas.clientWidth || 320;
  const scale = Math.max(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(size * scale);
  canvas.height = Math.round(size * scale);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = true;

  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 2;
  const hubRadius = Math.round(size * 0.085);
  const slice = (2 * Math.PI) / candidates.length;
  const colors = ['#D96B27', '#1F5E3B', '#C87D28', '#3D7A5A', '#A8521E', '#2F6F4E'];
  const fontSize = Math.round(size * 0.047);

  ctx.clearRect(0, 0, size, size);

  candidates.forEach((pet, idx) => {
    const startAngle = idx * slice - Math.PI / 2;
    const endAngle = startAngle + slice;
    const midAngle = startAngle + slice / 2;

    // 扇形底色 + 由內而外的微光漸層
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = colors[idx % colors.length];
    ctx.fill();
    const glow = ctx.createRadialGradient(cx, cy, hubRadius, cx, cy, radius);
    glow.addColorStop(0, 'rgba(255,255,255,0.10)');
    glow.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = glow;
    ctx.fill();

    // 分隔線
    ctx.strokeStyle = 'rgba(251,249,245,0.9)';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 文字：左半邊翻轉 180°，讓初始畫面每一格都是正向可讀
    const city = pet.city ? pet.city.slice(0, 2) : '';
    const line1 = `${city}${pet.animalType || ''}`;
    const line2 = (pet.color || '').slice(0, 4);
    const flip = Math.cos(midAngle) < -0.01;
    const textX = radius * 0.6;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(flip ? midAngle + Math.PI : midAngle);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFDF9';
    ctx.shadowColor = 'rgba(0,0,0,0.25)';
    ctx.shadowBlur = 2;
    ctx.shadowOffsetY = 1;
    const x = flip ? -textX : textX;
    if (line2) {
      ctx.font = `700 ${fontSize}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
      ctx.fillText(line1, x, -fontSize * 0.62);
      ctx.font = `500 ${Math.round(fontSize * 0.85)}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
      ctx.globalAlpha = 0.9;
      ctx.fillText(line2, x, fontSize * 0.68);
    } else {
      ctx.font = `700 ${fontSize}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
      ctx.fillText(line1, x, 0);
    }
    ctx.restore();
  });

  // 外圈細框
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 1, 0, 2 * Math.PI);
  ctx.strokeStyle = 'rgba(251,249,245,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 中心軸
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, hubRadius, 0, 2 * Math.PI);
  ctx.fillStyle = '#FBF9F5';
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, hubRadius, 0, 2 * Math.PI);
  ctx.strokeStyle = '#D96B27';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, hubRadius * 0.32, 0, 2 * Math.PI);
  ctx.fillStyle = '#D96B27';
  ctx.fill();
}

// 視窗尺寸改變（例如手機 / 桌機斷點切換）時重繪，保持清晰
let wheelResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(wheelResizeTimer);
  wheelResizeTimer = setTimeout(() => {
    if (state.wheelCandidates.length > 0) drawRouletteWheel(state.wheelCandidates);
  }, 150);
});

function renderSelectedWheelPet(pet) {
  const card = document.getElementById('wheel-result-card');
  if (!card || !pet) return;
  const detailUrl = `pet.html?source=gov&id=${encodeURIComponent(pet.acceptNum)}`;
  const shelterUrl = `shelter.html?name=${encodeURIComponent(pet.shelterName)}`;

  card.innerHTML = `
    <div class="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center w-full">
      <div class="sm:col-span-5 rounded-xl overflow-hidden bg-base-200 h-52">
        ${renderAnimalPhoto(pet.photoUrl, pet.animalType, `${pet.breed} ${pet.color}`, 'w-full h-full object-cover')}
      </div>
      <div class="sm:col-span-7 space-y-3">
        <div class="text-xs text-base-content/65">
          <span class="font-semibold text-secondary">${escapeHtml(pet.adoptStatus)}</span>
          <span aria-hidden="true"> · </span>
          <span class="tabular-nums">${escapeHtml(pet.acceptNum)}</span>
        </div>
        <h3 class="font-display text-2xl font-bold">${escapeHtml(pet.breed)}（${escapeHtml(pet.animalType)}）</h3>
        <p class="text-sm text-base-content/75">
          性別：${escapeHtml(pet.sex)} · 毛色：${escapeHtml(pet.color)} · 絕育：${escapeHtml(pet.neutered)}
        </p>
        <p class="text-sm text-base-content/75">
          所在收容所：<a href="${shelterUrl}" class="underline hover:text-primary font-medium">${escapeHtml(pet.shelterName)}</a>
        </p>
        <p class="text-xs text-base-content/60">
          入所日期：${escapeHtml(pet.intakeDate || '未詳')} ${pet.daysInShelter !== null ? `（已入所 ${pet.daysInShelter} 天）` : ''}
        </p>
        <div class="flex flex-wrap gap-2 pt-2">
          <a href="${detailUrl}" class="btn btn-primary btn-sm whitespace-nowrap">查看動物檔案</a>
          <a href="${shelterUrl}" class="btn btn-outline btn-sm whitespace-nowrap">前往收容所資訊</a>
        </div>
      </div>
    </div>
  `;
  initIcons();
}

function clearWheelResultCard() {
  state.selectedPet = null;
  const card = document.getElementById('wheel-result-card');
  if (card) {
    card.innerHTML = `<p class="text-sm text-base-content/50">轉動轉盤後，這裡會顯示你的有緣毛孩</p>`;
  }
  const hint = document.getElementById('wheel-hint');
  if (hint) hint.textContent = '點擊「轉動緣分轉盤」隨機抽選一位待認養毛孩';
}

function pickWheelCandidates(allOpen) {
  if (!allOpen || allOpen.length === 0) return [];
  const shuffled = [...allOpen];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, 6);
}

function spinWheel() {
  if (state.isSpinning || state.wheelCandidates.length === 0) return;
  state.isSpinning = true;
  const canvas = document.getElementById('roulette-canvas');
  const spinBtn = document.getElementById('btn-spin-wheel');
  if (spinBtn) spinBtn.disabled = true;

  const targetIndex = Math.floor(Math.random() * state.wheelCandidates.length);
  const sliceDeg = 360 / state.wheelCandidates.length;
  // Pointer is at top (-90 deg); center of slice idx aligns to top when rotated by -(idx + 0.5) * sliceDeg
  const targetAngleInCycle = 360 - (targetIndex + 0.5) * sliceDeg;
  const currentMod = state.wheelRotation % 360;
  const extraSpins = 360 * 5;
  state.wheelRotation += extraSpins + ((targetAngleInCycle - currentMod + 360) % 360);

  if (canvas) {
    canvas.style.transform = `rotate(${state.wheelRotation}deg)`;
  }

  setTimeout(() => {
    state.isSpinning = false;
    if (spinBtn) spinBtn.disabled = false;
    state.selectedPet = state.wheelCandidates[targetIndex];
    renderSelectedWheelPet(state.selectedPet);
    const hint = document.getElementById('wheel-hint');
    if (hint && state.selectedPet) {
      hint.textContent = `推薦毛孩：${state.selectedPet.shelterName} · ${state.selectedPet.breed}`;
    }
  }, 3250);
}

async function loadReportsSection(forceRefresh = false) {
  const statusArea = document.getElementById('reports-status-area');
  const listContainer = document.getElementById('reports-list-container');
  if (listContainer) {
    listContainer.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6';
    listContainer.innerHTML = renderSkeletonCards(6);
  }
  try {
    const res = await fetchCommunityReports({ forceRefresh });
    state.reports = res.items;
    document.getElementById('kpi-found').textContent = res.found.length.toLocaleString('zh-TW');
    document.getElementById('kpi-lost').textContent = res.lost.length.toLocaleString('zh-TW');
    if (statusArea) {
      statusArea.innerHTML = res.partialErrors.length
        ? renderErrorAlert(`部分通報資料讀取失敗：${res.partialErrors.join('；')}`)
        : '';
    }
    renderReports();
  } catch (err) {
    if (statusArea) {
      statusArea.innerHTML = renderErrorAlert(err.message || '無法讀取民眾通報資料', 'retry-reports-btn');
      document.getElementById('retry-reports-btn')?.addEventListener('click', () => loadReportsSection(true));
    }
    if (listContainer) listContainer.innerHTML = '';
    initIcons();
  }
}

async function loadAdoptAndWheel() {
  const errEl = document.getElementById('wheel-error-area');
  const hint = document.getElementById('wheel-hint');
  try {
    const openPets = await fetchOpenAdoptAnimals();
    document.getElementById('kpi-adopt').textContent = openPets.length.toLocaleString('zh-TW');

    state.wheelCandidates = pickWheelCandidates(openPets);
    if (state.wheelCandidates.length > 0) {
      drawRouletteWheel(state.wheelCandidates);
      clearWheelResultCard();
    } else {
      if (hint) hint.textContent = '目前無開放認養資料';
    }

    document.getElementById('btn-reload-wheel')?.addEventListener('click', () => {
      if (state.isSpinning) return;
      state.wheelCandidates = pickWheelCandidates(openPets);
      drawRouletteWheel(state.wheelCandidates);
      clearWheelResultCard();
    });
  } catch (err) {
    if (errEl) errEl.innerHTML = renderErrorAlert(err.message || '無法載入政府開放認養資料');
    if (hint) hint.textContent = '無法載入轉盤資料';
    const card = document.getElementById('wheel-result-card');
    if (card) card.innerHTML = `<p class="text-sm text-error">政府收容資料讀取失敗，請稍後重試。</p>`;
    initIcons();
  }
}

async function loadSheltersCount() {
  try {
    const shelters = await fetchShelters();
    document.getElementById('kpi-shelters').textContent = shelters.length.toLocaleString('zh-TW');
  } catch {
    document.getElementById('kpi-shelters').textContent = '—';
  }
}

async function loadLatestNews() {
  const container = document.getElementById('home-news-container');
  if (!container) return;
  try {
    const articles = await fetchAnimalNews();
    const top5 = articles.slice(0, 5);
    if (top5.length === 0) {
      container.innerHTML = `<div class="py-8 text-sm text-base-content/60">目前新文易數 API 尚無符合動保關鍵字的近期新聞。</div>`;
      return;
    }
    container.innerHTML = top5
      .map(
        (article) => `
      <article class="py-4 flex flex-col gap-1.5">
        <div class="text-xs text-base-content/60 flex items-center gap-2">
          <span class="font-medium text-secondary">${escapeHtml(article.mediaTitle)}</span>
          <span aria-hidden="true">·</span>
          <span class="tabular-nums">${escapeHtml(formatDateTime(article.publishedAt))}</span>
        </div>
        <h3 class="font-semibold text-base text-base-content leading-snug">
          <a href="${escapeHtml(article.url)}" target="_blank" rel="noopener noreferrer" class="hover:text-primary transition-colors">
            ${escapeHtml(article.title)}
          </a>
        </h3>
        ${
          article.summary
            ? `<p class="text-sm text-base-content/70 line-clamp-2">${escapeHtml(article.summary)}</p>`
            : ''
        }
      </article>
    `
      )
      .join('');
  } catch (err) {
    container.innerHTML = renderErrorAlert(err.message || '無法連線至新文易數新聞 API', 'retry-news-btn');
    document.getElementById('retry-news-btn')?.addEventListener('click', () => loadLatestNews());
    initIcons();
  }
}

function setupVideoSwitcher() {
  const btns = document.querySelectorAll('.yt-switch-btn');
  const iframe = document.getElementById('twelve-nights-iframe');
  const desc = document.getElementById('twelve-nights-desc');
  const ext = document.getElementById('twelve-nights-ext');

  btns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-yt-index')) || 0;
      const vid = SITE_CONFIG.youtubeVideos[idx];
      if (!vid || !iframe) return;
      iframe.src = `https://www.youtube.com/embed/${vid.id}`;
      if (desc) desc.textContent = vid.description;
      if (ext) ext.href = vid.url;
      btns.forEach((b) => {
        b.classList.remove('btn-primary');
        b.classList.add('btn-ghost');
      });
      btn.classList.add('btn-primary');
      btn.classList.remove('btn-ghost');
    });
  });
}

// Event bindings
setupVideoSwitcher();
document.getElementById('btn-spin-wheel')?.addEventListener('click', spinWheel);

// Parallel data boot
loadReportsSection();
loadAdoptAndWheel();
loadSheltersCount();
loadLatestNews();
