// 功能四：錯題複習
import { loadWords, loadReviewIds, saveReviewIds } from '../services/storage.js';
import { speakEnglish } from '../services/speech.js';
import { el, clear } from '../utils/dom.js';
import { confirmDialog } from '../utils/modal.js';

export function renderReview(container, navigate) {
  const allWords = loadWords();
  let reviewIds = loadReviewIds();

  // 若複習清單中出現已被刪除的單字 id，主動清除，避免資料不一致
  const validIds = new Set(allWords.map((w) => w.id));
  const prunedIds = reviewIds.filter((id) => validIds.has(id));
  if (prunedIds.length !== reviewIds.length) {
    reviewIds = prunedIds;
    saveReviewIds(reviewIds);
  }

  const revealedIds = new Set();

  function getReviewWords() {
    return reviewIds
      .map((id) => allWords.find((w) => w.id === id))
      .filter(Boolean);
  }

  function markLearned(id) {
    reviewIds = reviewIds.filter((rid) => rid !== id);
    saveReviewIds(reviewIds);
    renderAll();
  }

  async function clearAll() {
    if (!reviewIds.length) return;
    const confirmed = await confirmDialog({
      title: '清空複習清單',
      message: `即將清空全部 ${reviewIds.length} 筆錯題複習資料，確定要繼續嗎？`,
      confirmText: '全部清空',
    });
    if (!confirmed) return;
    reviewIds = [];
    saveReviewIds(reviewIds);
    renderAll();
  }

  function toggleReveal(id) {
    if (revealedIds.has(id)) revealedIds.delete(id);
    else revealedIds.add(id);
    renderAll();
  }

  function renderHeader() {
    return el('div', { class: 'page-header' }, [
      el('button', { class: 'btn btn-ghost', type: 'button', onClick: () => navigate('home') }, '← 返回首頁'),
      el('h2', { class: 'page-title' }, '錯題複習'),
      el('span', { class: 'page-subtitle' }, `共 ${reviewIds.length} 筆待複習`),
    ]);
  }

  function renderEmpty() {
    return el('div', { class: 'card empty-card' }, [
      el('p', { class: 'empty-text' }, '🎉 目前沒有錯題，太棒了！'),
      el('button', { class: 'btn btn-primary', type: 'button', onClick: () => navigate('quiz') }, '前往測驗區'),
    ]);
  }

  function renderCard(word) {
    const revealed = revealedIds.has(word.id);
    return el('div', { class: 'card review-card' }, [
      el('div', { class: 'review-card-top' }, [
        el('span', { class: 'review-english' }, word.english),
        el('span', { class: 'badge badge-count' }, `答錯 ${word.wrongCount || 0} 次`),
      ]),
      el(
        'button',
        { class: 'btn btn-secondary btn-sm', type: 'button', onClick: () => speakEnglish(word.english) },
        '🔊 發音'
      ),
      revealed
        ? el('div', { class: 'review-answer' }, [
            el('p', { class: 'flashcard-chinese' }, word.chinese),
            word.example ? el('p', { class: 'flashcard-example' }, word.example) : null,
          ])
        : el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onClick: () => toggleReveal(word.id) }, '顯示中文'),
      el('div', { class: 'form-actions' }, [
        el('button', { class: 'btn btn-primary btn-sm', type: 'button', onClick: () => markLearned(word.id) }, '✅ 已學會'),
      ]),
    ]);
  }

  function renderAll() {
    clear(container);
    const reviewWords = getReviewWords();

    const body = reviewWords.length
      ? el('div', { class: 'card-grid' }, reviewWords.map(renderCard))
      : renderEmpty();

    const children = [renderHeader()];
    if (reviewWords.length) {
      children.push(
        el('div', { class: 'form-actions' }, [
          el('button', { class: 'btn btn-danger', type: 'button', onClick: clearAll }, '清空複習清單'),
        ])
      );
    }
    children.push(body);

    container.appendChild(el('div', { class: 'view view-review' }, children));
  }

  renderAll();
}
