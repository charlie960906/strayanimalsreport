import { fetchCommunityReports } from './data.js';
import { renderBarChart, renderDoughnutChart, renderLineChart, onThemeChangeRenderCharts } from './charts.js';
import { initPageShell, initIcons, renderErrorAlert, renderEmptyState } from './theme.js';

initPageShell({ activePage: 'stats-reports.html' });

let reportData = { items: [], found: [], lost: [] };

function renderCharts() {
  const { items, found, lost } = reportData;

  document.getElementById('rs-kpi-total').textContent = items.length.toLocaleString('zh-TW');
  document.getElementById('rs-kpi-found').textContent = found.length.toLocaleString('zh-TW');
  document.getElementById('rs-kpi-lost').textContent = lost.length.toLocaleString('zh-TW');
  const cityCount = new Set(items.map((i) => i.city).filter(Boolean)).size;
  document.getElementById('rs-kpi-cities').textContent = cityCount.toLocaleString('zh-TW');

  const noticeEl = document.getElementById('rs-empty-notice');
  if (noticeEl) {
    if (items.length === 0) {
      noticeEl.innerHTML = renderEmptyState(
        '目前本站試算表尚無通報資料（真實 0 筆）',
        '依嚴格誠實原則，本頁不會編造模擬統計數字。當民眾透過「通報發現」或「刊登走失」送出資料後，圖表將自動呈現即時統計。',
        'report-found.html',
        '立即新增一筆通報'
      );
    } else {
      noticeEl.innerHTML = '';
    }
  }

  // 1. 發現 vs 走失
  renderBarChart('chart-rs-source', {
    labels: ['通報發現', '走失寵物'],
    datasets: [{ label: '案件數量', data: [found.length, lost.length] }],
  });

  // 2. 狗貓比例
  const dogCount = items.filter((i) => i.animalType === '犬').length;
  const catCount = items.filter((i) => i.animalType === '貓').length;
  const otherCount = items.filter((i) => i.animalType !== '犬' && i.animalType !== '貓').length;
  renderDoughnutChart('chart-rs-species', {
    labels: ['犬（狗）', '貓', '其他'],
    data: [dogCount, catCount, otherCount],
  });

  // 3. 縣市分布
  const cityMap = new Map();
  items.forEach((i) => {
    const c = i.city || '未填寫';
    cityMap.set(c, (cityMap.get(c) || 0) + 1);
  });
  const cityEntries = Array.from(cityMap.entries()).sort((a, b) => b[1] - a[1]);
  renderBarChart('chart-rs-city', {
    labels: cityEntries.length ? cityEntries.map((e) => e[0]) : ['暫無資料'],
    datasets: [{ label: '通報件數', data: cityEntries.length ? cityEntries.map((e) => e[1]) : [0] }],
    horizontal: true,
  });

  // 4. 每月趨勢
  const monthFound = new Map();
  const monthLost = new Map();
  const allMonths = new Set();

  const extractYm = (str) => {
    const m = String(str || '').match(/^(\d{4})[\/\-](\d{1,2})/);
    return m ? `${m[1]}-${m[2].padStart(2, '0')}` : null;
  };

  found.forEach((f) => {
    const ym = extractYm(f.date || f.timestamp);
    if (ym) {
      allMonths.add(ym);
      monthFound.set(ym, (monthFound.get(ym) || 0) + 1);
    }
  });
  lost.forEach((l) => {
    const ym = extractYm(l.date || l.timestamp);
    if (ym) {
      allMonths.add(ym);
      monthLost.set(ym, (monthLost.get(ym) || 0) + 1);
    }
  });

  const sortedMonths = Array.from(allMonths).sort();
  renderLineChart('chart-rs-monthly', {
    labels: sortedMonths.length ? sortedMonths : ['暫無月份資料'],
    datasets: [
      {
        label: '發現通報',
        data: sortedMonths.length ? sortedMonths.map((m) => monthFound.get(m) || 0) : [0],
      },
      {
        label: '走失協尋',
        data: sortedMonths.length ? sortedMonths.map((m) => monthLost.get(m) || 0) : [0],
      },
    ],
  });

  initIcons();
}

async function load(forceRefresh = false) {
  const errEl = document.getElementById('rs-error-area');
  if (errEl) errEl.innerHTML = '';

  try {
    const res = await fetchCommunityReports({ forceRefresh });
    reportData = { items: res.items, found: res.found, lost: res.lost };
    if (res.partialErrors.length && errEl) {
      errEl.innerHTML = renderErrorAlert(res.partialErrors.join('；'));
    }
    renderCharts();
  } catch (err) {
    if (errEl) {
      errEl.innerHTML = renderErrorAlert(err.message || '無法載入本站通報資料', 'retry-rs-btn');
      document.getElementById('retry-rs-btn')?.addEventListener('click', () => load(true));
    }
    initIcons();
  }
}

document.getElementById('rs-refresh-btn')?.addEventListener('click', () => load(true));
onThemeChangeRenderCharts(renderCharts);

load();
