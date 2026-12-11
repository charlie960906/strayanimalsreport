// 走失黃金 72 小時倒數
// 走失通報只有「日期」沒有時間，因此一律從走失日期當天 00:00（本地時間）起算，僅供參考。
import { t } from './i18n.js';

const HOUR = 60 * 60 * 1000;
const GOLDEN_MS = 72 * HOUR;

// 各階段建議行動（每 24 小時一階段）
const PHASES = [
  {
    title: '0–24 小時：就近地毯式搜尋',
    tips: [
      '回到走失地點，以 1 公里為半徑來回呼喊名字，帶著牠熟悉的零食、玩具或衣物。',
      '詢問附近鄰居、店家、管理員，並請求調閱監視器畫面。',
      '在家門口放置牠的睡墊或你穿過的衣服，留下熟悉氣味。',
    ],
  },
  {
    title: '24–48 小時：擴散協尋訊息',
    tips: [
      '張貼協尋海報（可用本頁「製作協尋海報」），並在地區社團、社群媒體發布。',
      '致電附近的公立收容所與動物醫院，留下毛孩特徵與聯絡方式。',
      '確認寵物晶片登記資料與手機號碼正確。',
    ],
  },
  {
    title: '48–72 小時：擴大範圍、親自確認',
    tips: [
      '把搜尋範圍擴大到 3 公里，多利用清晨與深夜安靜時段尋找。',
      '親自到收容所確認，公告照片可能與實際樣貌有落差。',
      '回報新的目擊位置，並更新協尋海報。',
    ],
  },
];

const AFTER_TIPS = [
  '過了黃金期也別放棄，許多毛孩在數週後才被找到。',
  '每週固定到收容所確認、持續更新海報與社群貼文。',
  '留意「通報發現」與地圖上的新通報是否有相似的毛孩。',
];

// 從通報日期（YYYY/MM/DD 或 YYYY-MM-DD）取得走失起算時間
export function getLostStart(item) {
  const m = String(item?.date || '').match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

export function getGolden72Status(item, now = Date.now()) {
  if (item?.source !== 'lost') return null;
  const start = getLostStart(item);
  if (start === null || start > now) return null;
  const deadline = start + GOLDEN_MS;
  const elapsed = now - start;
  const remaining = deadline - now;
  return {
    start,
    deadline,
    elapsed,
    remaining,
    active: remaining > 0,
    phase: remaining > 0 ? Math.min(2, Math.floor(elapsed / (24 * HOUR))) : 3,
  };
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function splitHms(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    h: Math.floor(total / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
  };
}

// 超過 72 小時：顯示已失蹤天數（從走失日期當天起算）
function missingText(start, now = Date.now()) {
  const days = Math.max(3, Math.floor((now - start) / (24 * HOUR)));
  return `已失蹤 ${days} 天・請持續搜尋`;
}

function badgeText(remaining) {
  const hours = Math.ceil(remaining / HOUR);
  return t(`黃金期剩 ${hours} 小時`);
}

// 卡片用小徽章：黃金期內顯示剩餘小時，過了黃金期顯示灰色狀態
export function renderGolden72Badge(item) {
  const st = getGolden72Status(item);
  if (!st) return '';
  const urgent = st.active && st.remaining <= 24 * HOUR;
  const cls = !st.active ? 'g72-badge-expired' : urgent ? 'g72-badge-urgent' : '';
  const text = st.active ? badgeText(st.remaining) : missingText(st.start);
  return `<span class="g72-badge ${cls}" data-g72-deadline="${st.deadline}" data-g72-start="${st.start}" data-g72-kind="badge" title="走失黃金 72 小時倒數">
      <i data-lucide="timer" class="w-3.5 h-3.5"></i><span data-g72-text>${text}</span>
    </span>`;
}

// 詳細頁用倒數面板
export function renderGolden72Panel(item) {
  const st = getGolden72Status(item);
  if (!st) return '';
  const { h, m, s } = splitHms(st.remaining);
  const pct = Math.min(100, (st.elapsed / GOLDEN_MS) * 100);

  const steps = PHASES.map(
    (p, i) => `
      <li class="g72-step ${i < st.phase ? 'is-done' : ''} ${i === st.phase ? 'is-current' : ''}" data-g72-step="${i}">
        <span class="g72-step-dot" aria-hidden="true">${i + 1}</span>
        <span class="g72-step-label">${p.title.split('：')[0]}</span>
      </li>`
  ).join('');

  const current = st.phase < 3 ? PHASES[st.phase] : { title: '黃金期已過：持續協尋', tips: AFTER_TIPS };

  return `
    <section class="g72-panel ${st.active ? '' : 'is-expired'}" data-g72-deadline="${st.deadline}" data-g72-start="${st.start}" data-g72-kind="panel" data-g72-phase="${st.phase}" aria-labelledby="g72-title">
      <div class="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 id="g72-title" class="font-display text-lg font-bold flex items-center gap-2">
            <i data-lucide="timer" class="w-5 h-5"></i>
            <span>走失黃金 72 小時</span>
          </h2>
          <p class="text-xs text-base-content/65 mt-1">走失後的前 72 小時找回機率最高，請把握時間行動。</p>
        </div>
        <span class="badge ${st.active ? 'badge-warning' : 'badge-ghost'} whitespace-nowrap" data-g72-status>${st.active ? '倒數中' : missingText(st.start)}</span>
      </div>

      <div class="g72-clock ${st.active ? '' : 'hidden'}" data-g72-clock role="timer" aria-live="off">
        <div class="g72-unit"><span class="g72-num" data-g72-h>${pad(h)}</span><span class="g72-unit-label">時</span></div>
        <span class="g72-sep" aria-hidden="true">:</span>
        <div class="g72-unit"><span class="g72-num" data-g72-m>${pad(m)}</span><span class="g72-unit-label">分</span></div>
        <span class="g72-sep" aria-hidden="true">:</span>
        <div class="g72-unit"><span class="g72-num" data-g72-s>${pad(s)}</span><span class="g72-unit-label">秒</span></div>
      </div>
      <p class="g72-expired-msg ${st.active ? 'hidden' : ''}" data-g72-expired>黃金期已過，但仍有機會找回，請持續協尋。</p>

      <div class="space-y-1.5">
        <div class="g72-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}" aria-label="黃金 72 小時已經過比例">
          <div class="g72-bar-fill" data-g72-bar style="width:${pct}%"></div>
        </div>
        <ol class="g72-steps">${steps}</ol>
      </div>

      <div class="g72-tips" data-g72-tips>
        <p class="font-semibold text-sm mb-2">${current.title}</p>
        <ul class="list-disc pl-5 space-y-1 text-sm text-base-content/80 leading-relaxed">
          ${current.tips.map((tip) => `<li>${tip}</li>`).join('')}
        </ul>
      </div>
      <p class="text-[11px] text-base-content/55">通報只記錄走失日期，倒數依走失日期當天 00:00 起算，僅供參考。</p>
    </section>`;
}

// 每秒更新頁面上所有倒數元素
function tick() {
  const now = Date.now();
  document.querySelectorAll('[data-g72-deadline]').forEach((el) => {
    const deadline = Number(el.dataset.g72Deadline);
    const remaining = deadline - now;

    if (el.dataset.g72Kind === 'badge') {
      const expired = remaining <= 0;
      const textEl = el.querySelector('[data-g72-text]');
      const next = expired ? t(missingText(Number(el.dataset.g72Start), now)) : badgeText(remaining);
      if (textEl && textEl.textContent !== next) textEl.textContent = next;
      el.classList.toggle('g72-badge-urgent', !expired && remaining <= 24 * HOUR);
      el.classList.toggle('g72-badge-expired', expired);
      return;
    }

    // panel
    const start = Number(el.dataset.g72Start);
    const { h, m, s } = splitHms(remaining);
    const set = (sel, v) => {
      const node = el.querySelector(sel);
      if (node && node.textContent !== v) node.textContent = v;
    };
    set('[data-g72-h]', pad(h));
    set('[data-g72-m]', pad(m));
    set('[data-g72-s]', pad(s));
    const pct = Math.min(100, ((now - start) / GOLDEN_MS) * 100);
    const bar = el.querySelector('[data-g72-bar]');
    if (bar) bar.style.width = `${pct}%`;

    const phase = remaining > 0 ? Math.min(2, Math.floor((now - start) / (24 * HOUR))) : 3;
    const prevPhase = Number(el.dataset.g72Phase ?? phase);
    el.dataset.g72Phase = String(phase);
    if (phase !== prevPhase) {
      // 進入下一階段：重新產生整個面板（建議行動會跟著換）
      const fresh = document.createElement('div');
      fresh.innerHTML = renderGolden72Panel({ source: 'lost', date: new Date(start).toLocaleDateString('sv').replace(/-/g, '/') });
      const panel = fresh.firstElementChild;
      if (panel) {
        el.replaceWith(panel);
        window.lucide?.createIcons?.({ icons: window.lucide.icons });
      }
    }
  });
}

let timer = null;
export function startGolden72Ticker() {
  if (timer) return;
  timer = setInterval(tick, 1000);
}

startGolden72Ticker();
