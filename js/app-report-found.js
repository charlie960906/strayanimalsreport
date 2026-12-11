import { TAIWAN_CITIES } from './config.js';
import { submitGoogleForm } from './data.js';
import { initIcons, escapeHtml, showToast } from './theme.js';

// 表單初始化：由 app-report.js 在表單出現在頁面上時呼叫
export function initFoundForm() {

  const citySelect = document.getElementById('found-city');
  if (citySelect) {
    TAIWAN_CITIES.forEach((city) => {
      const opt = document.createElement('option');
      opt.value = city;
      opt.textContent = city;
      citySelect.appendChild(opt);
    });
  }

  const dateInput = document.getElementById('found-date');
  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().slice(0, 10);
  }

  document.getElementById('found-geo-btn')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('您的瀏覽器不支援定位功能', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const locInput = document.getElementById('found-location');
        const coordsText = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
        if (locInput) {
          locInput.value = locInput.value.trim() ? `${locInput.value.trim()} (${coordsText})` : coordsText;
        }
        showToast('已帶入目前經緯度座標');
      },
      () => showToast('無法取得定位權限', 'error')
    );
  });

  const form = document.getElementById('found-report-form');
  const feedbackEl = document.getElementById('found-form-feedback');
  const submitBtn = document.getElementById('found-submit-btn');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (feedbackEl) feedbackEl.innerHTML = '';

    const animalType = document.getElementById('found-animal-type')?.value.trim();
    const date = document.getElementById('found-date')?.value.trim();
    const city = document.getElementById('found-city')?.value.trim();
    const location = document.getElementById('found-location')?.value.trim();
    const features = document.getElementById('found-features')?.value.trim();
    const photo = document.getElementById('found-photo')?.value.trim();
    const contact = document.getElementById('found-contact')?.value.trim();

    const errors = [];
    if (!animalType) errors.push('請選擇動物種類');
    if (!date) errors.push('請填寫發現日期');
    if (!city) errors.push('請選擇縣市');
    if (!location || location.length < 2) errors.push('請填寫發現地點或地標');
    if (!features || features.length < 4) errors.push('請描述外觀特徵或現場狀況（至少 4 個字）');
    if (photo && !/^https?:\/\/.+/i.test(photo)) errors.push('照片網址需為 http:// 或 https:// 開頭');
    if (!contact || contact.length < 4) errors.push('請填寫聯絡方式（會公開顯示在通報頁面）');

    if (errors.length > 0) {
      if (feedbackEl) {
        feedbackEl.innerHTML = `
          <div role="alert" class="alert alert-error text-sm">
            <i data-lucide="alert-circle" class="w-5 h-5 shrink-0"></i>
            <div>
              <p class="font-semibold">請修正以下欄位：</p>
              <p>${escapeHtml(errors.join('、'))}</p>
            </div>
          </div>
        `;
        initIcons();
      }
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="loading loading-spinner loading-xs"></span> 送出中...';
    }

    try {
      await submitGoogleForm('found', {
        animalType,
        date,
        city,
        location,
        features,
        photo,
        contact,
      });

      if (feedbackEl) {
        feedbackEl.innerHTML = `
          <div role="status" class="alert alert-success text-sm">
            <i data-lucide="check-circle-2" class="w-5 h-5 shrink-0"></i>
            <div>
              <p class="font-semibold">發現通報已成功送出至 Google Forms！</p>
              <p class="opacity-90">感謝您的熱心協助，資料將同步至通報試算表，聯絡方式會顯示在通報詳細頁。</p>
            </div>
          </div>
        `;
        initIcons();
      }
      form.reset();
      if (dateInput) dateInput.value = new Date().toISOString().slice(0, 10);
      showToast('發現通報送出成功');
    } catch (err) {
      if (feedbackEl) {
        feedbackEl.innerHTML = `
          <div role="alert" class="alert alert-error text-sm">
            <i data-lucide="alert-circle" class="w-5 h-5 shrink-0"></i>
            <span>送出失敗：${escapeHtml(err.message || '請檢查網路連線後重試')}</span>
          </div>
        `;
        initIcons();
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = '送出發現通報';
      }
    }
  });
}
