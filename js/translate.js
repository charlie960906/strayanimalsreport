// 民眾表單內容自動翻譯：中文介面下，把以英文填寫的地點、特徵翻成繁體中文。
// 使用 Google 翻譯公開端點（免金鑰），結果快取在 localStorage，同一句只翻一次。
// 翻譯失敗時保留原文，不影響頁面顯示。聯絡方式從不讀取，也不會送出翻譯。
import { getLang } from './i18n.js';

const CACHE_KEY = 'strayhome-mt-cache-v2';
const CACHE_LIMIT = 500;
const CJK_RE = /[㐀-鿿]/g;
const LATIN_RE = /[A-Za-z]/g;

function loadCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveCache(cache) {
  try {
    const keys = Object.keys(cache);
    if (keys.length > CACHE_LIMIT) keys.slice(0, keys.length - CACHE_LIMIT).forEach((k) => delete cache[k]);
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage errors
  }
}

// 判斷是否主要為英文：英文字母數量明顯多於中文字
export function isMostlyEnglish(text) {
  if (!text) return false;
  const latin = (text.match(LATIN_RE) || []).length;
  const cjk = (text.match(CJK_RE) || []).length;
  return latin >= 2 && latin > cjk * 2;
}

async function translateOne(text, target) {
  const url =
    // 指定來源為英文：auto 偵測遇到含地名的短句會誤判而原樣回傳
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&dt=t' +
    `&tl=${encodeURIComponent(target)}&q=${encodeURIComponent(text)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const translated = (json?.[0] || []).map((seg) => seg?.[0] || '').join('').trim();
  return translated || text;
}

// 翻譯多段文字（自動略過非英文、重複與已快取的內容）
export async function translateToChinese(texts) {
  const cache = loadCache();
  const pending = [...new Set(texts.filter((s) => isMostlyEnglish(s) && !(s in cache)))];
  if (pending.length) {
    const results = await Promise.allSettled(pending.map((s) => translateOne(s, 'zh-TW')));
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') cache[pending[i]] = r.value;
    });
    saveCache(cache);
  }
  return texts.map((s) => (isMostlyEnglish(s) && cache[s]) || s);
}

// 寵物名字是專有名詞（例如 Lucky），不翻譯
const TRANSLATABLE_FIELDS = ['location', 'features'];

// 中文介面時，把通報資料中的英文欄位翻成中文；原文保留在 original 物件
export async function localizeReportItems(items) {
  if (getLang() !== 'zh' || !items.length) return items;
  const texts = [];
  items.forEach((item) => TRANSLATABLE_FIELDS.forEach((f) => texts.push(item[f] || '')));
  if (!texts.some(isMostlyEnglish)) return items;

  let translated;
  try {
    translated = await translateToChinese(texts);
  } catch {
    return items;
  }
  let i = 0;
  items.forEach((item) => {
    TRANSLATABLE_FIELDS.forEach((f) => {
      const next = translated[i++];
      if (next && next !== item[f]) {
        item.original = item.original || {};
        item.original[f] = item[f];
        item[f] = next;
        item.machineTranslated = true;
      }
    });
  });
  return items;
}
