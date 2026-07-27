import { clear } from './dom.js';

// 極簡畫面切換器：負責掛載/卸載各功能模組的畫面，並在切換前執行上一個畫面的清理函式（例如取消語音、清除計時器）

let currentCleanup = null;

/**
 * 切換至指定畫面
 * @param {HTMLElement} root 掛載用的容器節點
 * @param {(container: HTMLElement, navigate: (view: string, params?: object) => void) => (Function|void)} renderFn 畫面渲染函式，可回傳清理函式
 * @param {(view: string, params?: object) => void} navigate 導覽函式，會傳入 renderFn 供內部按鈕使用
 */
export function mount(root, renderFn, navigate) {
  if (typeof currentCleanup === 'function') {
    try {
      currentCleanup();
    } catch (err) {
      console.error('畫面清理時發生錯誤', err);
    }
    currentCleanup = null;
  }
  clear(root);
  currentCleanup = renderFn(root, navigate) || null;
}
