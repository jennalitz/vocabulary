// 跨裝置同步的合併規則（純函式，不碰網路與 localStorage）
// 以英文單字（不分大小寫）辨識同一筆資料，因為同一個單字在不同裝置上的 id 不同

export const wordKey = (word) => word.english.trim().toLowerCase();

const toMap = (words) => new Map(words.map((w) => [wordKey(w), w]));
const sameContent = (a, b) => a.chinese === b.chinese && a.example === b.example;

/** 三方合併單一欄位：本機改過就用本機，否則用雲端 */
const pick = (base, local, remote) => (local !== base ? local : remote);

/** 沒有共同版本時（第一次同步）合併同一個單字：內容以雲端為準，學習紀錄取聯集 */
function mergeWithoutBase(local, remote) {
  return {
    ...remote,
    example: remote.example || local.example,
    familiar: remote.familiar || local.familiar,
    wrongCount: Math.max(remote.wrongCount, local.wrongCount),
    review: remote.review || local.review,
  };
}

function mergeWithBase(base, local, remote) {
  return {
    english: pick(base.english, local.english, remote.english),
    chinese: pick(base.chinese, local.chinese, remote.chinese),
    example: pick(base.example, local.example, remote.example),
    familiar: pick(base.familiar, local.familiar, remote.familiar),
    // 兩台裝置各自答錯的次數要相加
    wrongCount: Math.max(0, local.wrongCount + remote.wrongCount - base.wrongCount),
    createdAt: remote.createdAt,
    review: pick(base.review, local.review, remote.review),
  };
}

/**
 * 三方合併
 * @param {Array|null} base 上次同步時本機的內容；null 代表沒有共同版本，此時不會刪除任何單字
 * @param {Array} local 本機目前的內容
 * @param {Array} remote 雲端目前的內容
 */
export function mergeWords(base, local, remote) {
  const baseMap = toMap(base || []);
  const localMap = toMap(local);
  const remoteMap = toMap(remote);
  const result = [];

  for (const key of new Set([...remoteMap.keys(), ...localMap.keys()])) {
    const b = baseMap.get(key);
    const l = localMap.get(key);
    const r = remoteMap.get(key);
    if (l && r) {
      result.push(b ? mergeWithBase(b, l, r) : mergeWithoutBase(l, r));
      continue;
    }
    // 只有一邊有：原本沒有代表新增；原本有代表另一邊刪除了，除非這一邊後來改過中文或例句
    const only = l || r;
    if (!b || !sameContent(b, only)) result.push(only);
  }
  return result;
}
