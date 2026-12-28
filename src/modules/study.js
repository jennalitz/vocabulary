// 功能二：背誦單字（單字卡）
import { loadWords, saveWords } from '../services/storage.js';
import { speakEnglish } from '../services/speech.js';
import { el, clear } from '../utils/dom.js';
import { shuffle } from '../utils/shuffle.js';

export function renderStudy(container, navigate) {
  const allWords = loadWords();
  let keyword = '';
  let order = [];
  let currentIndex = 0;
  let revealed = false;

  function applyFilter() {
    const kw = keyword.trim().toLowerCase();
    order = kw
      ? allWords.filter(
          (w) => w.english.toLowerCase().includes(kw) || w.chinese.toLowerCase().includes(kw)
        )
      : [...allWords];
    currentIndex = 0;
    revealed = false;
  }

  function shuffleOrder() {
    order = shuffle(order);
    currentIndex = 0;
    revealed = false;
  }

  function goNext() {
    if (!order.length) return;
    currentIndex = (currentIndex + 1) % order.length;
    revealed = false;
    renderAll();
  }

  function goPrev() {
    if (!order.length) return;
    currentIndex = (currentIndex - 1 + order.length) % order.length;
    revealed = false;
    renderAll();
  }

  function toggleReveal() {
    if (!order.length) return;
    revealed = !revealed;
    renderAll();
  }

  function setFamiliar(word, value) {
    word.familiar = value;
    saveWords(allWords);
    renderAll();
  }

  function stop(event) {
    event.stopPropagation();
  }

  // ---------- 畫面渲染 ----------

  function renderHeader() {
    return el('div', { class: 'page-header' }, [
      el('button', { class: 'btn btn-ghost', type: 'button', onClick: () => navigate('home') }, '← 返回首頁'),
      el('h2', { class: 'page-title' }, '背誦單字'),
      el('span', { class: 'page-subtitle' }, `共 ${allWords.length} 筆單字`),
    ]);
  }

  function renderControls() {
    const shuffleBtn = el(
      'button',
      {
        class: 'btn btn-secondary',
        type: 'button',
        disabled: order.length < 2,
        onClick: () => {
          shuffleOrder();
          renderAll();
        },
      },
      '🔀 隨機排序 / 重新洗牌'
    );
    return el('div', { class: 'card control-bar' }, [
      el('input', {
        class: 'input',
        type: 'search',
        placeholder: '搜尋英文或中文…',
        value: keyword,
        onInput: (event) => {
          keyword = event.target.value;
          applyFilter();
          // 只更新單字卡，保留搜尋框焦點（否則手機鍵盤會收起、中文輸入會中斷）
          shuffleBtn.disabled = order.length < 2;
          renderBody();
        },
      }),
      shuffleBtn,
    ]);
  }

  function renderCard() {
    if (!allWords.length) {
      return el('div', { class: 'card empty-card' }, [
        el('p', { class: 'empty-text' }, '尚未新增任何單字，請先前往「單字管理」新增單字。'),
        el('button', { class: 'btn btn-primary', type: 'button', onClick: () => navigate('vocabulary') }, '前往單字管理'),
      ]);
    }

    if (!order.length) {
      return el('div', { class: 'card empty-card' }, [el('p', { class: 'empty-text' }, '找不到符合搜尋條件的單字。')]);
    }

    const word = order[currentIndex];

    return el('div', { class: 'card flashcard', onClick: toggleReveal }, [
      el('div', { class: 'flashcard-progress' }, `${currentIndex + 1} / ${order.length}`),
      el('div', { class: 'flashcard-english' }, word.english),
      el(
        'button',
        {
          class: 'btn btn-secondary btn-sm',
          type: 'button',
          onClick: (event) => {
            stop(event);
            speakEnglish(word.english);
          },
        },
        '🔊 發音'
      ),
      revealed
        ? el('div', { class: 'flashcard-answer' }, [
            el('p', { class: 'flashcard-chinese' }, word.chinese),
            word.example ? el('p', { class: 'flashcard-example' }, word.example) : null,
          ])
        : el(
            'button',
            {
              class: 'btn btn-primary',
              type: 'button',
              onClick: (event) => {
                stop(event);
                toggleReveal();
              },
            },
            '顯示答案'
          ),
      el('div', { class: `flashcard-status ${word.familiar ? 'status-familiar' : 'status-weak'}` }, word.familiar ? '⭐ 已熟悉' : '📌 需要加強'),
      el('div', { class: 'flashcard-mark-actions' }, [
        el(
          'button',
          {
            class: 'btn btn-ghost btn-sm',
            type: 'button',
            onClick: (event) => {
              stop(event);
              setFamiliar(word, true);
            },
          },
          '標記已熟悉'
        ),
        el(
          'button',
          {
            class: 'btn btn-ghost btn-sm',
            type: 'button',
            onClick: (event) => {
              stop(event);
              setFamiliar(word, false);
            },
          },
          '標記需要加強'
        ),
      ]),
    ]);
  }

  function renderNav() {
    return el('div', { class: 'card nav-bar' }, [
      el('button', { class: 'btn btn-secondary', type: 'button', disabled: order.length < 2, onClick: goPrev }, '⬅ 上一個'),
      el('button', { class: 'btn btn-secondary', type: 'button', disabled: order.length < 2, onClick: goNext }, '下一個 ➡'),
    ]);
  }

  const body = el('div');

  function renderBody() {
    clear(body);
    body.appendChild(renderCard());
    body.appendChild(renderNav());
  }

  function renderAll() {
    renderBody();
    clear(container);
    container.appendChild(
      el('div', { class: 'view view-study' }, [renderHeader(), renderControls(), body])
    );
  }

  applyFilter();
  renderAll();
}
