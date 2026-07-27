import { el } from './dom.js';

/**
 * 顯示確認視窗，回傳 Promise<boolean>（使用者按下確定為 true）
 * @param {{title: string, message: string, confirmText?: string, cancelText?: string, danger?: boolean}} options
 */
export function confirmDialog({ title, message, confirmText = '確定', cancelText = '取消', danger = true }) {
  return new Promise((resolve) => {
    let settled = false;
    const close = (result) => {
      if (settled) return;
      settled = true;
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
      resolve(result);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') close(false);
    };

    const confirmBtn = el(
      'button',
      { class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, type: 'button', onClick: () => close(true) },
      confirmText
    );
    const cancelBtn = el(
      'button',
      { class: 'btn btn-ghost', type: 'button', onClick: () => close(false) },
      cancelText
    );

    const dialog = el('div', { class: 'modal-dialog' }, [
      el('h3', { class: 'modal-title' }, title),
      el('p', { class: 'modal-message' }, message),
      el('div', { class: 'modal-actions' }, [cancelBtn, confirmBtn]),
    ]);

    const overlay = el('div', { class: 'modal-overlay' }, [dialog]);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close(false);
    });

    document.addEventListener('keydown', onKeyDown);
    document.body.appendChild(overlay);
    confirmBtn.focus();
  });
}
