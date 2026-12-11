// AI 智慧問答（浮動聊天視窗）
// 做法：瀏覽器直接呼叫 Google Gemini API。網站不放任何金鑰，由使用者自己貼上 Gemini API 金鑰，
// 金鑰只存在使用者自己的瀏覽器 localStorage，不會傳到本站或其他地方（只送到 generativelanguage.googleapis.com）。
// 不需要任何套件，用 fetch 串流（SSE）接收回覆，一邊產生一邊顯示。
import { SITE_CONFIG } from './config.js';
import { fetchShelters } from './data.js';
import { escapeHtml, initIcons } from './theme.js';
import { isEnglish, t } from './i18n.js';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
// 依序嘗試的模型：flash 系列速度快、有免費額度。實際使用哪個由金鑰可用的模型清單決定。
const MODEL_CANDIDATES = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash'];
const KEY_STORAGE = 'strayhome-gemini-key';
const HISTORY_STORAGE = 'strayhome-ai-history';
const MAX_HISTORY_MESSAGES = 20; // 只帶最近 20 則對話，避免越聊越貴

const SUGGESTIONS = ['路上撿到狗狗該怎麼辦？', '我的貓走失了，要怎麼找？', '領養前要準備什麼？', '台北市的收容所在哪裡？'];

const SITE_GUIDE = `
本站頁面（回答時可用 Markdown 連結，例如 [通報發現](report-found.html)）：
- index.html 首頁：最新通報、《十二夜》紀錄片
- map.html 探索地圖：通報、走失、收容所位置
- report-found.html 通報路上發現的浪浪（填 Google 表單）
- report-lost.html 刊登走失寵物（填 Google 表單）
- reports.html 民眾通報與走失列表
- poster.html 走失協尋 QR Code 海報（從走失詳細頁進入）
- adopt.html 政府開放認養的動物
- adopt-guide.html 領養小幫手：毛孩配對測驗、養寵物花費試算
- shelters.html 全台公立收容所列表與參訪路線規劃
- shelter.html 收容所詳細頁（含天氣）
- stats.html 政府收容統計；stats-reports.html 本站通報統計
- timeline.html 救援流程與零撲殺政策時間軸
- news.html 動保最新消息
- favorites.html 我的收藏

救援流程：1 現場安全評估並記錄時間地點特徵照片，可到本站通報 → 2 帶到動物醫院或請動保處掃晶片，比對走失協尋 → 3 入所收容，依《動物保護法》公告至少 7 天待認領 → 4 醫療檢疫、疫苗、絕育評估 → 5 民眾親臨收容所互動評估後領養。
走失協尋：黃金 72 小時內最關鍵；到本站刊登走失、製作協尋海報、聯絡附近收容所與動物醫院、到住家附近張貼。
本站不提供線上認養申請，領養須攜帶身分證件親臨公立收容所。民眾通報的聯絡方式會顯示在通報詳細頁。
`.trim();

let modelPromise = null;
let shelterTextPromise = null;
let history = loadHistory();
let busy = false;
let els = null;

function loadHistory() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(HISTORY_STORAGE) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveHistory() {
  try {
    sessionStorage.setItem(HISTORY_STORAGE, JSON.stringify(history.slice(-MAX_HISTORY_MESSAGES)));
  } catch {
    // Ignore storage errors
  }
}

function getKey() {
  try {
    return localStorage.getItem(KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

function setKey(value) {
  try {
    if (value) localStorage.setItem(KEY_STORAGE, value);
    else localStorage.removeItem(KEY_STORAGE);
  } catch {
    // Ignore storage errors
  }
}

class GeminiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function geminiFetch(path, apiKey, init = {}) {
  const res = await fetch(`${API_BASE}/${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey, ...(init.headers || {}) },
  });
  if (!res.ok) {
    let message = '';
    try {
      message = (await res.json())?.error?.message || '';
    } catch {
      // Ignore parse errors
    }
    throw new GeminiError(res.status, message);
  }
  return res;
}

// 查詢這把金鑰能用的模型，挑第一個候選模型；都沒有就挑任一個 flash 模型
function pickModel(apiKey) {
  if (!modelPromise) {
    modelPromise = geminiFetch('models?pageSize=200', apiKey)
      .then((res) => res.json())
      .then((data) => {
        const names = (data.models || [])
          .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
          .map((m) => String(m.name).replace(/^models\//, ''));
        return (
          MODEL_CANDIDATES.find((c) => names.includes(c)) ||
          names.find((n) => /^gemini-[\d.]+-flash$/.test(n)) ||
          names.find((n) => /flash/.test(n) && !/image|tts|audio|live|embedding/.test(n)) ||
          MODEL_CANDIDATES[1]
        );
      })
      .catch((err) => {
        modelPromise = null;
        throw err;
      });
  }
  return modelPromise;
}

// 讀取 SSE 串流，每收到一段文字就呼叫 onText；回傳結束原因
async function streamGemini(apiKey, model, body, onText) {
  const res = await geminiFetch(`models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, apiKey, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finishReason = '';
  let blockReason = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      let chunk;
      try {
        chunk = JSON.parse(line.slice(5).trim());
      } catch {
        continue;
      }
      if (chunk.promptFeedback?.blockReason) blockReason = chunk.promptFeedback.blockReason;
      const cand = chunk.candidates?.[0];
      if (cand?.finishReason) finishReason = cand.finishReason;
      for (const part of cand?.content?.parts || []) {
        if (part.text && !part.thought) onText(part.text);
      }
    }
  }
  return { finishReason, blockReason };
}

// 收容所資料當作 AI 的背景知識（讀取失敗就略過，不影響問答）
function getShelterText() {
  if (!shelterTextPromise) {
    shelterTextPromise = fetchShelters()
      .then((list) =>
        list
          .map((s) => [s.shelterName, s.city, s.address, s.phone && `電話 ${s.phone}`, s.openTime && `開放 ${s.openTime}`].filter(Boolean).join('｜'))
          .join('\n')
      )
      .catch(() => '');
  }
  return shelterTextPromise;
}

async function buildSystem() {
  const shelters = await getShelterText();
  const base = [
    `你是「${SITE_CONFIG.brandName}」網站的 AI 小幫手。本站是${SITE_CONFIG.tagline}。`,
    '你的工作是回答民眾關於流浪動物通報、走失協尋、領養、收容所與動物保護的問題，並引導他們使用本站功能。',
    '回答要簡短、具體、親切，盡量用條列。使用者用什麼語言發問就用什麼語言回答；中文一律用繁體中文。',
    '遇到動物受傷、生命危險時，先提醒聯絡當地動保處或附近動物醫院。不知道或資料裡沒有的事，請直說並建議向收容所或動保處確認，不要編造電話、地址或開放時間。',
    '與動物、寵物、本站無關的問題，禮貌說明你只負責這些主題。',
    '',
    SITE_GUIDE,
    shelters ? `\n全台公立收容所資料（名稱｜縣市｜地址｜電話｜開放時間）：\n${shelters}` : '',
  ].join('\n');
  const pageInfo = `使用者目前在「${document.title}」頁面（${location.pathname.split('/').pop() || 'index.html'}），介面語言：${isEnglish ? '英文' : '中文'}。`;
  return `${base}\n\n${pageInfo}`;
}

// 把 AI 回覆轉成安全的 HTML：先跳脫，再處理粗體、連結、換行
function formatReply(text) {
  let html = escapeHtml(text);
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
    const ok = /^[a-z0-9-]+\.html(?:[?#][^"'<>]*)?$/i.test(url) || /^https:\/\/[^"'<>]+$/i.test(url);
    if (!ok) return label;
    const external = url.startsWith('https://');
    return `<a href="${url}" class="link link-primary"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
  });
  html = html.replace(/^#{1,6}\s*(.+)$/gm, '<strong>$1</strong>');
  html = html.replace(/^\s*[-*]\s+/gm, '• ');
  return html.replace(/\n/g, '<br>');
}

function bubble(role, html) {
  const wrap = document.createElement('div');
  wrap.className = `chat ${role === 'user' ? 'chat-end' : 'chat-start'}`;
  const inner = document.createElement('div');
  inner.className = `chat-bubble text-sm leading-relaxed ${role === 'user' ? 'chat-bubble-primary' : 'bg-base-200 text-base-content'}`;
  inner.setAttribute('data-no-i18n', '');
  inner.innerHTML = html;
  wrap.appendChild(inner);
  els.messages.appendChild(wrap);
  els.messages.scrollTop = els.messages.scrollHeight;
  return inner;
}

function renderHistory() {
  els.messages.innerHTML = '';
  if (history.length === 0) {
    bubble('assistant', escapeHtml(t('你好！我是浪浪回家的 AI 小幫手，可以問我通報、走失協尋、領養或收容所的問題。')));
  }
  for (const m of history) bubble(m.role, m.role === 'user' ? escapeHtml(m.content) : formatReply(m.content));
  els.suggestions.classList.toggle('hidden', history.length > 0);
}

function renderKeyState() {
  const hasKey = Boolean(getKey());
  els.keyForm.classList.toggle('hidden', hasKey);
  els.chatArea.classList.toggle('hidden', !hasKey);
  els.clearKey.classList.toggle('hidden', !hasKey);
  if (hasKey) setTimeout(() => els.input.focus(), 50);
  else setTimeout(() => els.keyInput.focus(), 50);
}

function isKeyError(err) {
  return err instanceof GeminiError && (err.status === 401 || (err.status === 400 && /api key/i.test(err.message)));
}

function errorMessage(err) {
  if (isKeyError(err)) return '金鑰無效或已失效，請重新輸入。';
  if (!(err instanceof GeminiError)) return '連不上 AI 服務，請確認網路連線。';
  if (err.status === 403) return '這把金鑰沒有使用 Gemini API 的權限，請到 Google AI Studio 確認。';
  if (err.status === 429) return '請求太頻繁或免費額度已用完，請稍後再試。';
  if (err.status === 404) return '找不到可用的 Gemini 模型，請稍後再試。';
  return `AI 服務發生錯誤（${err.status}），請稍後再試。`;
}

async function ask(question) {
  const text = question.trim();
  if (!text || busy) return;
  const apiKey = getKey();
  if (!apiKey) {
    renderKeyState();
    return;
  }

  busy = true;
  els.send.disabled = true;
  els.input.value = '';
  els.suggestions.classList.add('hidden');
  history.push({ role: 'user', content: text });
  bubble('user', escapeHtml(text));
  const out = bubble('assistant', '<span class="loading loading-dots loading-sm"></span>');

  try {
    const model = await pickModel(apiKey);
    const contents = history.slice(-MAX_HISTORY_MESSAGES).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    let reply = '';
    const { finishReason, blockReason } = await streamGemini(
      apiKey,
      model,
      {
        systemInstruction: { parts: [{ text: await buildSystem() }] },
        contents,
        generationConfig: { maxOutputTokens: 8000, temperature: 0.4 },
      },
      (delta) => {
        reply += delta;
        out.innerHTML = formatReply(reply);
        els.messages.scrollTop = els.messages.scrollHeight;
      }
    );

    if (blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(finishReason)) {
      reply = '抱歉，這個問題我無法回答。可以換個方式問，或詢問流浪動物相關的問題。';
    } else if (finishReason === 'MAX_TOKENS') {
      reply += '\n\n（回覆過長被截斷）';
    }
    if (!reply.trim()) reply = '抱歉，我沒有產生回覆，請再問一次。';
    out.innerHTML = formatReply(reply);
    history.push({ role: 'assistant', content: reply });
    saveHistory();
  } catch (err) {
    history.pop(); // 失敗的問題不留在對話紀錄，避免下一次送出格式錯誤
    out.innerHTML = `<span class="text-error">${escapeHtml(t(errorMessage(err)))}</span>`;
    if (isKeyError(err)) {
      setKey('');
      modelPromise = null;
      setTimeout(renderKeyState, 1500);
    }
    console.error('[AI 問答]', err);
  } finally {
    busy = false;
    els.send.disabled = false;
    els.messages.scrollTop = els.messages.scrollHeight;
  }
}

function buildUi() {
  const root = document.createElement('div');
  root.id = 'ai-chat';
  root.innerHTML = `
    <button type="button" id="ai-chat-fab" class="ai-chat-fab btn btn-primary btn-circle btn-lg shadow-xl" aria-label="開啟 AI 智慧問答" title="AI 智慧問答" aria-expanded="false" aria-controls="ai-chat-panel">
      <i data-lucide="message-circle" class="w-6 h-6"></i>
    </button>
    <section id="ai-chat-panel" class="ai-chat-panel hidden card bg-base-100 border border-base-content/10 shadow-2xl" role="dialog" aria-label="AI 智慧問答">
      <header class="flex items-center justify-between gap-2 px-4 py-3 border-b border-base-content/10">
        <div class="flex items-center gap-2 min-w-0">
          <i data-lucide="sparkles" class="w-5 h-5 text-primary shrink-0"></i>
          <h2 class="font-semibold text-base-content truncate">AI 智慧問答</h2>
        </div>
        <div class="flex items-center gap-1">
          <button type="button" id="ai-chat-reset" class="btn btn-ghost btn-xs" title="清除對話">清除對話</button>
          <button type="button" id="ai-chat-clear-key" class="btn btn-ghost btn-xs" title="更換金鑰">更換金鑰</button>
          <button type="button" id="ai-chat-close" class="btn btn-ghost btn-sm btn-square" aria-label="關閉"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
      </header>

      <form id="ai-chat-key-form" class="hidden p-4 space-y-3 overflow-y-auto">
        <p class="text-sm text-base-content/80 leading-relaxed">AI 問答使用 Google 的 Gemini 模型。請貼上你自己的 Gemini API 金鑰後開始使用。</p>
        <input id="ai-chat-key-input" type="password" autocomplete="off" spellcheck="false" class="input input-bordered w-full" placeholder="AIza..." required />
        <button type="submit" class="btn btn-primary w-full">儲存並開始</button>
        <ul class="text-xs text-base-content/60 space-y-1 leading-relaxed list-disc pl-4">
          <li>金鑰只會存在這台裝置的瀏覽器，不會傳給本站，只用來直接連線 Google Gemini。</li>
          <li>使用額度算在金鑰所屬的 Google 帳戶。請勿在公用電腦上儲存金鑰。</li>
          <li>金鑰可到 <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" class="link link-primary">Google AI Studio</a> 免費申請。</li>
        </ul>
      </form>

      <div id="ai-chat-area" class="hidden flex flex-col min-h-0 flex-1">
        <div id="ai-chat-messages" class="flex-1 min-h-0 overflow-y-auto px-3 py-3" aria-live="polite"></div>
        <div id="ai-chat-suggestions" class="px-3 pb-2 flex flex-wrap gap-1.5"></div>
        <form id="ai-chat-form" class="flex items-end gap-2 p-3 border-t border-base-content/10">
          <textarea id="ai-chat-input" rows="1" class="textarea textarea-bordered flex-1 min-h-10 max-h-28 resize-none text-sm" placeholder="輸入你的問題…" aria-label="輸入你的問題"></textarea>
          <button type="submit" id="ai-chat-send" class="btn btn-primary btn-square" aria-label="送出"><i data-lucide="send" class="w-4 h-4"></i></button>
        </form>
        <p class="text-[11px] text-base-content/50 px-3 pb-2 -mt-1">AI 回答僅供參考，實際規定請以收容所及動保處公告為準。</p>
      </div>
    </section>
  `;
  document.body.appendChild(root);

  els = {
    fab: root.querySelector('#ai-chat-fab'),
    panel: root.querySelector('#ai-chat-panel'),
    close: root.querySelector('#ai-chat-close'),
    reset: root.querySelector('#ai-chat-reset'),
    clearKey: root.querySelector('#ai-chat-clear-key'),
    keyForm: root.querySelector('#ai-chat-key-form'),
    keyInput: root.querySelector('#ai-chat-key-input'),
    chatArea: root.querySelector('#ai-chat-area'),
    messages: root.querySelector('#ai-chat-messages'),
    suggestions: root.querySelector('#ai-chat-suggestions'),
    form: root.querySelector('#ai-chat-form'),
    input: root.querySelector('#ai-chat-input'),
    send: root.querySelector('#ai-chat-send'),
  };

  for (const q of SUGGESTIONS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'btn btn-xs btn-outline btn-primary font-normal';
    chip.textContent = q;
    chip.addEventListener('click', () => ask(chip.textContent));
    els.suggestions.appendChild(chip);
  }

  const setOpen = (open) => {
    els.panel.classList.toggle('hidden', !open);
    els.fab.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('ai-chat-open', open);
    if (open) {
      renderKeyState();
      renderHistory();
      getShelterText(); // 先在背景載入收容所資料
    }
  };

  els.fab.addEventListener('click', () => setOpen(els.panel.classList.contains('hidden')));
  els.close.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.panel.classList.contains('hidden')) setOpen(false);
  });

  els.keyForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const value = els.keyInput.value.trim();
    if (!value) return;
    setKey(value);
    els.keyInput.value = '';
    modelPromise = null;
    renderKeyState();
  });

  els.clearKey.addEventListener('click', () => {
    setKey('');
    modelPromise = null;
    renderKeyState();
  });

  els.reset.addEventListener('click', () => {
    if (busy) return;
    history = [];
    saveHistory();
    renderHistory();
  });

  els.form.addEventListener('submit', (e) => {
    e.preventDefault();
    ask(els.input.value);
  });
  els.input.addEventListener('keydown', (e) => {
    // Enter 送出、Shift+Enter 換行（中文輸入法選字中不送出）
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      ask(els.input.value);
    }
  });
  els.input.addEventListener('input', () => {
    els.input.style.height = 'auto';
    els.input.style.height = `${Math.min(els.input.scrollHeight, 112)}px`;
  });

  initIcons();
}

export function initAiChat() {
  if (document.getElementById('ai-chat')) return;
  // 協尋海報頁是要列印的版面，不放聊天按鈕
  if (document.querySelector('.poster-sheet') || /poster\.html$/.test(location.pathname)) return;
  buildUi();
}
