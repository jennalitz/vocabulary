// 功能一之照片匯入：上傳手寫單字照片 → 辨識 → 校對 → 匯入
// 自行管理容器與狀態，辨識進行中不會重繪單字管理的其他表單
import { recognizePhoto } from '../services/photo.js';
import { loadApiKey, saveApiKey, clearApiKey } from '../services/storage.js';
import { el, clear } from '../utils/dom.js';

/**
 * @param {{isDuplicate: (english: string) => boolean, onImport: (items: Array) => {success: number, fail: number, duplicate: number}}} options
 * @returns {{node: HTMLElement, destroy: Function}}
 */
export function createPhotoImport({ isDuplicate, onImport }) {
  const node = el('div', { class: 'card form-card' });
  let items = []; // { english, chinese, example, uncertain }
  let progress = null; // { current, total }
  let errors = [];
  let resultMsg = '';
  let keyError = '';
  let controller = null;

  function getStatus(item, index) {
    const english = item.english.trim().toLowerCase();
    if (!english || !item.chinese.trim()) return { type: 'invalid', label: '請補齊英文與中文' };
    const repeated = items.slice(0, index).some((other) => other.english.trim().toLowerCase() === english);
    if (repeated || isDuplicate(item.english)) return { type: 'duplicate', label: '重複，將略過' };
    if (item.uncertain) return { type: 'uncertain', label: '字跡不確定，請確認' };
    return { type: 'ready', label: '可匯入' };
  }

  function handleKeySubmit(event) {
    event.preventDefault();
    const key = event.currentTarget.elements.apiKey.value.trim();
    if (!key.startsWith('sk-ant-')) {
      keyError = '金鑰格式不正確，應以 sk-ant- 開頭。';
    } else {
      keyError = saveApiKey(key) ? '' : '無法儲存金鑰，請確認瀏覽器不是無痕模式。';
    }
    render();
  }

  async function handleFiles(event) {
    const files = [...(event.target.files || [])];
    event.target.value = '';
    if (!files.length || progress) return;

    const currentController = new AbortController();
    controller = currentController;
    errors = [];
    resultMsg = '';
    for (let i = 0; i < files.length; i += 1) {
      progress = { current: i + 1, total: files.length };
      render();
      try {
        const words = await recognizePhoto(files[i], loadApiKey(), currentController.signal);
        if (currentController.signal.aborted) break;
        items.push(...words);
        if (!words.length) errors.push(`第 ${i + 1} 張：沒有偵測到單字。`);
      } catch (err) {
        if (currentController.signal.aborted) break;
        errors.push(`第 ${i + 1} 張：${err.message}`);
      }
    }
    progress = null;
    controller = null;
    render();
  }

  function handleImport() {
    const summary = onImport(items);
    items = [];
    errors = [];
    resultMsg = `匯入完成：成功 ${summary.success} 筆、失敗 ${summary.fail} 筆、重複 ${summary.duplicate} 筆。`;
    render();
  }

  function renderKeyForm() {
    return el('form', { onSubmit: handleKeySubmit }, [
      el('p', { class: 'hint-text' }, '第一次使用請先貼上 Claude API 金鑰。金鑰只會存在這台裝置，辨識時依用量計費。'),
      el('label', { class: 'form-field' }, [
        el('span', { class: 'form-label' }, 'Claude API 金鑰'),
        el('input', { class: 'input', name: 'apiKey', type: 'password', placeholder: 'sk-ant-…', autocomplete: 'off' }),
      ]),
      keyError ? el('p', { class: 'form-error' }, keyError) : null,
      el('div', { class: 'form-actions' }, [el('button', { class: 'btn btn-primary', type: 'submit' }, '儲存金鑰')]),
    ]);
  }

  function renderUpload(apiKey) {
    return [
      el('p', { class: 'hint-text' }, '拍下或選取手寫的中英文單字筆記，可一次選多張。照片會傳送到 Claude 進行辨識，匯入前可先校對。'),
      progress
        ? el('div', { class: 'photo-progress', role: 'status' }, [
            el('span', {}, `正在辨識第 ${progress.current} / ${progress.total} 張照片…`),
            el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onClick: () => controller?.abort() }, '停止'),
          ])
        : el('label', { class: 'btn btn-primary photo-button' }, [
            '📷 拍照或選擇照片',
            el('input', { class: 'visually-hidden', type: 'file', accept: 'image/*', multiple: true, onChange: handleFiles }),
          ]),
      progress
        ? null
        : el('p', { class: 'photo-key-row' }, [
            `已設定金鑰（末四碼 ${apiKey.slice(-4)}）`,
            el(
              'button',
              {
                class: 'btn btn-ghost btn-sm',
                type: 'button',
                onClick: () => {
                  clearApiKey();
                  render();
                },
              },
              '移除金鑰'
            ),
          ]),
    ];
  }

  function renderPreview() {
    if (!items.length) return null;
    const summaryNode = el('p', { class: 'photo-summary', role: 'status' });
    const importBtn = el('button', { class: 'btn btn-primary', type: 'button', onClick: handleImport });
    const badges = items.map(() => el('span', {}));

    // 只更新狀態文字、不重建輸入框，避免打字時失去焦點
    function updateStatuses() {
      const statuses = items.map(getStatus);
      statuses.forEach((status, i) => {
        badges[i].className = `badge badge-${status.type}`;
        badges[i].textContent = status.label;
      });
      const count = statuses.filter((s) => s.type === 'ready' || s.type === 'uncertain').length;
      summaryNode.textContent = `共偵測到 ${items.length} 個單字，其中 ${count} 個可匯入`;
      importBtn.textContent = `匯入 ${count} 個單字`;
      importBtn.disabled = count === 0 || Boolean(progress);
    }

    const field = (item, name, label) =>
      el('input', {
        class: 'input',
        type: 'text',
        value: item[name],
        placeholder: label,
        'aria-label': label,
        autocapitalize: 'off',
        onInput: (event) => {
          item[name] = event.target.value;
          updateStatuses();
        },
      });

    const rows = items.map((item, index) =>
      el('li', { class: 'photo-item' }, [
        el('div', { class: 'photo-item-top' }, [
          el('span', { class: 'photo-item-number' }, `${index + 1}`),
          badges[index],
          el(
            'button',
            {
              class: 'btn btn-ghost btn-sm',
              type: 'button',
              onClick: () => {
                items = items.filter((other) => other !== item);
                render();
              },
            },
            '不匯入'
          ),
        ]),
        el('div', { class: 'photo-item-fields' }, [
          field(item, 'english', '英文單字'),
          field(item, 'chinese', '中文翻譯'),
          field(item, 'example', '英文例句（選填）'),
        ]),
      ])
    );

    updateStatuses();
    return el('div', { class: 'photo-preview' }, [
      summaryNode,
      el('ol', { class: 'photo-list' }, rows),
      el('div', { class: 'form-actions' }, [
        el(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            disabled: Boolean(progress),
            onClick: () => {
              items = [];
              errors = [];
              render();
            },
          },
          '全部取消'
        ),
        importBtn,
      ]),
    ]);
  }

  function render() {
    clear(node);
    const apiKey = loadApiKey();
    const children = [
      el('h3', { class: 'card-title' }, '照片匯入（手寫單字辨識）'),
      apiKey ? renderUpload(apiKey) : renderKeyForm(),
      errors.map((message) => el('p', { class: 'form-error' }, message)),
      resultMsg ? el('p', { class: 'form-success' }, resultMsg) : null,
      renderPreview(),
    ];
    children.flat().forEach((child) => child && node.appendChild(child));
  }

  render();
  return { node, destroy: () => controller?.abort() };
}
