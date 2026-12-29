// 跨裝置同步的畫面元件：首頁狀態列與單字管理中的設定卡片
import {
  SYNC_STATUS_EVENT,
  connectSync,
  disconnectSync,
  getSyncStatus,
  syncNow,
} from '../services/sync.js';
import { el, clear } from '../utils/dom.js';
import { confirmDialog } from '../utils/modal.js';

const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=vocabulary-app';

/** 建立會隨同步狀態更新的容器；離開畫面後自動停止監聽 */
function liveNode(node, render) {
  const update = () => {
    if (!node.isConnected) {
      window.removeEventListener(SYNC_STATUS_EVENT, update);
      return;
    }
    clear(node);
    node.append(...render());
  };
  node.append(...render());
  window.addEventListener(SYNC_STATUS_EVENT, update);
  return node;
}

function statusText({ state, message, lastSyncedAt }) {
  if (state === 'syncing') return '☁️ 同步中…';
  if (state === 'error') return `⚠️ ${message}`;
  if (!lastSyncedAt) return '☁️ 已開啟同步';
  const time = new Date(lastSyncedAt).toLocaleString('zh-TW', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `☁️ 已同步（${time}）`;
}

export function renderSyncStatus(navigate) {
  return liveNode(el('div', { class: 'sync-status' }), () => {
    const status = getSyncStatus();
    return [
      status.enabled
        ? el('span', {}, statusText(status))
        : el(
            'button',
            { class: 'btn btn-ghost btn-sm', type: 'button', onClick: () => navigate('vocabulary') },
            '☁️ 尚未開啟同步，到「單字管理」設定'
          ),
    ];
  });
}

export function renderSyncSection() {
  let error = '';
  let connecting = false;
  const body = el('div', { class: 'sync-body' });

  async function handleConnect(event) {
    event.preventDefault();
    const token = event.currentTarget.elements.token.value.trim();
    error = token ? '' : '請貼上 GitHub 權杖。';
    if (token) {
      connecting = true;
      try {
        await connectSync(token);
      } catch (err) {
        error = err.message;
      }
      connecting = false;
    }
    window.dispatchEvent(new Event(SYNC_STATUS_EVENT));
  }

  async function handleDisconnect() {
    const confirmed = await confirmDialog({
      title: '中斷同步',
      message: '這台裝置會停止同步並移除權杖，單字不會被刪除。確定要繼續嗎？',
      confirmText: '中斷同步',
    });
    if (confirmed) disconnectSync();
  }

  liveNode(body, () => {
    const status = getSyncStatus();
    if (status.enabled && !connecting) {
      return [
        el('p', { class: status.state === 'error' ? 'form-error' : 'form-success' }, statusText(status)),
        el('p', { class: 'hint-text' }, '新增、編輯、刪除單字，以及熟悉度和錯題都會自動同步。在一台裝置刪除的單字，其他裝置也會刪除。'),
        el('div', { class: 'form-actions' }, [
          el(
            'button',
            {
              class: 'btn btn-secondary',
              type: 'button',
              disabled: status.state === 'syncing',
              onClick: () => syncNow({ force: true }),
            },
            '立即同步'
          ),
          el('button', { class: 'btn btn-ghost', type: 'button', onClick: handleDisconnect }, '中斷同步'),
        ]),
      ];
    }
    return [
      el('p', { class: 'hint-text' }, '單字會存到你自己的 GitHub 私人 Gist。請在電腦和手機各設定一次，貼上同一組權杖。'),
      el('p', { class: 'hint-text' }, [
        '還沒有權杖：',
        el('a', { href: TOKEN_URL, target: '_blank', rel: 'noopener noreferrer' }, '到 GitHub 建立（只勾選 gist）'),
      ]),
      el('form', { class: 'form-card', onSubmit: handleConnect }, [
        el('label', { class: 'form-field' }, [
          el('span', { class: 'form-label' }, 'GitHub 權杖'),
          el('input', { class: 'input', name: 'token', type: 'password', placeholder: 'ghp_…', autocomplete: 'off', disabled: connecting }),
        ]),
        error ? el('p', { class: 'form-error' }, error) : '',
        el('div', { class: 'form-actions' }, [
          el('button', { class: 'btn btn-primary', type: 'submit', disabled: connecting }, connecting ? '連接中…' : '開啟同步'),
        ]),
      ]),
    ];
  });

  return el('div', { class: 'card form-card' }, [el('h3', { class: 'card-title' }, '電腦與手機同步'), body]);
}
