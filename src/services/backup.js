// 備份與還原：將單字、錯題與設定存成 JSON 檔，用來在電腦與手機之間搬移資料（不包含 API 金鑰）
import { generateId } from '../utils/id.js';
import {
  isValidWord,
  loadWords,
  saveWords,
  loadReviewIds,
  saveReviewIds,
  loadSettings,
} from './storage.js';

const BACKUP_TYPE = 'vocabulary-backup';

export function createBackup() {
  return JSON.stringify(
    {
      type: BACKUP_TYPE,
      version: 1,
      exportedAt: new Date().toISOString(),
      words: loadWords(),
      reviewIds: loadReviewIds(),
      settings: loadSettings(),
    },
    null,
    2
  );
}

export function downloadBackup() {
  const url = URL.createObjectURL(new Blob([createBackup()], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `vocabulary-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * 將備份「合併」到目前裝置：不刪除任何現有單字；英文相同（不分大小寫）視為同一筆，
 * 保留現有中文與例句，只合併學習紀錄。
 * @returns {{added: number, merged: number}}
 */
export function restoreBackup(jsonText) {
  let backup;
  try {
    backup = JSON.parse(jsonText);
  } catch {
    throw new Error('這不是有效的備份檔。');
  }
  if (!backup || backup.type !== BACKUP_TYPE || !Array.isArray(backup.words)) {
    throw new Error('這不是單字 App 的備份檔。');
  }

  const words = loadWords();
  const byEnglish = new Map(words.map((w) => [w.english.trim().toLowerCase(), w]));
  const usedIds = new Set(words.map((w) => w.id));
  const idMap = new Map(); // 備份中的 id → 目前裝置上的 id
  let added = 0;
  let merged = 0;

  for (const item of backup.words.filter(isValidWord)) {
    const key = item.english.trim().toLowerCase();
    if (!key || !item.chinese.trim()) continue;
    const wrongCount = Number.isFinite(item.wrongCount) ? item.wrongCount : 0;
    const existing = byEnglish.get(key);
    if (existing) {
      existing.familiar = existing.familiar || Boolean(item.familiar);
      existing.wrongCount = Math.max(existing.wrongCount, wrongCount);
      idMap.set(item.id, existing.id);
      merged += 1;
      continue;
    }
    const word = {
      id: usedIds.has(item.id) ? generateId() : item.id,
      english: item.english.trim(),
      chinese: item.chinese.trim(),
      example: typeof item.example === 'string' ? item.example : '',
      familiar: Boolean(item.familiar),
      wrongCount,
      createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
    };
    words.push(word);
    byEnglish.set(key, word);
    usedIds.add(word.id);
    idMap.set(item.id, word.id);
    added += 1;
  }

  const restoredReviewIds = (Array.isArray(backup.reviewIds) ? backup.reviewIds : [])
    .map((id) => idMap.get(id))
    .filter(Boolean);
  saveWords(words);
  saveReviewIds([...loadReviewIds(), ...restoredReviewIds]);
  return { added, merged };
}
