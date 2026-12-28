// App 進入點：初始化首頁與畫面導覽
import './style.css';
import { mount } from './utils/router.js';
import { el } from './utils/dom.js';
import { loadWords, loadReviewIds } from './services/storage.js';
import { renderVocabulary } from './modules/vocabulary.js';
import { renderStudy } from './modules/study.js';
import { renderQuiz } from './modules/quiz.js';
import { renderReview } from './modules/review.js';

const VIEWS = {
  home: renderHome,
  vocabulary: renderVocabulary,
  study: renderStudy,
  quiz: renderQuiz,
  review: renderReview,
};

const root = document.querySelector('#app');

function navigate(view) {
  const renderFn = VIEWS[view] || renderHome;
  mount(root, renderFn, navigate);
}

function renderHome(container) {
  const words = loadWords();
  const reviewIds = loadReviewIds();

  const cards = [
    { key: 'vocabulary', icon: '📚', title: '單字管理', desc: `新增、編輯、匯入單字（目前 ${words.length} 筆）` },
    { key: 'study', icon: '🗂️', title: '背誦單字', desc: '以單字卡背誦英文與中文，支援發音' },
    { key: 'quiz', icon: '📝', title: '單字測驗', desc: '中翻英／英翻中四選一測驗' },
    { key: 'review', icon: '🔁', title: '錯題複習', desc: `複習測驗中答錯的單字（目前 ${reviewIds.length} 筆）` },
  ];

  container.appendChild(
    el('div', { class: 'view view-home' }, [
      el('header', { class: 'home-header' }, [
        el('h1', { class: 'home-title' }, '英文單字背誦 App'),
        el('p', { class: 'home-subtitle' }, '用卡片式介面輕鬆背單字、做測驗、複習錯題'),
      ]),
      el(
        'div',
        { class: 'home-grid' },
        cards.map((c) =>
          el('button', { class: 'home-card', type: 'button', onClick: () => navigate(c.key) }, [
            el('span', { class: 'home-card-icon' }, c.icon),
            el('span', { class: 'home-card-title' }, c.title),
            el('span', { class: 'home-card-desc' }, c.desc),
          ])
        )
      ),
    ])
  );
}

navigate('home');

// 清除已移除的照片辨識功能可能留下的 API 金鑰
localStorage.removeItem('vocabulary_api_key');

// 請瀏覽器不要在空間不足時自動清除單字資料
navigator.storage?.persist?.().catch(() => {});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .catch((err) => console.warn('離線功能啟用失敗', err));
}
