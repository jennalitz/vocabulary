// 跨裝置同步：把單字與學習紀錄存到使用者自己的 GitHub 私人 Gist
import { generateId } from '../utils/id.js';
import { SAMPLE_WORDS } from '../data/sampleWords.js';
import {
  CHANGE_EVENT,
  STORAGE_KEYS,
  loadWords,
  saveWords,
  loadReviewIds,
  saveReviewIds,
} from './storage.js';
import { mergeWords, wordKey } from './syncMerge.js';

const API = 'https://api.github.com/gists';
const FILE_NAME = 'vocabulary-app-sync.json';
const DOC_TYPE = 'vocabulary-sync';
const CONFIG_KEY = 'vocabulary_sync'; // { token, gistId, rev, base, lastSyncedAt }
const CHANGE_DELAY = 1500;
const POLL_INTERVAL = 60000;

export const SYNC_STATUS_EVENT = 'vocabulary-sync-status';

let hooks = { canApply: () => false, onApplied: () => {} };
let status = { state: 'idle', message: '' }; // idle | syncing | error
let running = null;
let rerun = false;
let applying = false;
let timer = null;

// ---------- 設定與狀態 ----------

function loadConfig() {
  try {
    const config = JSON.parse(localStorage.getItem(CONFIG_KEY));
    return config && typeof config.token === 'string' ? config : null;
  } catch {
    return null;
  }
}

function saveConfig(config) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

export const isSyncEnabled = () => loadConfig() !== null;

export function getSyncStatus() {
  return { ...status, enabled: isSyncEnabled(), lastSyncedAt: loadConfig()?.lastSyncedAt || null };
}

function setStatus(state, message = '') {
  status = { state, message };
  window.dispatchEvent(new Event(SYNC_STATUS_EVENT));
}

// ---------- GitHub API ----------

class SyncError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

async function request(url, token, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
  } catch {
    throw new SyncError('目前無法連線，連上網路後會自動重試。', 'network');
  }
  if (response.ok) return response;
  if (response.status === 401) throw new SyncError('權杖無效或已過期，請中斷同步後貼上新的權杖。', 401);
  if (response.status === 403 || response.status === 429) {
    throw new SyncError('GitHub 拒絕存取，請確認權杖有 gist 權限，或稍後再試。', response.status);
  }
  if (response.status === 404) throw new SyncError('找不到同步資料，或權杖沒有 gist 權限。', 404);
  throw new SyncError(`GitHub 回應錯誤（${response.status}），稍後會自動重試。`, response.status);
}

const send = (url, token, method, body) =>
  request(url, token, { method, body: JSON.stringify(body) }).then((r) => r.json());

const encode = (rev, words) => ({
  [FILE_NAME]: { content: JSON.stringify({ type: DOC_TYPE, version: 1, rev, words }, null, 1) },
});

function cleanWord(w) {
  return {
    english: w.english.trim(),
    chinese: w.chinese,
    example: typeof w.example === 'string' ? w.example : '',
    familiar: Boolean(w.familiar),
    wrongCount: Number.isFinite(w.wrongCount) ? w.wrongCount : 0,
    createdAt: Number.isFinite(w.createdAt) ? w.createdAt : Date.now(),
    review: Boolean(w.review),
  };
}

/** 讀取雲端內容；格式不對時一律報錯，避免把損壞的檔案誤當成「全部刪除」 */
async function readGist(token, path) {
  const gist = await (await request(`${API}/${path}`, token)).json();
  const file = gist.files?.[FILE_NAME];
  let doc = null;
  try {
    const content = file.truncated ? await (await request(file.raw_url)).text() : file.content;
    doc = JSON.parse(content);
  } catch (err) {
    if (err instanceof SyncError) throw err;
  }
  const valid =
    doc?.type === DOC_TYPE &&
    Array.isArray(doc.words) &&
    doc.words.every((w) => typeof w?.english === 'string' && w.english.trim() && typeof w.chinese === 'string');
  if (!valid) throw new SyncError('雲端同步資料格式不正確，已停止同步，本機單字沒有變動。', 'format');
  return {
    rev: Number.isFinite(doc.rev) ? doc.rev : 0,
    words: doc.words.map(cleanWord),
    version: gist.history?.[0]?.version,
  };
}

async function findGist(token) {
  let found = null;
  for (let page = 1; ; page += 1) {
    const list = await (await request(`${API}?per_page=100&page=${page}`, token)).json();
    // 清單由新到舊，取最早建立的一份，讓所有裝置選到同一個
    for (const gist of list) {
      if (gist.files?.[FILE_NAME] && (!found || gist.created_at < found.created_at)) found = gist;
    }
    if (list.length < 100) return found?.id || null;
  }
}

/**
 * 上傳內容。若讀取後、寫入前有另一台裝置先寫入，從歷史版本取回對方的內容合併後再寫一次。
 */
async function pushWords(token, gistId, remote, words) {
  let before = remote;
  let merged = words;
  let { rev } = remote;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    rev += 1;
    const saved = await send(`${API}/${gistId}`, token, 'PATCH', { files: encode(rev, merged) });
    const [current, previous] = saved.history || [];
    if (!previous || !before.version || previous.version === before.version) return { rev, words: merged };
    const missed = await readGist(token, `${gistId}/${previous.version}`);
    merged = mergeWords(before.words, merged, missed.words);
    rev = Math.max(rev, missed.rev);
    before = { ...missed, version: current.version };
  }
  throw new SyncError('其他裝置正在同步，稍後會自動重試。', 'busy');
}

// ---------- 本機資料 ----------

function readLocal() {
  const reviewIds = new Set(loadReviewIds());
  return loadWords().map((w) => cleanWord({ ...w, review: reviewIds.has(w.id) }));
}

/** 本機單字遺失或損壞時不能當成「使用者全部刪除」 */
function isLocalIntact() {
  try {
    return Array.isArray(JSON.parse(localStorage.getItem(STORAGE_KEYS.WORDS)));
  } catch {
    return false;
  }
}

function writeLocal(words) {
  const ids = new Map(loadWords().map((w) => [wordKey(w), w.id]));
  const withIds = words.map((w) => ({ ...w, id: ids.get(wordKey(w)) || generateId() }));
  applying = true;
  try {
    saveWords(withIds.map(({ review, ...word }) => word));
    saveReviewIds(withIds.filter((w) => w.review).map((w) => w.id));
  } finally {
    applying = false;
  }
  if (JSON.stringify(readLocal()) !== JSON.stringify(words)) {
    throw new SyncError('這台裝置的儲存空間不足，無法存下同步的單字。', 'storage');
  }
}

/** 第一次同步時，未動過的示範單字不必帶進既有的單字庫 */
function withoutUntouchedSamples(local, remote) {
  const remoteKeys = new Set(remote.map(wordKey));
  return local.filter(
    (w) =>
      remoteKeys.has(wordKey(w)) ||
      w.familiar ||
      w.wrongCount ||
      w.review ||
      !SAMPLE_WORDS.some((s) => s.english === w.english && s.chinese === w.chinese && (s.example || '') === w.example)
  );
}

// ---------- 同步流程 ----------

async function runSync(force) {
  const config = loadConfig();
  if (!config) return;
  const { token } = config;
  let { gistId } = config;
  let remote = null;

  if (!gistId) gistId = await findGist(token);
  if (gistId) {
    try {
      remote = await readGist(token, gistId);
    } catch (err) {
      if (err.code !== 404 || !config.gistId) throw err;
      // 記錄的 Gist 已被刪除：改找其他裝置重建的，沒有就重新建立
      gistId = await findGist(token);
      if (gistId) remote = await readGist(token, gistId);
    }
  }
  const sameGist = gistId && gistId === config.gistId;
  // GitHub 偶爾會回傳稍舊的內容，不能據此判斷單字被刪除
  if (sameGist && remote.rev < config.rev) throw new SyncError('雲端資料更新中，稍後會自動重試。', 'stale');

  const base = sameGist && isLocalIntact() ? config.base : null;
  const local = readLocal();
  let pushed;
  if (!remote) {
    const created = await send(API, token, 'POST', {
      description: '背單字 App 同步資料（請勿手動修改）',
      public: false,
      files: encode(1, local),
    });
    gistId = created.id;
    pushed = { rev: 1, words: local };
  } else {
    const mine = base || !remote.words.length ? local : withoutUntouchedSamples(local, remote.words);
    const merged = mergeWords(base, mine, remote.words);
    pushed =
      JSON.stringify(merged) === JSON.stringify(remote.words)
        ? remote
        : await pushWords(token, gistId, remote, merged);
  }

  // 等待網路期間使用者可能已中斷同步
  if (loadConfig()?.token !== token) return;

  const latest = readLocal();
  const next = mergeWords(local, latest, pushed.words);
  const changed = JSON.stringify(next) !== JSON.stringify(latest);
  const canWrite = !changed || hooks.canApply(force);
  if (changed && canWrite) writeLocal(next);
  // 畫面操作中不覆寫本機資料，只記下已上傳到哪裡，之後再套用
  saveConfig({
    token,
    gistId,
    rev: pushed.rev,
    base: canWrite ? pushed.words : local,
    lastSyncedAt: Date.now(),
  });
  if (JSON.stringify(latest) !== JSON.stringify(local)) rerun = true;
  if (changed && canWrite) hooks.onApplied();
}

/** 立即同步；同時間只會有一個同步在執行 */
export function syncNow({ force = false } = {}) {
  if (!isSyncEnabled()) return Promise.resolve();
  if (running) {
    rerun = true;
    return running;
  }
  clearTimeout(timer);
  setStatus('syncing');
  // 同一瀏覽器開多個分頁時，用 Web Locks 避免同時同步
  const work = () => runSync(force);
  running = (navigator.locks ? navigator.locks.request('vocabulary-sync', work) : work())
    .then(
      () => setStatus('idle'),
      (err) => {
        if (!(err instanceof SyncError)) console.error('同步失敗', err);
        setStatus('error', err instanceof SyncError ? err.message : '同步失敗，稍後會自動重試。');
      }
    )
    .finally(() => {
      running = null;
      if (rerun) {
        rerun = false;
        scheduleSync();
      }
    });
  return running;
}

function scheduleSync() {
  clearTimeout(timer);
  timer = setTimeout(syncNow, CHANGE_DELAY);
}

/** 連接 GitHub；失敗時不保留權杖 */
export async function connectSync(token) {
  saveConfig({ token: token.trim(), gistId: null, rev: 0, base: null, lastSyncedAt: null });
  await syncNow({ force: true });
  if (!loadConfig()?.gistId) {
    const { message } = status;
    disconnectSync();
    throw new Error(message || '連接失敗，請再試一次。');
  }
}

/** 中斷同步：只移除這台裝置的權杖，不刪除任何單字 */
export function disconnectSync() {
  localStorage.removeItem(CONFIG_KEY);
  setStatus('idle');
}

/**
 * 啟用自動同步
 * @param {{canApply: (force: boolean) => boolean, onApplied: () => void}} options
 *   canApply：目前畫面能否安全換成新資料；onApplied：本機資料更新後重新整理畫面
 */
export function initSync(options) {
  hooks = options;
  window.addEventListener(CHANGE_EVENT, () => {
    if (!applying) scheduleSync();
  });
  window.addEventListener('online', () => syncNow());
  document.addEventListener('visibilitychange', () => syncNow());
  setInterval(() => {
    if (document.visibilityState === 'visible') syncNow();
  }, POLL_INTERVAL);
  syncNow();
}
