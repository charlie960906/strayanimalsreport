// 通報發現／刊登走失 共用入口
// 右上角切換鈕不整頁重新載入：第一次切換時抓取另一頁的表單區塊放進目前頁面，
// 之後只切換顯示哪一個表單，並更新網址（上一頁／下一頁也能正常運作）。
import { initPageShell, initIcons } from './theme.js';
import { t } from './i18n.js';
import { initFoundForm } from './app-report-found.js';
import { initLostForm } from './app-report-lost.js';

const PANELS = {
  found: { href: 'report-found.html', init: initFoundForm, title: '通報路上發現 — 浪浪回家 Stray Home' },
  lost: { href: 'report-lost.html', init: initLostForm, title: '刊登走失寵物 — 浪浪回家 Stray Home' },
};

const ACTIVE_CLASSES = ['btn-primary'];
const INACTIVE_CLASSES = ['btn-ghost', 'bg-base-200/60'];

const initialType = document.body.dataset.reportType === 'lost' ? 'lost' : 'found';
let activeType = initialType;

initPageShell({ activePage: PANELS[initialType].href });
PANELS[initialType].init();

const loaded = { [initialType]: true };
const pending = {};

function getPanelParts(type) {
  return {
    intro: document.querySelector(`[data-report-intro="${type}"]`),
    card: document.querySelector(`[data-report-card="${type}"]`),
  };
}

// 抓取另一頁，取出它的標題說明與表單卡片，隱藏後放進目前頁面
function loadPanel(type) {
  if (loaded[type]) return Promise.resolve();
  if (pending[type]) return pending[type];

  pending[type] = fetch(PANELS[type].href, { credentials: 'same-origin' })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.text();
    })
    .then((html) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const intro = doc.querySelector(`[data-report-intro="${type}"]`);
      const card = doc.querySelector(`[data-report-card="${type}"]`);
      if (!intro || !card) throw new Error('找不到表單區塊');

      const current = getPanelParts(activeType);
      intro.classList.add('hidden');
      card.classList.add('hidden');
      current.intro.after(document.importNode(intro, true));
      current.card.after(document.importNode(card, true));

      PANELS[type].init();
      initIcons();
      loaded[type] = true;
    })
    .finally(() => {
      delete pending[type];
    });

  return pending[type];
}

function updateSwitchButtons(type) {
  document.querySelectorAll('[data-report-switch]').forEach((btn) => {
    const isActive = btn.dataset.reportSwitch === type;
    btn.classList.remove(...(isActive ? INACTIVE_CLASSES : ACTIVE_CLASSES));
    btn.classList.add(...(isActive ? ACTIVE_CLASSES : INACTIVE_CLASSES));
    if (isActive) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
}

async function showPanel(type, { push = true } = {}) {
  if (!PANELS[type]) return;
  if (type === activeType) return;

  try {
    await loadPanel(type);
  } catch {
    // 抓取失敗（例如離線）就改用一般換頁
    window.location.href = PANELS[type].href;
    return;
  }

  Object.keys(PANELS).forEach((key) => {
    const { intro, card } = getPanelParts(key);
    intro?.classList.toggle('hidden', key !== type);
    card?.classList.toggle('hidden', key !== type);
  });

  activeType = type;
  document.body.dataset.reportType = type;
  updateSwitchButtons(type);
  document.title = t(PANELS[type].title);
  if (push) history.pushState({ reportType: type }, '', PANELS[type].href);
}

document.querySelectorAll('[data-report-switch]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    // 保留新分頁開啟（Ctrl／Cmd／Shift／中鍵）的行為
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    showPanel(btn.dataset.reportSwitch);
  });
});

window.addEventListener('popstate', () => {
  const type = window.location.pathname.endsWith('report-lost.html') ? 'lost' : 'found';
  showPanel(type, { push: false });
});

// 閒置時先預載另一個表單，讓第一次切換也是瞬間完成
const otherType = initialType === 'found' ? 'lost' : 'found';
const preload = () => loadPanel(otherType).catch(() => {});
if ('requestIdleCallback' in window) requestIdleCallback(preload, { timeout: 2000 });
else setTimeout(preload, 800);
