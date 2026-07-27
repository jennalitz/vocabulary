// Excel (xlsx/xls) 解析服務，使用 SheetJS 的 xlsx 套件
import * as XLSX from 'xlsx';

// 支援的欄位名稱別名（不分大小寫）
const FIELD_ALIASES = {
  english: ['english', '英文', '單字'],
  chinese: ['chinese', '中文', '翻譯'],
  example: ['example', '例句'],
};

function normalizeHeader(header) {
  return String(header ?? '').trim().toLowerCase();
}

/** 依照欄位別名，找出資料列物件中實際對應的 key 名稱 */
function buildHeaderMap(headerKeys) {
  const map = {};
  for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
    const matched = headerKeys.find((key) => aliases.includes(normalizeHeader(key)));
    if (matched) map[field] = matched;
  }
  return map;
}

/**
 * 解析使用者選擇的 Excel 檔案
 * @param {File} file
 * @returns {Promise<{items: Array, error: string|null}>}
 *   items 中每筆為 { rowNumber, english, chinese, example, valid, reason }
 */
export function parseExcelFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve({ items: [], error: '尚未選擇檔案' });
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取檔案時發生錯誤'));
    reader.onload = (event) => {
      try {
        const buffer = new Uint8Array(event.target.result);
        const workbook = XLSX.read(buffer, { type: 'array' });
        const sheetName = workbook.SheetNames[0];

        if (!sheetName) {
          resolve({ items: [], error: '活頁簿中沒有任何工作表' });
          return;
        }

        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });

        if (!rows.length) {
          resolve({ items: [], error: '工作表中沒有資料（僅有標題列或完全空白）' });
          return;
        }

        const headerMap = buildHeaderMap(Object.keys(rows[0]));

        if (!headerMap.english || !headerMap.chinese) {
          resolve({
            items: [],
            error: '找不到必要欄位，請確認第一列包含「english/英文/單字」與「chinese/中文/翻譯」欄位',
          });
          return;
        }

        const items = rows.map((row, index) => {
          const english = String(row[headerMap.english] ?? '').trim();
          const chinese = String(row[headerMap.chinese] ?? '').trim();
          const example = headerMap.example ? String(row[headerMap.example] ?? '').trim() : '';
          const rowNumber = index + 2; // 第一列是標題，資料從第 2 列開始

          if (!english && !chinese) {
            return { rowNumber, english, chinese, example, valid: false, reason: '空白列' };
          }
          if (!english || !chinese) {
            return { rowNumber, english, chinese, example, valid: false, reason: '缺少英文或中文欄位' };
          }
          return { rowNumber, english, chinese, example, valid: true, reason: '' };
        });

        resolve({ items, error: null });
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsArrayBuffer(file);
  });
}
