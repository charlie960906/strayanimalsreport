import { initPageShell, initIcons, escapeHtml } from './theme.js';

initPageShell({ activePage: 'adopt-guide.html' });

// 1. 毛孩配對測驗
function evaluateMatch() {
  const housing = document.getElementById('q-housing')?.value;
  const time = document.getElementById('q-time')?.value;
  const activity = document.getElementById('q-activity')?.value;
  const exp = document.getElementById('q-experience')?.value;
  const noise = document.getElementById('q-noise')?.value;

  let catScore = 0;
  let dogScore = 0;

  if (housing === 'studio') catScore += 3;
  if (housing === 'apt') {
    catScore += 2;
    dogScore += 2;
  }
  if (housing === 'house') dogScore += 3;

  if (time === 'low') catScore += 3;
  if (time === 'mid') {
    catScore += 1;
    dogScore += 2;
  }
  if (time === 'high') dogScore += 3;

  if (activity === 'indoor') catScore += 3;
  if (activity === 'moderate') dogScore += 2;
  if (activity === 'outdoor') dogScore += 4;

  if (noise === 'strict') catScore += 3;
  if (noise === 'normal') dogScore += 1;

  const isCatPreferred = catScore >= dogScore;
  const recommendedSpecies = isCatPreferred ? '貓' : '犬';
  const ageAdvice =
    exp === 'first'
      ? '建議優先考慮 1 歲以上成犬／成貓，個性穩定且作息較容易建立。'
      : '您具備照護基礎，可依時間安排選擇成寵或需要較多社會化陪伴的幼年毛孩。';

  const title = isCatPreferred ? '最適合您的夥伴：親人或獨立型家貓' : '最適合您的夥伴：陪伴型中型／小型犬';
  const desc = isCatPreferred
    ? '依據您的居住空間與作息節奏，不需要每天外出遛放、對鄰居噪音影響低的貓咪能與您自在共居。'
    : '您擁有穩定的戶外運動習慣與陪伴時間，非常適合需要日常散步互動的台灣米克斯犬！';

  const resultEl = document.getElementById('match-result');
  if (!resultEl) return;

  resultEl.innerHTML = `
    <div class="space-y-3">
      <p class="text-xs font-semibold text-secondary">測驗配對結果</p>
      <h3 class="font-display text-lg font-bold">${escapeHtml(title)}</h3>
      <p class="text-sm text-base-content/75 leading-relaxed">${escapeHtml(desc)}</p>
      <p class="text-xs text-base-content/70 bg-base-200 p-3 rounded-lg">${escapeHtml(ageAdvice)}</p>
      <div class="flex flex-wrap gap-2 pt-1">
        <a href="adopt.html?type=${encodeURIComponent(recommendedSpecies)}" class="btn btn-sm btn-primary whitespace-nowrap">
          查看待領養${escapeHtml(recommendedSpecies)}隻
        </a>
        <a href="shelters.html" class="btn btn-sm btn-outline whitespace-nowrap">尋找附近收容所</a>
      </div>
    </div>
  `;
  initIcons();
}

// 2. 花費試算
const BASE_COSTS = {
  cat: {
    label: '貓咪',
    food: { basic: 900, balanced: 1500, premium: 2400 },
    litterOrPads: { basic: 400, balanced: 650, premium: 1000 },
    preventive: { basic: 450, balanced: 700, premium: 950 },
    toysSupplies: { basic: 250, balanced: 450, premium: 800 },
    grooming: 500,
    insurance: 420,
    emergency: 1000,
    initialSetup: '首次接貓回家一次性設備（外出籠、貓砂盆、抓板、水碗與晶片登記等）約 NT$ 3,500 – 6,000。',
  },
  small_dog: {
    label: '小型犬',
    food: { basic: 1000, balanced: 1600, premium: 2500 },
    litterOrPads: { basic: 300, balanced: 500, premium: 800 },
    preventive: { basic: 600, balanced: 850, premium: 1200 },
    toysSupplies: { basic: 300, balanced: 500, premium: 800 },
    grooming: 900,
    insurance: 500,
    emergency: 1200,
    initialSetup: '首次接小型犬回家一次性設備（胸背帶牽繩、睡窩、圍欄、食碗與晶片登記）約 NT$ 4,000 – 7,500。',
  },
  medium_dog: {
    label: '中型犬',
    food: { basic: 1500, balanced: 2400, premium: 3600 },
    litterOrPads: { basic: 250, balanced: 450, premium: 700 },
    preventive: { basic: 750, balanced: 1050, premium: 1450 },
    toysSupplies: { basic: 350, balanced: 550, premium: 900 },
    grooming: 1200,
    insurance: 580,
    emergency: 1500,
    initialSetup: '首次接中型犬回家一次性設備（防暴衝胸背、長牽繩、運輸籠、大睡墊）約 NT$ 5,000 – 9,000。',
  },
  large_dog: {
    label: '大型犬',
    food: { basic: 2400, balanced: 3600, premium: 5200 },
    litterOrPads: { basic: 300, balanced: 500, premium: 800 },
    preventive: { basic: 950, balanced: 1300, premium: 1800 },
    toysSupplies: { basic: 450, balanced: 700, premium: 1100 },
    grooming: 1800,
    insurance: 700,
    emergency: 2000,
    initialSetup: '首次接大型犬回家一次性設備（高強度牽繩、大型運輸籠、關節支撐床墊）約 NT$ 6,500 – 12,000。',
  },
};

function updateCalculator() {
  const petType = document.getElementById('calc-pet-type')?.value || 'cat';
  const tier = document.getElementById('calc-tier')?.value || 'balanced';
  const includeInsurance = document.getElementById('calc-insurance')?.checked ?? true;
  const includeGrooming = document.getElementById('calc-grooming')?.checked ?? false;
  const includeEmergency = document.getElementById('calc-emergency')?.checked ?? true;

  const cfg = BASE_COSTS[petType];
  if (!cfg) return;

  const items = [
    { name: '主食與營養品（乾糧／罐頭）', monthly: cfg.food[tier] },
    { name: petType === 'cat' ? '貓砂與清潔耗材' : '尿布墊與外出清潔袋', monthly: cfg.litterOrPads[tier] },
    { name: '例行驅蟲、心絲蟲與年度健檢疫苗攤提', monthly: cfg.preventive[tier] },
    { name: '玩具、抓板／牽繩與耗損汰換', monthly: cfg.toysSupplies[tier] },
  ];

  if (includeGrooming) {
    items.push({ name: '定期洗澡美容服務', monthly: cfg.grooming });
  }
  if (includeInsurance) {
    items.push({ name: '寵物醫療保險（月均攤提）', monthly: cfg.insurance });
  }
  if (includeEmergency) {
    items.push({ name: '緊急傷病醫療預備金', monthly: cfg.emergency });
  }

  const monthlyTotal = items.reduce((sum, i) => sum + i.monthly, 0);
  const yearlyTotal = monthlyTotal * 12;

  document.getElementById('calc-monthly-total').textContent = `NT$ ${monthlyTotal.toLocaleString('zh-TW')}`;
  document.getElementById('calc-yearly-total').textContent = `NT$ ${yearlyTotal.toLocaleString('zh-TW')}`;

  const breakdown = document.getElementById('calc-breakdown');
  if (breakdown) {
    breakdown.innerHTML = items
      .map(
        (i) => `
      <div class="py-2.5 flex items-center justify-between gap-4">
        <span class="text-base-content/80">${escapeHtml(i.name)}</span>
        <span class="tabular-nums font-medium">NT$ ${i.monthly.toLocaleString('zh-TW')} / 月</span>
      </div>
    `
      )
      .join('');
  }

  const note = document.getElementById('calc-initial-note');
  if (note) {
    note.textContent = cfg.initialSetup;
  }
}

document.getElementById('match-quiz-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  evaluateMatch();
});

['calc-pet-type', 'calc-tier', 'calc-insurance', 'calc-grooming', 'calc-emergency'].forEach((id) => {
  document.getElementById(id)?.addEventListener('change', updateCalculator);
});

evaluateMatch();
updateCalculator();
