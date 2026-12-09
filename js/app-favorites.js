// 我的收藏頁：列出存在 localStorage 的收藏快照
import { getFavorites, getFavoriteHref, removeFavorite, clearFavorites } from './favorites.js';
import { initPageShell, initIcons, escapeHtml, renderAnimalPhoto, renderEmptyState, shareLink, showToast } from './theme.js';
import { t } from './i18n.js';

initPageShell({ activePage: 'favorites.html' });

const SOURCE_LABELS = { gov: '政府待領養', lost: '走失協尋', found: '民眾通報發現' };

function formatAddedDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}

function render() {
  const list = getFavorites();
  const grid = document.getElementById('favorites-grid');
  const countEl = document.getElementById('favorites-count');
  const clearBtn = document.getElementById('favorites-clear-btn');
  const shareBtn = document.getElementById('favorites-share-btn');
  if (countEl) countEl.textContent = `共收藏 ${list.length} 隻毛孩`;
  clearBtn?.classList.toggle('hidden', list.length === 0);
  shareBtn?.classList.toggle('hidden', list.length === 0);
  if (!grid) return;

  if (list.length === 0) {
    grid.className = 'block';
    grid.innerHTML = renderEmptyState(
      '還沒有收藏任何毛孩',
      '到待領養名單或通報列表，在喜歡的毛孩卡片右上角按愛心，就會出現在這裡。',
      'adopt.html',
      '瀏覽待領養動物'
    );
    initIcons();
    return;
  }

  grid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5';
  grid.innerHTML = list
    .map((fav) => {
      const href = getFavoriteHref(fav);
      return `
        <article class="surface-card surface-card-hover overflow-hidden flex flex-col relative">
          <a href="${href}" class="block bg-base-200 overflow-hidden">
            ${renderAnimalPhoto(fav.photoUrl, fav.animalType, fav.name, 'w-full h-52 object-cover')}
          </a>
          <button type="button" data-remove-fav="${escapeHtml(fav.key)}" class="fav-btn fav-btn-overlay" aria-pressed="true" aria-label="取消收藏" title="取消收藏">
            <i data-lucide="heart" class="w-4 h-4"></i>
          </button>
          <div class="p-4 flex-1 flex flex-col">
            <div class="text-xs text-base-content/65 flex items-center gap-1.5 mb-1.5">
              <span class="font-semibold text-secondary">${escapeHtml(SOURCE_LABELS[fav.source] || '')}</span>
              <span aria-hidden="true">·</span>
              <span>${escapeHtml(fav.animalType)}</span>
            </div>
            <h2 class="font-display text-base font-bold line-clamp-1">
              <a href="${href}" class="hover:text-primary transition-colors">${escapeHtml(fav.name)}</a>
            </h2>
            <p class="text-xs text-base-content/70 mt-1 line-clamp-1">${escapeHtml(fav.subtitle)}</p>
            <div class="mt-auto pt-3 border-t border-base-content/10 flex items-center justify-between gap-2 text-xs text-base-content/65">
              <span class="tabular-nums">收藏於 ${formatAddedDate(fav.addedAt)}</span>
              <a href="${href}" class="text-primary font-semibold whitespace-nowrap hover:underline">查看檔案 →</a>
            </div>
          </div>
        </article>`;
    })
    .join('');
  initIcons();
}

document.getElementById('favorites-grid')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove-fav]');
  if (!btn) return;
  removeFavorite(btn.getAttribute('data-remove-fav'));
  showToast(t('已從收藏移除'), 'info');
  render();
});

document.getElementById('favorites-clear-btn')?.addEventListener('click', () => {
  if (!window.confirm(t('確定要清空所有收藏嗎？'))) return;
  clearFavorites();
  render();
});

// 把收藏清單整理成文字＋連結分享給家人朋友討論
document.getElementById('favorites-share-btn')?.addEventListener('click', () => {
  const lines = getFavorites().map((fav) => `・${fav.name}（${fav.subtitle}）\n  ${new URL(getFavoriteHref(fav), window.location.href)}`);
  const text = `${t('我在浪浪回家收藏的毛孩：')}\n${lines.join('\n')}`;
  if (navigator.share) {
    navigator.share({ title: t('我的收藏'), text }).catch(() => {});
    return;
  }
  navigator.clipboard
    .writeText(text)
    .then(() => showToast(t('已複製收藏清單，可以貼給家人朋友')))
    .catch(() => showToast(t('複製失敗，請稍後再試'), 'error'));
});

window.addEventListener('storage', (e) => {
  if (e.key === 'strayhome-favorites') render();
});

render();
