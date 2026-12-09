// 地理編碼：民眾通報只有「縣市」與「地點」文字，沒有經緯度。
// 用 Mapbox Geocoding API（與地圖共用同一組公開 Token）把地址轉成座標，才能標在地圖上。
// 查詢結果快取在 localStorage，同一個地址只查一次。
import { MAPBOX_CONFIG } from './config.js';

const CACHE_KEY = 'strayhome-geocode-v1';
const MAX_CONCURRENT = 4;

// 台灣本島與離島範圍
function isInTaiwan(lon, lat) {
  return Number.isFinite(lon) && Number.isFinite(lat) && lon >= 117.5 && lon <= 123.5 && lat >= 21 && lat <= 26.8;
}

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

let cache = readCache();

function writeCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage errors
  }
}

// 「附近」「旁邊」、括號內備註等字會干擾查詢，先拿掉
function cleanLocationText(text) {
  return String(text || '')
    .replace(/[（(][^）)]*[）)]/g, ' ')
    .replace(/(附近|旁邊|一帶|周邊|門口|對面)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildAddressQuery(city, location) {
  const loc = cleanLocationText(location);
  if (!city) return loc;
  if (!loc) return city;
  // 地點已包含縣市（臺／台寫法都算）就不重複加
  const normalized = loc.replace(/台/g, '臺');
  return normalized.startsWith(city.replace(/台/g, '臺')) ? loc : `${city}${loc}`;
}

async function geocodeQuery(query) {
  if (!query) return null;
  if (Object.prototype.hasOwnProperty.call(cache, query)) return cache[query];
  const url =
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?` +
    new URLSearchParams({
      access_token: MAPBOX_CONFIG.accessToken,
      country: 'tw',
      language: 'zh-Hant',
      limit: '1',
    }).toString();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Geocoding HTTP ${res.status}`);
  const data = await res.json();
  const center = data.features?.[0]?.center;
  const result = center && isInTaiwan(center[0], center[1]) ? { lon: center[0], lat: center[1] } : null;
  cache[query] = result;
  writeCache();
  return result;
}

// 先用「縣市＋地點」查；查不到再退回只用縣市（標在縣市中心，標示為大概位置）
async function geocodeItem(item) {
  try {
    const exact = await geocodeQuery(buildAddressQuery(item.city, item.location));
    if (exact) return { ...item, lon: exact.lon, lat: exact.lat, coordsSource: 'address' };
    if (item.city) {
      const approx = await geocodeQuery(item.city);
      if (approx) return { ...item, lon: approx.lon, lat: approx.lat, coordsSource: 'city' };
    }
  } catch {
    // 網路或 API 錯誤：維持沒有座標，不影響列表顯示
  }
  return item;
}

// 為缺少座標的通報補上座標（已有座標的維持原樣）
export async function geocodeReportItems(items) {
  const out = [...items];
  let next = 0;
  async function worker() {
    while (next < out.length) {
      const idx = next;
      next += 1;
      const item = out[idx];
      if (item.lon !== null && item.lat !== null) continue;
      out[idx] = await geocodeItem(item);
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT, out.length) }, worker));
  return out;
}
