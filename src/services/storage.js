// localStorage 存取層：統一管理三個 key，並防止資料損壞或格式錯誤造成整個 App 崩潰
import { generateId } from '../utils/id.js';
import { SAMPLE_WORDS } from '../data/sampleWords.js';

export const STORAGE_KEYS = {
  WORDS: 'vocabulary_words',
  REVIEW: 'vocabulary_review',
  SETTINGS: 'vocabulary_settings',
};

/** 單字或錯題清單儲存後觸發，供跨裝置同步使用 */
export const CHANGE_EVENT = 'vocabulary-change';

/** 安全讀取 localStorage 中的 JSON 資料，格式錯誤或損壞時回傳 fallback */
function safeReadJSON(key, fallback) {
  const raw = localStorage.getItem(key);
  if (raw === null) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed;
  } catch (err) {
    console.warn(`localStorage[${key}] 資料損壞，已還原為預設值`, err);
    return fallback;
  }
}

function safeWriteJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`寫入 localStorage[${key}] 失敗`, err);
  }
}

export function isValidWord(word) {
  return (
    word &&
    typeof word === 'object' &&
    typeof word.id === 'string' &&
    typeof word.english === 'string' &&
    typeof word.chinese === 'string'
  );
}

function buildSeedWords() {
  return SAMPLE_WORDS.map((w) => ({
    id: generateId(),
    english: w.english,
    chinese: w.chinese,
    example: w.example || '',
    familiar: false,
    wrongCount: 0,
    createdAt: Date.now(),
  }));
}

/** 讀取所有單字；第一次使用（尚無任何資料）時自動帶入示範單字 */
export function loadWords() {
  const raw = localStorage.getItem(STORAGE_KEYS.WORDS);
  if (raw === null) {
    const seeded = buildSeedWords();
    safeWriteJSON(STORAGE_KEYS.WORDS, seeded);
    return seeded;
  }
  const data = safeReadJSON(STORAGE_KEYS.WORDS, []);
  if (!Array.isArray(data)) return [];
  return data.filter(isValidWord).map((w) => ({
    id: w.id,
    english: w.english,
    chinese: w.chinese,
    example: typeof w.example === 'string' ? w.example : '',
    familiar: Boolean(w.familiar),
    wrongCount: Number.isFinite(w.wrongCount) ? w.wrongCount : 0,
    createdAt: Number.isFinite(w.createdAt) ? w.createdAt : Date.now(),
  }));
}

export function saveWords(words) {
  safeWriteJSON(STORAGE_KEYS.WORDS, Array.isArray(words) ? words : []);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** 讀取錯題複習清單（儲存單字 id 陣列） */
export function loadReviewIds() {
  const data = safeReadJSON(STORAGE_KEYS.REVIEW, []);
  if (!Array.isArray(data)) return [];
  return data.filter((id) => typeof id === 'string');
}

export function saveReviewIds(ids) {
  safeWriteJSON(STORAGE_KEYS.REVIEW, Array.isArray(ids) ? [...new Set(ids)] : []);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

const DEFAULT_SETTINGS = {
  quizMode: 'cn2en', // cn2en: 看中文選英文, en2cn: 看英文選中文
  quizCount: 10, // 5 | 10 | 20 | 'all'
};

/** 讀取設定；缺少的欄位會補上預設值 */
export function loadSettings() {
  const data = safeReadJSON(STORAGE_KEYS.SETTINGS, {});
  const settings = data && typeof data === 'object' ? data : {};
  return { ...DEFAULT_SETTINGS, ...settings };
}

export function saveSettings(settings) {
  const current = loadSettings();
  safeWriteJSON(STORAGE_KEYS.SETTINGS, { ...current, ...settings });
}
