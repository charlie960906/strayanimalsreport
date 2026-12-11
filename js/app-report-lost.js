import { TAIWAN_CITIES } from './config.js';
import { submitGoogleForm } from './data.js';
import { initIcons, escapeHtml, showToast } from './theme.js';

// 表單初始化：由 app-report.js 在表單出現在頁面上時呼叫
export function initLostForm() {

  const citySelect = document.getElementById('lost-city');
  if (citySelect) {
    TAIWAN_CITIES.forEach((city) => {
      const opt = document.createElement('option');
      opt.value = city;
      opt.textContent = city;
      citySelect.appendChild(opt);
    });
  }

  const dateInput = document.getElementById('lost-date');
  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().slice(0, 10);
  }

  document.getElementById('lost-geo-btn')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('您的瀏覽器不支援定位功能', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const locInput = document.getElementById('lost-location');
        const coordsText = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
        if (locInput) {
          locInput.value = locInput.value.trim() ? `${locInput.value.trim()} (${coordsText})` : coordsText;
        }
        showToast('已帶入目前經緯度座標');
      },
      () => showToast('無法取得定位權限', 'error')
    );
  });

  const form = document.getElementById('lost-report-form');
  const feedbackEl = document.getElementById('lost-form-feedback');
  const submitBtn = document.getElementById('lost-submit-btn');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (feedbackEl) feedbackEl.innerHTML = '';

    const name = document.getElementById('lost-pet-name')?.value.trim();
    const animalType = document.getElementById('lost-animal-type')?.value.trim();
    const date = document.getElementById('lost-date')?.value.trim();
    const city = document.getElementById('lost-city')?.value.trim();
    const location = document.getElementById('lost-location')?.value.trim();
    const features = document.getElementById('lost-features')?.value.trim();
    const photo = document.getElementById('lost-photo')?.value.trim();
    const contact = document.getElementById('lost-contact')?.value.trim();

    const errors = [];
    if (!name) errors.push('請填寫寵物名字');
    if (!animalType) errors.push('請選擇動物種類');
    if (!date) errors.push('請填寫走失日期');
    if (!city) errors.push('請選擇縣市');
    if (!location || location.length < 2) errors.push('請填寫走失地點');
    if (!features || features.length < 4) errors.push('請詳述毛色與外觀特徵（至少 4 個字）');
    if (photo && !/^https?:\/\/.+/i.test(photo)) errors.push('照片網址需為 http:// 或 https:// 開頭');
    if (!contact || contact.length < 4) errors.push('請填寫聯絡方式（會公開顯示在協尋頁面）');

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
      await submitGoogleForm('lost', {
        name,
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
              <p class="font-semibold">走失協尋已成功送出至 Google Forms！</p>
              <p class="opacity-90">祝毛孩早日平安回家；您的聯絡方式會顯示在協尋詳細頁，方便民眾與您聯繫。</p>
            </div>
          </div>
        `;
        initIcons();
      }
      form.reset();
      if (dateInput) dateInput.value = new Date().toISOString().slice(0, 10);
      showToast('走失協尋送出成功');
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
        submitBtn.textContent = '送出走失協尋';
      }
    }
  });
}
