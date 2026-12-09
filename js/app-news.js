// jQuery 與 DataTables 由 HTML 以 CDN <script> 載入
const $ = window.jQuery;
const DataTable = window.DataTable;
import { fetchAnimalNews } from './data.js';
import { initPageShell, initIcons, escapeHtml, formatDateTime, renderErrorAlert } from './theme.js';
import { t } from './i18n.js';

initPageShell({ activePage: 'news.html' });

let allArticles = [];
let dataTableInstance = null;

function populateMediaFilter(articles) {
  const sel = document.getElementById('news-media-filter');
  if (!sel) return;
  const current = sel.value;
  const mediaList = Array.from(new Set(articles.map((a) => a.mediaTitle).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, 'zh-Hant')
  );
  sel.innerHTML = '<option value="all">全部媒體</option>';
  mediaList.forEach((m) => {
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = m;
    sel.appendChild(opt);
  });
  if (current && mediaList.includes(current)) {
    sel.value = current;
  }
}

function renderDataTable() {
  const mediaFilter = document.getElementById('news-media-filter')?.value || 'all';
  const rows = allArticles.filter((a) => mediaFilter === 'all' || a.mediaTitle === mediaFilter);

  if (dataTableInstance) {
    dataTableInstance.destroy();
    dataTableInstance = null;
  }

  const tbody = document.querySelector('#news-datatable tbody');
  if (!tbody) return;

  tbody.innerHTML = rows
    .map((a) => {
      const dateOrder = Date.parse(a.publishedAt) || 0;
      const tagsText = (a.tags || []).slice(0, 4).join(' · ') || '動保';
      return `
        <tr>
          <td data-order="${dateOrder}" class="tabular-nums whitespace-nowrap text-xs text-base-content/75">
            ${escapeHtml(formatDateTime(a.publishedAt))}
          </td>
          <td class="whitespace-nowrap text-sm font-medium text-secondary">
            ${escapeHtml(a.mediaTitle)}
          </td>
          <td class="min-w-[260px]">
            <a href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer" class="font-semibold text-base-content hover:text-primary transition-colors">
              ${escapeHtml(a.title)}
            </a>
            ${
              a.summary
                ? `<p class="text-xs text-base-content/65 mt-1 line-clamp-2">${escapeHtml(a.summary)}</p>`
                : ''
            }
          </td>
          <td class="text-xs text-base-content/70 whitespace-nowrap">${escapeHtml(tagsText)}</td>
          <td class="whitespace-nowrap">
            <a href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-xs btn-outline">閱讀原文</a>
          </td>
        </tr>
      `;
    })
    .join('');

  dataTableInstance = new DataTable('#news-datatable', {
    order: [[0, 'desc']],
    pageLength: 15,
    lengthMenu: [10, 15, 25, 50],
    language: {
      search: t('搜尋新聞：'),
      lengthMenu: t('每頁顯示 _MENU_ 則'),
      info: t('顯示第 _START_ 至 _END_ 則，共 _TOTAL_ 則新聞'),
      infoEmpty: t('目前無符合條件之新聞'),
      infoFiltered: t('（從 _MAX_ 則中篩選）'),
      zeroRecords: t('查無符合關鍵字的新聞文章'),
      paginate: {
        first: t('第一頁'),
        last: t('最後一頁'),
        next: t('下一頁'),
        previous: t('上一頁'),
      },
    },
  });
}

async function loadNews(forceRefresh = false) {
  const errEl = document.getElementById('news-error-area');
  if (errEl) errEl.innerHTML = '';

  const tbody = document.querySelector('#news-datatable tbody');
  if (tbody && !dataTableInstance) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-8 text-center text-sm text-base-content/60">正在連線至新文易數 API 載入新聞...</td></tr>`;
  }

  try {
    allArticles = await fetchAnimalNews({ forceRefresh });
    populateMediaFilter(allArticles);
    renderDataTable();
  } catch (err) {
    if (tbody) tbody.innerHTML = '';
    if (errEl) {
      errEl.innerHTML = renderErrorAlert(err.message || '無法連線至新文易數 API', 'retry-news-page');
      document.getElementById('retry-news-page')?.addEventListener('click', () => loadNews(true));
    }
    initIcons();
  }
}

document.getElementById('news-media-filter')?.addEventListener('change', renderDataTable);
document.getElementById('news-refresh-btn')?.addEventListener('click', () => loadNews(true));

// Keep jQuery reference active for DataTables plugin binding
$(() => {
  loadNews();
});
