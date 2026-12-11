// 中英文介面切換
// 做法：頁面維持中文原稿；切到英文時，依字典把整頁文字（含之後動態產生的內容）替換成英文。
// 使用者資料（地址、特徵描述、新聞標題等）沒有對應字典，會維持原文。
import { EN_DICT, EN_PATTERNS } from './i18n-en.js';

const LANG_STORAGE_KEY = 'strayhome-lang';
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE']);
const CJK = /[㐀-鿿]/;

export function getLang() {
  try {
    return localStorage.getItem(LANG_STORAGE_KEY) === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

export function setLang(lang) {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang === 'en' ? 'en' : 'zh');
  } catch {
    // Ignore storage errors
  }
  // 重新載入讓所有頁面內容、圖表與地圖以新語言重新產生
  location.reload();
}

export function toggleLang() {
  setLang(getLang() === 'en' ? 'zh' : 'en');
}

const currentLang = getLang();
export const isEnglish = currentLang === 'en';

function translateCore(core) {
  if (Object.prototype.hasOwnProperty.call(EN_DICT, core)) return EN_DICT[core];
  for (const [re, rep] of EN_PATTERNS) {
    const m = core.match(re);
    if (m) return typeof rep === 'function' ? rep(m, t) : core.replace(re, rep);
  }
  return null;
}

// 翻譯單一字串（找不到對應時回傳原文）。中文模式下原樣回傳。
export function t(str) {
  if (!isEnglish || typeof str !== 'string' || !CJK.test(str)) return str;
  const lead = str.match(/^\s*/)[0];
  const trail = str.match(/\s*$/)[0];
  const core = str.trim().replace(/\s+/g, ' ');
  const out = translateCore(core);
  return out === null ? str : lead + out + trail;
}

// AI 回覆等標了 data-no-i18n 的區塊不做字典翻譯
function inNoTranslateZone(node) {
  const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  return Boolean(el?.closest?.('[data-no-i18n]'));
}

function translateTextNode(node) {
  if (inNoTranslateZone(node)) return;
  const value = node.nodeValue;
  if (!value || !CJK.test(value)) return;
  const next = t(value);
  if (next !== value) node.nodeValue = next;
}

function translateElementAttrs(el) {
  for (const attr of TRANSLATABLE_ATTRS) {
    const v = el.getAttribute?.(attr);
    if (v && CJK.test(v)) {
      const next = t(v);
      if (next !== v) el.setAttribute(attr, next);
    }
  }
}

function translateTree(root) {
  if (!root) return;
  if (root.nodeType === Node.TEXT_NODE) {
    if (!SKIP_TAGS.has(root.parentNode?.nodeName)) translateTextNode(root);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  translateElementAttrs(root);
  if (SKIP_TAGS.has(root.nodeName)) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode(n) {
      if (n.nodeType === Node.ELEMENT_NODE && SKIP_TAGS.has(n.nodeName)) {
        translateElementAttrs(n); // 例如 textarea 的 placeholder 仍要翻譯
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let n = walker.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) translateTextNode(n);
    else translateElementAttrs(n);
    n = walker.nextNode();
  }
}

let observer = null;

function handleMutations(mutations) {
  observer.disconnect();
  for (const m of mutations) {
    if (m.type === 'childList') m.addedNodes.forEach(translateTree);
    else if (m.type === 'characterData') translateTextNode(m.target);
    else if (m.type === 'attributes') translateElementAttrs(m.target);
  }
  observe();
}

function observe() {
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: TRANSLATABLE_ATTRS,
  });
}

function startTranslation() {
  document.documentElement.lang = 'en';
  translateTree(document.head.querySelector('title'));
  translateTree(document.body);
  observer = new MutationObserver(handleMutations);
  observe();
  document.documentElement.classList.remove('i18n-pending');
}

if (isEnglish) {
  startTranslation();
} else {
  document.documentElement.classList.remove('i18n-pending');
}
