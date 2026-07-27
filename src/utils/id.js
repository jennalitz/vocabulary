// 產生唯一識別碼，優先使用瀏覽器原生 crypto.randomUUID
export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // 備援方案：時間戳記 + 亂數
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
