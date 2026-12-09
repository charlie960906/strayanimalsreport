import { TAIWAN_CITIES } from './config.js';
import { fetchOpenAdoptAnimals } from './data.js';
import {
  initPageShell,
  initIcons,
  escapeHtml,
  renderAnimalPhoto,
  renderErrorAlert,
  renderEmptyState,
  renderFavoriteButton,
} from './theme.js';
import { govPetSnapshot } from './favorites.js';

initPageShell({ activePage: 'adopt.html' });

const PAGE_SIZE = 24;

const state = {
  all: [],
  filtered: [],
  page: 1,
};

function readInitialQueryParams() {
  const params = new URLSearchParams(window.location.search);
  const type = params.get('type');
  const city = params.get('city');
  const shelter = params.get('shelter');
  if (type) document.getElementById('adopt-type').value = type;
  if (city) document.getElementById('adopt-city').value = city;
  if (shelter) document.getElementById('adopt-shelter').value = shelter;
}

function populateOptions(animals) {
  const citySelect = document.getElementById('adopt-city');
  const shelterSelect = document.getElementById('adopt-shelter');
  if (citySelect && citySelect.options.length <= 1) {
    TAIWAN_CITIES.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      citySelect.appendChild(opt);
    });
  }
  if (shelterSelect) {
    const current = shelterSelect.value;
    const shelters = Array.from(new Set(animals.map((a) => a.shelterName).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'zh-Hant')
    );
    shelterSelect.innerHTML = '<option value="all">全部收容所</option>';
    shelters.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      shelterSelect.appendChild(opt);
    });
    if (current && shelters.includes(current)) {
      shelterSelect.value = current;
    }
  }
}

function applyFilters(resetPage = true) {
  const type = document.getElementById('adopt-type')?.value || 'all';
  const sex = document.getElementById('adopt-sex')?.value || 'all';
  const city = document.getElementById('adopt-city')?.value || 'all';
  const shelter = document.getElementById('adopt-shelter')?.value || 'all';
  const sort = document.getElementById('adopt-sort')?.value || 'newest';
  const keyword = (document.getElementById('adopt-keyword')?.value || '').trim().toLowerCase();

  const filtered = state.all.filter((a) => {
    if (type !== 'all') {
      if (type === '其他') {
        if (a.animalType === '犬' || a.animalType === '貓') return false;
      } else if (a.animalType !== type) {
        return false;
      }
    }
    if (sex !== 'all' && a.sex !== sex) return false;
    if (city !== 'all' && a.city !== city) return false;
    if (shelter !== 'all' && a.shelterName !== shelter) return false;
    if (keyword) {
      const hay = `${a.acceptNum} ${a.breed} ${a.color} ${a.shelterName} ${a.district} ${a.description}`.toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });

  if (sort === 'longest') {
    filtered.sort((a, b) => (b.daysInShelter ?? -1) - (a.daysInShelter ?? -1));
  } else {
    filtered.sort((a, b) => {
      const da = Date.parse((a.intakeDate || '').replace(/\//g, '-')) || 0;
      const db = Date.parse((b.intakeDate || '').replace(/\//g, '-')) || 0;
      return db - da;
    });
  }

  state.filtered = filtered;
  if (resetPage) state.page = 1;
  renderPage();
}

function renderPage() {
  const grid = document.getElementById('adopt-grid');
  const countText = document.getElementById('adopt-count-text');
  const pagEl = document.getElementById('adopt-pagination');
  if (!grid || !pagEl) return;

  const total = state.filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  state.page = Math.min(Math.max(1, state.page), totalPages);
  const start = (state.page - 1) * PAGE_SIZE;
  const slice = state.filtered.slice(start, start + PAGE_SIZE);

  if (countText) {
    countText.textContent = `符合條件共 ${total.toLocaleString('zh-TW')} 隻開放認養動物（第 ${state.page} / ${totalPages} 頁）`;
  }

  if (slice.length === 0) {
    grid.className = 'block';
    grid.innerHTML = renderEmptyState('查無符合條件的待領養動物', '請試著更換縣市、收容所或關鍵字搜尋條件。');
    pagEl.innerHTML = '';
    initIcons();
    return;
  }

  grid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5';
  grid.innerHTML = slice
    .map((pet) => {
      const detailUrl = `pet.html?source=gov&id=${encodeURIComponent(pet.acceptNum)}`;
      const shelterUrl = `shelter.html?name=${encodeURIComponent(pet.shelterName)}`;
      return `
        <article class="surface-card surface-card-hover overflow-hidden flex flex-col relative">
          <a href="${detailUrl}" class="block bg-base-200 overflow-hidden">
            ${renderAnimalPhoto(pet.photoUrl, pet.animalType, `${pet.breed} ${pet.color}`, 'w-full h-52 object-cover')}
          </a>
          ${renderFavoriteButton(govPetSnapshot(pet))}
          <div class="p-4 flex-1 flex flex-col">
            <div class="text-xs text-base-content/65 flex items-center gap-1.5 mb-1.5">
              <span class="font-semibold text-secondary">${escapeHtml(pet.animalType)}</span>
              <span aria-hidden="true">·</span>
              <span>${escapeHtml(pet.sex)}</span>
              <span aria-hidden="true">·</span>
              <span>${escapeHtml(pet.color)}</span>
            </div>
            <h2 class="font-display text-base font-bold text-base-content line-clamp-1">
              <a href="${detailUrl}" class="hover:text-primary transition-colors">${escapeHtml(pet.breed)}</a>
            </h2>
            <p class="text-xs text-base-content/70 mt-1 line-clamp-1">
              ${
                pet.hasOfficialShelterName
                  ? `<a href="${shelterUrl}" class="hover:underline">${escapeHtml(pet.shelterName)}</a>`
                  : `<span>${escapeHtml(pet.shelterName)}</span>`
              }
            </p>
            <div class="mt-auto pt-3 border-t border-base-content/10 flex items-center justify-between gap-2 text-xs text-base-content/65">
              <span class="tabular-nums">${pet.daysInShelter !== null ? `已入所 ${pet.daysInShelter} 天` : escapeHtml(pet.intakeDate || '')}</span>
              <a href="${detailUrl}" class="text-primary font-semibold whitespace-nowrap hover:underline">查看檔案 →</a>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  renderPagination(pagEl, totalPages);
  initIcons();
}

function renderPagination(container, totalPages) {
  if (totalPages <= 1) {
    container.innerHTML = '';
    return;
  }

  const buttons = [];
  buttons.push(`<button type="button" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''} class="btn btn-sm btn-outline">上一頁</button>`);

  const windowStart = Math.max(1, state.page - 2);
  const windowEnd = Math.min(totalPages, state.page + 2);
  if (windowStart > 1) {
    buttons.push(`<button type="button" data-page="1" class="btn btn-sm btn-ghost tabular-nums">1</button>`);
    if (windowStart > 2) buttons.push(`<span class="px-1 text-base-content/50">…</span>`);
  }
  for (let p = windowStart; p <= windowEnd; p++) {
    buttons.push(
      `<button type="button" data-page="${p}" class="btn btn-sm tabular-nums ${p === state.page ? 'btn-primary' : 'btn-ghost'}">${p}</button>`
    );
  }
  if (windowEnd < totalPages) {
    if (windowEnd < totalPages - 1) buttons.push(`<span class="px-1 text-base-content/50">…</span>`);
    buttons.push(`<button type="button" data-page="${totalPages}" class="btn btn-sm btn-ghost tabular-nums">${totalPages}</button>`);
  }

  buttons.push(`<button type="button" data-page="${state.page + 1}" ${state.page === totalPages ? 'disabled' : ''} class="btn btn-sm btn-outline">下一頁</button>`);
  container.innerHTML = buttons.join('');

  container.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.getAttribute('data-page'));
      if (target >= 1 && target <= totalPages) {
        state.page = target;
        renderPage();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });
}

async function loadAnimals(forceRefresh = false) {
  const grid = document.getElementById('adopt-grid');
  const errArea = document.getElementById('adopt-error-area');
  if (errArea) errArea.innerHTML = '';
  if (grid) {
    grid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5';
    grid.innerHTML = Array.from({ length: 8 })
      .map(() => `<div class="surface-card h-80 animate-pulse bg-base-200/70"></div>`)
      .join('');
  }

  try {
    state.all = await fetchOpenAdoptAnimals({ forceRefresh });
    populateOptions(state.all);
    readInitialQueryParams();
    applyFilters(true);
  } catch (err) {
    if (grid) grid.innerHTML = '';
    if (errArea) {
      errArea.innerHTML = renderErrorAlert(err.message || '無法讀取全國收容公告', 'retry-adopt-btn');
      document.getElementById('retry-adopt-btn')?.addEventListener('click', () => loadAnimals(true));
    }
    initIcons();
  }
}

['adopt-type', 'adopt-sex', 'adopt-city', 'adopt-shelter', 'adopt-sort'].forEach((id) => {
  document.getElementById(id)?.addEventListener('change', () => applyFilters(true));
});
document.getElementById('adopt-keyword')?.addEventListener('input', () => applyFilters(true));
document.getElementById('adopt-refresh-btn')?.addEventListener('click', () => loadAnimals(true));
document.getElementById('adopt-reset-btn')?.addEventListener('click', () => {
  document.getElementById('adopt-type').value = 'all';
  document.getElementById('adopt-sex').value = 'all';
  document.getElementById('adopt-city').value = 'all';
  document.getElementById('adopt-shelter').value = 'all';
  document.getElementById('adopt-sort').value = 'newest';
  document.getElementById('adopt-keyword').value = '';
  applyFilters(true);
});

loadAnimals();
