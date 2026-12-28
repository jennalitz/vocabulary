// 功能一：單字管理
import { loadWords, saveWords } from '../services/storage.js';
import { parseExcelFile } from '../services/excel.js';
import { downloadBackup, restoreBackup } from '../services/backup.js';
import { createPhotoImport } from './photoImport.js';
import { el, clear } from '../utils/dom.js';
import { generateId } from '../utils/id.js';
import { confirmDialog } from '../utils/modal.js';

export function renderVocabulary(container, navigate) {
  let words = loadWords();
  let searchKeyword = '';
  let editingId = null;
  let previewItems = null; // Excel 匯入預覽資料
  let importSummary = null; // { success, fail, duplicate }
  let formError = '';
  let bulkError = '';
  let bulkResultMsg = '';
  let backupMsg = '';
  let backupError = '';

  function persist() {
    saveWords(words);
  }

  function normalizedEnglish(value) {
    return value.trim().toLowerCase();
  }

  function isDuplicate(english, excludeId = null) {
    const key = normalizedEnglish(english);
    return words.some((w) => w.id !== excludeId && normalizedEnglish(w.english) === key);
  }

  function addWord(english, chinese, example) {
    const e = (english || '').trim();
    const c = (chinese || '').trim();
    if (!e || !c) return { ok: false, reason: 'empty' };
    if (isDuplicate(e)) return { ok: false, reason: 'duplicate' };
    words.push({
      id: generateId(),
      english: e,
      chinese: c,
      example: (example || '').trim(),
      familiar: false,
      wrongCount: 0,
      createdAt: Date.now(),
    });
    return { ok: true };
  }

  // ---------- 事件處理 ----------

  function handleAddSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const english = form.elements.english.value;
    const chinese = form.elements.chinese.value;
    const example = form.elements.example.value;

    const result = addWord(english, chinese, example);
    if (!result.ok) {
      formError =
        result.reason === 'empty' ? '請輸入英文單字與中文翻譯。' : `「${english.trim()}」已存在，未重複新增。`;
      renderAll();
      return;
    }
    formError = '';
    persist();
    renderAll();
  }

  function handleBulkSubmit(event) {
    event.preventDefault();
    const textarea = event.currentTarget.elements.bulkText;
    const lines = textarea.value.split('\n').map((line) => line.trim()).filter(Boolean);

    if (!lines.length) {
      bulkError = '請輸入至少一筆單字資料。';
      bulkResultMsg = '';
      renderAll();
      return;
    }

    let success = 0;
    let duplicate = 0;
    let invalid = 0;

    for (const line of lines) {
      const parts = line.split(',').map((p) => p.trim());
      const [english, chinese, example] = parts;
      if (!english || !chinese) {
        invalid += 1;
        continue;
      }
      if (isDuplicate(english)) {
        duplicate += 1;
        continue;
      }
      const result = addWord(english, chinese, example);
      if (result.ok) success += 1;
    }

    persist();
    bulkError = '';
    bulkResultMsg = `批次新增完成：成功 ${success} 筆、重複略過 ${duplicate} 筆、格式錯誤 ${invalid} 筆。`;
    renderAll();
  }

  function startEdit(id) {
    editingId = id;
    renderAll();
  }

  function cancelEdit() {
    editingId = null;
    renderAll();
  }

  function saveEdit(id, form) {
    const english = form.elements.english.value.trim();
    const chinese = form.elements.chinese.value.trim();
    const example = form.elements.example.value.trim();

    if (!english || !chinese) {
      window.alert('英文與中文欄位不可空白。');
      return;
    }
    if (isDuplicate(english, id)) {
      window.alert(`「${english}」與其他單字重複，請修改後再儲存。`);
      return;
    }
    const target = words.find((w) => w.id === id);
    if (target) {
      target.english = english;
      target.chinese = chinese;
      target.example = example;
    }
    persist();
    editingId = null;
    renderAll();
  }

  async function deleteWord(id) {
    const target = words.find((w) => w.id === id);
    if (!target) return;
    const confirmed = await confirmDialog({
      title: '刪除單字',
      message: `確定要刪除「${target.english}」嗎？此操作無法復原。`,
      confirmText: '刪除',
    });
    if (!confirmed) return;
    words = words.filter((w) => w.id !== id);
    persist();
    renderAll();
  }

  async function clearAllWords() {
    if (!words.length) return;
    const confirmed = await confirmDialog({
      title: '清除所有單字',
      message: `即將刪除全部 ${words.length} 筆單字資料，此操作無法復原，確定要繼續嗎？`,
      confirmText: '全部清除',
    });
    if (!confirmed) return;
    words = [];
    persist();
    renderAll();
  }

  async function handleFileChange(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      const result = await parseExcelFile(file);
      if (result.error) {
        window.alert(result.error);
        previewItems = null;
      } else {
        previewItems = result.items;
      }
      importSummary = null;
    } catch (err) {
      window.alert(`檔案解析失敗：${err.message}`);
      previewItems = null;
    }
    event.target.value = ''; // 允許重複選取同一個檔案
    renderAll();
  }

  /** 將預覽資料加入單字庫（Excel 與照片匯入共用），回傳統計筆數 */
  function importItems(items) {
    let success = 0;
    let fail = 0;
    let duplicate = 0;

    for (const item of items) {
      if (!item.english.trim() || !item.chinese.trim()) {
        fail += 1;
        continue;
      }
      if (isDuplicate(item.english)) {
        duplicate += 1;
        continue;
      }
      const result = addWord(item.english, item.chinese, item.example);
      if (result.ok) {
        success += 1;
      } else {
        duplicate += 1;
      }
    }

    persist();
    return { success, fail, duplicate };
  }

  function confirmImport() {
    if (!previewItems) return;
    importSummary = importItems(previewItems);
    previewItems = null;
    renderAll();
  }

  async function handleRestoreChange(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    backupMsg = '';
    backupError = '';
    try {
      const { added, merged } = restoreBackup(await file.text());
      words = loadWords();
      backupMsg = `還原完成：新增 ${added} 筆、已存在 ${merged} 筆。`;
    } catch (err) {
      backupError = err.message;
    }
    renderAll();
  }

  const photoImport = createPhotoImport({
    isDuplicate,
    onImport: (items) => {
      const summary = importItems(items);
      renderAll();
      return summary;
    },
  });

  function cancelImport() {
    previewItems = null;
    renderAll();
  }

  // ---------- 畫面渲染 ----------

  function renderHeader() {
    return el('div', { class: 'page-header' }, [
      el('button', { class: 'btn btn-ghost', type: 'button', onClick: () => navigate('home') }, '← 返回首頁'),
      el('h2', { class: 'page-title' }, '單字管理'),
      el('span', { class: 'page-subtitle' }, `目前共有 ${words.length} 筆單字`),
    ]);
  }

  function renderAddForm() {
    const form = el(
      'form',
      { class: 'card form-card', onSubmit: handleAddSubmit },
      [
        el('h3', { class: 'card-title' }, '新增單字'),
        el('div', { class: 'form-row' }, [
          el('label', { class: 'form-field' }, [
            el('span', { class: 'form-label' }, '英文單字 *'),
            el('input', { class: 'input', name: 'english', type: 'text', placeholder: '例如：apple', maxlength: '80' }),
          ]),
          el('label', { class: 'form-field' }, [
            el('span', { class: 'form-label' }, '中文翻譯 *'),
            el('input', { class: 'input', name: 'chinese', type: 'text', placeholder: '例如：蘋果', maxlength: '80' }),
          ]),
        ]),
        el('label', { class: 'form-field' }, [
          el('span', { class: 'form-label' }, '英文例句（選填）'),
          el('input', { class: 'input', name: 'example', type: 'text', placeholder: '例如：I eat an apple.', maxlength: '200' }),
        ]),
        formError ? el('p', { class: 'form-error' }, formError) : null,
        el('div', { class: 'form-actions' }, [el('button', { class: 'btn btn-primary', type: 'submit' }, '新增單字')]),
      ]
    );
    return form;
  }

  function renderBulkForm() {
    return el('form', { class: 'card form-card', onSubmit: handleBulkSubmit }, [
      el('h3', { class: 'card-title' }, '批次新增（一次多筆）'),
      el('p', { class: 'hint-text' }, '每行一筆，格式為：英文,中文,例句（例句可省略）'),
      el('textarea', {
        class: 'textarea',
        name: 'bulkText',
        rows: '5',
        placeholder: 'apple,蘋果,I eat an apple.\nbook,書',
      }),
      bulkError ? el('p', { class: 'form-error' }, bulkError) : null,
      bulkResultMsg ? el('p', { class: 'form-success' }, bulkResultMsg) : null,
      el('div', { class: 'form-actions' }, [el('button', { class: 'btn btn-primary', type: 'submit' }, '批次新增')]),
    ]);
  }

  function renderPreviewTable() {
    if (!previewItems) return null;
    const validCount = previewItems.filter((i) => i.valid).length;
    const invalidCount = previewItems.length - validCount;

    const rows = previewItems.map((item) =>
      el('tr', { class: item.valid ? '' : 'row-invalid' }, [
        el('td', {}, String(item.rowNumber)),
        el('td', {}, item.english || '(空白)'),
        el('td', {}, item.chinese || '(空白)'),
        el('td', {}, item.example || ''),
        el('td', {}, item.valid ? '✅ 正常' : `⚠️ ${item.reason}`),
      ])
    );

    return el('div', { class: 'card' }, [
      el('h3', { class: 'card-title' }, '匯入預覽'),
      el('p', { class: 'hint-text' }, `共 ${previewItems.length} 筆資料，${validCount} 筆格式正確、${invalidCount} 筆格式錯誤。`),
      el('div', { class: 'table-wrap' }, [
        el('table', { class: 'data-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', {}, '列號'),
              el('th', {}, '英文'),
              el('th', {}, '中文'),
              el('th', {}, '例句'),
              el('th', {}, '狀態'),
            ]),
          ]),
          el('tbody', {}, rows),
        ]),
      ]),
      el('div', { class: 'form-actions' }, [
        el('button', { class: 'btn btn-ghost', type: 'button', onClick: cancelImport }, '取消'),
        el(
          'button',
          { class: 'btn btn-primary', type: 'button', disabled: validCount === 0, onClick: confirmImport },
          '確認匯入'
        ),
      ]),
    ]);
  }

  function renderImportSection() {
    const children = [
      el('h3', { class: 'card-title' }, '匯入 Excel 檔案'),
      el('p', { class: 'hint-text' }, '支援 .xlsx / .xls，第一列需為欄位名稱（english/英文/單字、chinese/中文/翻譯、example/例句）。'),
      el('input', { class: 'file-input', type: 'file', accept: '.xlsx,.xls', onChange: handleFileChange }),
    ];
    if (importSummary) {
      children.push(
        el(
          'p',
          { class: 'form-success' },
          `匯入完成：成功 ${importSummary.success} 筆、失敗 ${importSummary.fail} 筆、重複 ${importSummary.duplicate} 筆。`
        )
      );
    }
    return el('div', { class: 'card form-card' }, children);
  }

  function renderBackupSection() {
    return el('div', { class: 'card form-card' }, [
      el('h3', { class: 'card-title' }, '備份與還原'),
      el('p', { class: 'hint-text' }, '單字只存在目前這台裝置。換手機或要把電腦的單字搬到手機時，先下載備份檔，再到另一台裝置選擇該檔案還原；還原不會刪除現有單字。'),
      el('div', { class: 'form-actions' }, [
        el('button', { class: 'btn btn-secondary', type: 'button', onClick: downloadBackup }, '下載備份檔'),
        el('label', { class: 'btn btn-secondary photo-button' }, [
          '從備份檔還原',
          el('input', { class: 'visually-hidden', type: 'file', accept: '.json,application/json', onChange: handleRestoreChange }),
        ]),
      ]),
      backupMsg ? el('p', { class: 'form-success' }, backupMsg) : null,
      backupError ? el('p', { class: 'form-error' }, backupError) : null,
    ]);
  }

  function renderListResults() {
    const keyword = searchKeyword.trim().toLowerCase();
    const filtered = keyword
      ? words.filter(
          (w) => w.english.toLowerCase().includes(keyword) || w.chinese.toLowerCase().includes(keyword)
        )
      : words;

    const rows = filtered.map((w) => {
      if (editingId === w.id) {
        return buildEditRow(w);
      }
      return el('tr', {}, [
        el('td', { dataset: { label: '英文' } }, w.english),
        el('td', { dataset: { label: '中文' } }, w.chinese),
        el('td', { dataset: { label: '例句' } }, w.example || '—'),
        el('td', { dataset: { label: '狀態' } }, w.familiar ? '已熟悉' : '需加強'),
        el('td', { dataset: { label: '答錯次數' } }, String(w.wrongCount)),
        el('td', { class: 'row-actions' }, [
          el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onClick: () => startEdit(w.id) }, '編輯'),
          el('button', { class: 'btn btn-danger btn-sm', type: 'button', onClick: () => deleteWord(w.id) }, '刪除'),
        ]),
      ]);
    });

    return filtered.length === 0
      ? el('p', { class: 'empty-text' }, words.length === 0 ? '尚未新增任何單字。' : '找不到符合搜尋條件的單字。')
      : el('div', { class: 'table-wrap' }, [
          el('table', { class: 'data-table word-table' }, [
            el('thead', {}, [
              el('tr', {}, [
                el('th', {}, '英文'),
                el('th', {}, '中文'),
                el('th', {}, '例句'),
                el('th', {}, '狀態'),
                el('th', {}, '答錯次數'),
                el('th', {}, '操作'),
              ]),
            ]),
            el('tbody', {}, rows),
          ]),
        ]);
  }

  function renderList() {
    const results = el('div', {}, [renderListResults()]);
    return el('div', { class: 'card' }, [
      el('div', { class: 'list-header' }, [
        el('h3', { class: 'card-title' }, '單字清單'),
        el('input', {
          class: 'input',
          type: 'search',
          placeholder: '搜尋英文或中文…',
          value: searchKeyword,
          onInput: (event) => {
            // 只更新結果，保留搜尋框焦點（否則手機鍵盤會收起、中文輸入會中斷）
            searchKeyword = event.target.value;
            clear(results);
            results.appendChild(renderListResults());
          },
        }),
      ]),
      results,
      el('div', { class: 'form-actions' }, [
        el(
          'button',
          { class: 'btn btn-danger', type: 'button', disabled: words.length === 0, onClick: clearAllWords },
          '清除所有單字'
        ),
      ]),
    ]);
  }

  function buildEditRow(w) {
    const englishInput = el('input', { class: 'input input-sm', value: w.english });
    const chineseInput = el('input', { class: 'input input-sm', value: w.chinese });
    const exampleInput = el('input', { class: 'input input-sm', value: w.example });

    const save = () => {
      const form = { elements: { english: englishInput, chinese: chineseInput, example: exampleInput } };
      saveEdit(w.id, form);
    };

    return el('tr', { class: 'row-editing' }, [
      el('td', { dataset: { label: '英文' } }, [englishInput]),
      el('td', { dataset: { label: '中文' } }, [chineseInput]),
      el('td', { dataset: { label: '例句' } }, [exampleInput]),
      el('td', { dataset: { label: '狀態' } }, w.familiar ? '已熟悉' : '需加強'),
      el('td', { dataset: { label: '答錯次數' } }, String(w.wrongCount)),
      el('td', { class: 'row-actions' }, [
        el('button', { class: 'btn btn-primary btn-sm', type: 'button', onClick: save }, '儲存'),
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onClick: cancelEdit }, '取消'),
      ]),
    ]);
  }

  function renderAll() {
    clear(container);
    const wrap = el('div', { class: 'view view-vocabulary' }, [
      renderHeader(),
      photoImport.node,
      renderAddForm(),
      renderBulkForm(),
      renderImportSection(),
      previewItems ? renderPreviewTable() : null,
      renderList(),
      renderBackupSection(),
    ]);
    container.appendChild(wrap);
  }

  renderAll();
  return photoImport.destroy; // 離開畫面時中止尚未完成的照片辨識
}
