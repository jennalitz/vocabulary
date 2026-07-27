// 安全的 DOM 建立輔助函式，一律使用 textContent／DOM API，避免以 innerHTML 插入未經處理的使用者內容

/**
 * 建立元素
 * @param {string} tag 標籤名稱
 * @param {object} [attrs] 屬性物件，支援 class / dataset / on開頭事件 / style 等
 * @param {Array|string} [children] 子節點（字串會轉成 textContent 節點）
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') {
      node.className = value;
    } else if (key === 'dataset') {
      for (const [dKey, dValue] of Object.entries(value)) {
        node.dataset[dKey] = dValue;
      }
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'style' && typeof value === 'object') {
      Object.assign(node.style, value);
    } else if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, value);
    }
  }

  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    appendChild(node, child);
  }

  return node;
}

function appendChild(parent, child) {
  if (child === null || child === undefined || child === false) return;
  if (Array.isArray(child)) {
    child.forEach((c) => appendChild(parent, c));
    return;
  }
  if (child instanceof Node) {
    parent.appendChild(child);
    return;
  }
  // 一律以文字節點附加，避免 XSS
  parent.appendChild(document.createTextNode(String(child)));
}

/** 清空容器內所有子節點 */
export function clear(container) {
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }
}

/** 建立純文字節點的簡便寫法 */
export function text(content) {
  return document.createTextNode(String(content ?? ''));
}
