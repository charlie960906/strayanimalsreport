import { localizeReportItems } from './translate.js';
import { geocodeReportItems } from './geocode.js';
import { GOOGLE_SHEETS, GOOGLE_FORMS, NEWS_API_CONFIG, TAIWAN_CITIES } from './config.js';

const memoryCache = new Map();
const DB_NAME = 'strayhome_cache_db_v2';
const STORE_NAME = 'sheets';

function openCacheDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readIdbCache(key, ttlMs) {
  try {
    const db = await openCacheDb();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const entry = req.result;
        if (!entry || Date.now() - entry.savedAt > ttlMs) {
          resolve(null);
        } else {
          resolve(entry.data);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeIdbCache(key, data) {
  try {
    const db = await openCacheDb();
    if (!db) return;
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ savedAt: Date.now(), data }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function normalizeCity(city) {
  if (!city) return '';
  return String(city)
    .trim()
    .replace(/台北市/g, '臺北市')
    .replace(/台中市/g, '臺中市')
    .replace(/台南市/g, '臺南市')
    .replace(/台東縣/g, '臺東縣');
}

function extractCityFromTexts(...texts) {
  for (const raw of texts) {
    const normalized = normalizeCity(raw);
    if (!normalized) continue;
    for (const c of TAIWAN_CITIES) {
      if (normalized.includes(c)) return c;
    }
    const m = normalized.match(/([\u4e00-\u9fa5]{2,3}[縣市])/);
    if (m) return normalizeCity(m[1]);
  }
  return '';
}

export function normalizeAnimalType(raw) {
  const s = String(raw || '').trim();
  if (!s) return '其他';
  if (s === '狗' || s === '犬' || s.includes('狗') || s.includes('犬')) return '犬';
  if (s === '貓' || s.includes('貓')) return '貓';
  return s;
}

export function extractValidCoordinates(lonRaw, latRaw) {
  if (lonRaw === null || lonRaw === undefined || latRaw === null || latRaw === undefined) {
    return null;
  }
  const lon = Number(String(lonRaw).trim());
  const lat = Number(String(latRaw).trim());
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon === 0 || lat === 0) {
    return null;
  }
  // Taiwan & offshore islands bounds
  if (lon < 117.5 || lon > 123.5 || lat < 21.0 || lat > 26.8) {
    return null;
  }
  return { lon, lat };
}

// 從地點文字找出經緯度，例如表單 GPS 按鈕帶入的「(24.12345, 120.67890)」
function parseCoordsFromLocationText(text) {
  if (!text) return null;
  const match = String(text).match(/(2[1-6]\.\d{3,})\s*[,，\s]\s*(11[89]\.\d{3,}|12[0-3]\.\d{3,})/);
  if (!match) return null;
  return extractValidCoordinates(match[2], match[1]);
}

// 通報座標：有經緯度（試算表欄位或地點文字）就直接用；沒有的話留給 geocodeReportItems 依縣市＋地點查詢
function getReportCoords(row, rawLocation) {
  const coords =
    extractValidCoordinates(row['Lon'] ?? row['經度'], row['Lat'] ?? row['緯度']) ||
    parseCoordsFromLocationText(rawLocation);
  return coords ? { lon: coords.lon, lat: coords.lat, coordsSource: 'gps' } : { lon: null, lat: null, coordsSource: null };
}

function parseGvizResponse(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('Google Sheets 回傳格式無法解析');
  }
  const json = JSON.parse(text.slice(start, end + 1));
  if (json.status === 'error') {
    const msg = json.errors?.map((e) => e.detailed_message || e.message).join('；') || 'Google Sheets 讀取錯誤';
    throw new Error(msg);
  }
  const table = json.table;
  if (!table || !Array.isArray(table.cols) || !Array.isArray(table.rows)) {
    throw new Error('Google Sheets 表格結構不完整');
  }

  let headers = table.cols.map((col, idx) => (col.label || '').trim() || `col_${idx}`);
  let dataRows = table.rows;

  const hasRealLabels = table.cols.some((col) => Boolean(col.label && col.label.trim()));
  const firstCellText = String(dataRows[0]?.c?.[0]?.v ?? dataRows[0]?.c?.[0]?.f ?? '').trim();
  const firstRowIsHeader = !hasRealLabels || firstCellText === '時間戳記';

  if (firstRowIsHeader && dataRows.length > 0) {
    const firstRow = dataRows[0]?.c || [];
    headers = firstRow.map((cell, idx) => String(cell?.v ?? cell?.f ?? '').trim() || headers[idx] || `col_${idx}`);
    dataRows = dataRows.slice(1);
  }

  return dataRows
    .map((row, rowIndex) => {
      const cells = row?.c || [];
      const record = { _rowIndex: rowIndex + 1 };
      let hasAnyValue = false;
      headers.forEach((rawHeader, colIdx) => {
        const cleanHeader = rawHeader.trim().replace(/^動物總類$/, '動物種類');
        const cell = cells[colIdx];
        let val = '';
        if (cell) {
          if (cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== '') {
            val = String(cell.f).trim();
          } else if (cell.v !== undefined && cell.v !== null) {
            val = cell.v;
          }
        }
        if (val !== '' && val !== null && val !== undefined) {
          hasAnyValue = true;
        }
        record[cleanHeader] = val;
      });
      return hasAnyValue ? record : null;
    })
    .filter(Boolean);
}

async function fetchSheetRecords(sheetConfig, { forceRefresh = false, ttlMs = 3 * 60 * 1000 } = {}) {
  const cacheKey = `sheet:${sheetConfig.key}`;
  if (!forceRefresh) {
    const mem = memoryCache.get(cacheKey);
    if (mem && Date.now() - mem.savedAt < ttlMs) {
      return mem.data;
    }
    const idb = await readIdbCache(cacheKey, ttlMs);
    if (idb) {
      memoryCache.set(cacheKey, { savedAt: Date.now(), data: idb });
      return idb;
    }
  }

  const res = await fetch(sheetConfig.gvizUrl, { cache: forceRefresh ? 'no-store' : 'default' });
  if (!res.ok) {
    throw new Error(`無法讀取「${sheetConfig.label}」資料（HTTP ${res.status}）`);
  }
  const text = await res.text();
  const rows = parseGvizResponse(text);

  memoryCache.set(cacheKey, { savedAt: Date.now(), data: rows });
  await writeIdbCache(cacheKey, rows);
  return rows;
}

function sanitizeImageUrl(url) {
  const s = String(url || '').trim();
  if (!s || !/^https?:\/\//i.test(s)) return '';
  // Normalize Google Drive sharing links to direct thumbnail view
  const driveFileMatch = s.match(/drive\.google\.com\/file\/d\/([^\/?#]+)/i);
  if (driveFileMatch) {
    return `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveFileMatch[1])}&sz=w1000`;
  }
  const driveOpenMatch = s.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([^&#]+)/i);
  if (driveOpenMatch) {
    return `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveOpenMatch[1])}&sz=w1000`;
  }
  return s;
}

function formatGvizDate(val) {
  if (!val) return '';
  const s = String(val).trim();
  const gvizMatch = s.match(/^Date\((\d+),(\d+),(\d+)/);
  if (gvizMatch) {
    const y = gvizMatch[1];
    const m = String(Number(gvizMatch[2]) + 1).padStart(2, '0');
    const d = String(Number(gvizMatch[3])).padStart(2, '0');
    return `${y}/${m}/${d}`;
  }
  return s;
}

// 1. 讀取「通報發現」（含聯絡方式，顯示在詳細頁）
export async function fetchFoundReports(options = {}) {
  const rows = await fetchSheetRecords(GOOGLE_SHEETS.foundReports, options);
  const items = rows.map((row, idx) => {
    const rawLocation = String(row['地點'] || '').trim();
    const coords = getReportCoords(row, rawLocation);
    const animalType = normalizeAnimalType(row['動物種類']);
    const city = extractCityFromTexts(row['縣市'], rawLocation);
    const dateStr = formatGvizDate(row['日期'] || row['時間戳記']);
    const timestamp = formatGvizDate(row['時間戳記']);
    return {
      id: `found-${idx + 1}`,
      source: 'found',
      sourceLabel: '民眾通報發現',
      name: `${city || '台灣'}${animalType === '貓' ? '浪貓' : animalType === '犬' ? '浪犬' : '動物'}通報 #${idx + 1}`,
      animalType,
      rawAnimalType: String(row['動物種類'] || '').trim(),
      date: dateStr,
      timestamp,
      city,
      location: rawLocation,
      features: String(row['特徵'] || '').trim(),
      photoUrl: sanitizeImageUrl(row['照片']),
      contact: String(row['聯絡方式'] || '').trim(),
      hasContact: Boolean(String(row['聯絡方式'] || '').trim()),
      // 有經緯度就用；沒有的話由 geocodeReportItems 依「縣市＋地點」查詢後補上
      ...coords,
    };
  });
  return geocodeReportItems(await localizeReportItems(items));
}

// 2. 讀取「刊登走失」（含聯絡方式，顯示在詳細頁）
export async function fetchLostReports(options = {}) {
  const rows = await fetchSheetRecords(GOOGLE_SHEETS.lostReports, options);
  const items = rows.map((row, idx) => {
    const rawLocation = String(row['地點'] || '').trim();
    const coords = getReportCoords(row, rawLocation);
    const animalType = normalizeAnimalType(row['動物種類']);
    const city = extractCityFromTexts(row['縣市'], rawLocation);
    const petName = String(row['名字'] || '').trim() || `走失毛孩 #${idx + 1}`;
    return {
      id: `lost-${idx + 1}`,
      source: 'lost',
      sourceLabel: '走失寵物協尋',
      name: petName,
      animalType,
      rawAnimalType: String(row['動物種類'] || '').trim(),
      date: formatGvizDate(row['日期'] || row['時間戳記']),
      timestamp: formatGvizDate(row['時間戳記']),
      city,
      location: rawLocation,
      features: String(row['特徵'] || '').trim(),
      photoUrl: sanitizeImageUrl(row['照片']),
      contact: String(row['聯絡方式'] || '').trim(),
      hasContact: Boolean(String(row['聯絡方式'] || '').trim()),
      // 有經緯度就用；沒有的話由 geocodeReportItems 依「縣市＋地點」查詢後補上
      ...coords,
    };
  });
  return geocodeReportItems(await localizeReportItems(items));
}

// 合併本站發現通報與走失協尋
export async function fetchCommunityReports(options = {}) {
  const [foundRes, lostRes] = await Promise.allSettled([
    fetchFoundReports(options),
    fetchLostReports(options),
  ]);

  const errors = [];
  const found =
    foundRes.status === 'fulfilled'
      ? foundRes.value
      : (errors.push(foundRes.reason?.message || '通報發現讀取失敗'), []);
  const lost =
    lostRes.status === 'fulfilled'
      ? lostRes.value
      : (errors.push(lostRes.reason?.message || '刊登走失讀取失敗'), []);

  if (foundRes.status === 'rejected' && lostRes.status === 'rejected') {
    throw new Error(errors.join('；'));
  }

  const combined = [...found, ...lost].sort((a, b) => {
    const da = Date.parse((a.date || a.timestamp || '').replace(/\//g, '-')) || 0;
    const db = Date.parse((b.date || b.timestamp || '').replace(/\//g, '-')) || 0;
    return db - da;
  });

  return {
    items: combined,
    found,
    lost,
    partialErrors: errors,
  };
}

// 3. 讀取「全台公立收容所」
export async function fetchShelters(options = {}) {
  const rows = await fetchSheetRecords(GOOGLE_SHEETS.shelters, { ttlMs: 15 * 60 * 1000, ...options });
  return rows.map((row, idx) => {
    const coords = extractValidCoordinates(row['Lon'], row['Lat']);
    const address = String(row['Address'] || '').trim();
    const shelterName = String(row['ShelterName'] || '').trim();
    return {
      id: String(row['ID'] || `shelter-${idx + 1}`).trim(),
      shelterName,
      city: extractCityFromTexts(row['CityName'], address, shelterName),
      address,
      phone: String(row['Phone'] || '').trim(),
      openTime: String(row['OpenTime'] || '').trim(),
      url: sanitizeImageUrl(row['Url']),
      lon: coords ? coords.lon : null,
      lat: coords ? coords.lat : null,
      seq: Number(row['Seq']) || idx + 1,
    };
  });
}

// 4. 讀取「全國收容公告」
export async function fetchGovernmentAnimals(options = {}) {
  const rows = await fetchSheetRecords(GOOGLE_SHEETS.governmentAnimals, { ttlMs: 15 * 60 * 1000, ...options });
  return rows
    .filter((row) => {
      const acceptNum = String(row['收容編號'] || '').trim();
      const shelterName = String(row['公告收容所'] || '').trim();
      if (!acceptNum) return false;
      if (shelterName === '測試收容所' || shelterName === '系統用') return false;
      return true;
    })
    .map((row) => {
      const acceptNum = String(row['收容編號'] || '').trim();
      const shelterName = String(row['公告收容所'] || '').trim();
      const shelterAddress = String(row['收容所地址'] || '').trim();
      const animalType = normalizeAnimalType(row['動物類別']);
      const adoptStatus = String(row['是否開放認領養'] || '').trim();
      const isOpenForAdoption =
        adoptStatus === '適合認養' ||
        adoptStatus === '開放認養' ||
        adoptStatus === '開放認領養' ||
        adoptStatus === '是';

      const city = extractCityFromTexts(shelterAddress, shelterName, row['來源行政區'], row['捕獲地址']);
      const daysRaw = row['入所天數'];
      const daysInShelter = daysRaw !== '' && daysRaw !== null && daysRaw !== undefined ? Number(daysRaw) : null;

      return {
        id: acceptNum,
        source: 'government',
        sourceLabel: '全國動物收容公告',
        acceptNum,
        shelterName: shelterName || '未標示收容所',
        hasOfficialShelterName: Boolean(shelterName),
        shelterCode: String(row['收容所代碼'] || '').trim(),
        shelterPhone: String(row['收容所電話'] || '').trim(),
        shelterAddress,
        city,
        animalType,
        rawAnimalType: String(row['動物類別'] || '').trim(),
        breed: String(row['品種/物種'] || '').trim() || '混種',
        sex: String(row['動物性別'] || '').trim() || '未知',
        color: String(row['毛色'] || '').trim() || '未詳',
        neutered: String(row['是否絕育'] || '').trim() || '未詳',
        intakeReason: String(row['進所原因'] || '').trim() || '未詳',
        captureAddress: String(row['捕獲地址'] || '').trim(),
        district: String(row['來源行政區'] || '').trim(),
        intakeDate: formatGvizDate(row['入所日期']),
        openDate: formatGvizDate(row['開放日期']),
        daysInShelter: daysInShelter !== null && Number.isFinite(daysInShelter) ? daysInShelter : null,
        adoptStatus: adoptStatus || '未標示',
        isOpenForAdoption,
        animalName: String(row['AnimalName'] || '').trim(),
        description: String(row['描述'] || '').trim(),
        photoUrl: sanitizeImageUrl(row['照片網址']),
        detailUrl: sanitizeImageUrl(row['詳細頁網址']),
      };
    });
}

// 僅取得開放認養動物（待領養頁專用）
export async function fetchOpenAdoptAnimals(options = {}) {
  const all = await fetchGovernmentAnimals(options);
  return all.filter((a) => a.isOpenForAdoption);
}

// 5. 新文易數 API (tag.observe.tw) 讀取動保新聞
export async function fetchAnimalNews({ forceRefresh = false } = {}) {
  const cacheKey = 'news:animal_welfare';
  const ttlMs = 10 * 60 * 1000;

  if (!forceRefresh) {
    const mem = memoryCache.get(cacheKey);
    if (mem && Date.now() - mem.savedAt < ttlMs) {
      return mem.data;
    }
  }

  const results = await Promise.allSettled(
    NEWS_API_CONFIG.endpoints.map(async (url) => {
      const res = await fetch(url, { cache: forceRefresh ? 'no-store' : 'default' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return res.json();
    })
  );

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  if (fulfilled.length === 0) {
    throw new Error('新文易數 API 目前無法連線或超過請求限制，請稍後重試。');
  }

  const seenUrls = new Set();
  const articles = [];

  for (const r of fulfilled) {
    const list = Array.isArray(r.value?.articles) ? r.value.articles : [];
    for (const item of list) {
      const key = item.url || String(item.id);
      if (!key || seenUrls.has(key)) continue;
      seenUrls.add(key);

      articles.push({
        id: item.id,
        title: String(item.title || '').trim(),
        summary: String(item.description || item.summary || '').trim(),
        url: String(item.url || '').trim(),
        image: sanitizeImageUrl(item.image),
        mediaTitle: String(item.mediaTitle || item.media || '台灣新聞媒體').trim(),
        publishedAt: item.publishedAt || '',
        tags: Array.isArray(item.tags) ? item.tags : [],
      });
    }
  }

  articles.sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));

  memoryCache.set(cacheKey, { savedAt: Date.now(), data: articles });
  return articles;
}

// 6. Google Forms formResponse 提交
export async function submitGoogleForm(formType, payload) {
  const formConfig = GOOGLE_FORMS[formType];
  if (!formConfig) {
    throw new Error('未知的表單類型');
  }

  const body = new URLSearchParams();
  Object.entries(formConfig.fields).forEach(([key, entryId]) => {
    const val = payload[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      body.append(entryId, String(val).trim());
    }
  });

  await fetch(formConfig.actionUrl, {
    method: 'POST',
    mode: 'no-cors',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: body.toString(),
  });

  return {
    ok: true,
    submittedAt: new Date().toISOString(),
  };
}
