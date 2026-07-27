// 功能三：單字測驗
import { loadWords, saveWords, loadReviewIds, saveReviewIds, loadSettings, saveSettings } from '../services/storage.js';
import { el, clear } from '../utils/dom.js';
import { shuffle } from '../utils/shuffle.js';

const COUNT_OPTIONS = [5, 10, 20, 'all'];
const MODE_LABELS = {
  cn2en: '看中文選英文',
  en2cn: '看英文選中文',
};

export function renderQuiz(container, navigate) {
  const allWords = loadWords();
  const settings = loadSettings();
  let reviewIds = loadReviewIds();

  let screen = 'setup'; // setup | question | result
  let selectedMode = settings.quizMode === 'en2cn' ? 'en2cn' : 'cn2en';
  let selectedCount = COUNT_OPTIONS.includes(settings.quizCount) ? settings.quizCount : 10;

  let questions = [];
  let currentIndex = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let answered = false;
  let selectedOptionId = null;

  function buildQuestions(mode, count) {
    const pool = allWords;
    const effectiveCount = count === 'all' ? pool.length : Math.min(count, pool.length);
    const questionWords = shuffle(pool).slice(0, effectiveCount);

    return questionWords.map((word) => {
      const others = shuffle(pool.filter((w) => w.id !== word.id)).slice(0, 3);
      const optionWords = shuffle([word, ...others]);
      const promptText = mode === 'cn2en' ? word.chinese : word.english;
      const options = optionWords.map((w) => ({
        id: w.id,
        label: mode === 'cn2en' ? w.english : w.chinese,
      }));
      return { word, promptText, options, correctId: word.id };
    });
  }

  function startQuiz() {
    if (allWords.length < 4) return; // 由畫面上的提示阻擋，不應執行到此
    saveSettings({ quizMode: selectedMode, quizCount: selectedCount });
    questions = buildQuestions(selectedMode, selectedCount);
    currentIndex = 0;
    correctCount = 0;
    wrongCount = 0;
    answered = false;
    selectedOptionId = null;
    screen = 'question';
    renderAll();
  }

  function selectOption(optionId) {
    if (answered) return;
    answered = true;
    selectedOptionId = optionId;
    const question = questions[currentIndex];
    const isCorrect = optionId === question.correctId;

    if (isCorrect) {
      correctCount += 1;
    } else {
      wrongCount += 1;
      const target = allWords.find((w) => w.id === question.word.id);
      if (target) {
        target.wrongCount = (target.wrongCount || 0) + 1;
        saveWords(allWords);
      }
      if (!reviewIds.includes(question.word.id)) {
        reviewIds = [...reviewIds, question.word.id];
        saveReviewIds(reviewIds);
      }
    }
    renderAll();
  }

  function nextQuestion() {
    if (currentIndex < questions.length - 1) {
      currentIndex += 1;
      answered = false;
      selectedOptionId = null;
      renderAll();
    } else {
      screen = 'result';
      renderAll();
    }
  }

  function restartQuiz() {
    screen = 'setup';
    renderAll();
  }

  // ---------- 畫面渲染 ----------

  function renderHeader(subtitle) {
    return el('div', { class: 'page-header' }, [
      el('button', { class: 'btn btn-ghost', type: 'button', onClick: () => navigate('home') }, '← 返回首頁'),
      el('h2', { class: 'page-title' }, '單字測驗'),
      el('span', { class: 'page-subtitle' }, subtitle || ''),
    ]);
  }

  function renderSetup() {
    if (allWords.length < 4) {
      return el('div', { class: 'view view-quiz' }, [
        renderHeader(),
        el('div', { class: 'card empty-card' }, [
          el('p', { class: 'empty-text' }, `目前只有 ${allWords.length} 筆單字，至少需要 4 筆才能開始測驗，請先前往「單字管理」新增單字。`),
          el('button', { class: 'btn btn-primary', type: 'button', onClick: () => navigate('vocabulary') }, '前往單字管理'),
        ]),
      ]);
    }

    const modeButtons = Object.entries(MODE_LABELS).map(([value, label]) =>
      el(
        'button',
        {
          class: `option-toggle ${selectedMode === value ? 'option-toggle-active' : ''}`,
          type: 'button',
          onClick: () => {
            selectedMode = value;
            renderAll();
          },
        },
        label
      )
    );

    const countButtons = COUNT_OPTIONS.map((value) =>
      el(
        'button',
        {
          class: `option-toggle ${selectedCount === value ? 'option-toggle-active' : ''}`,
          type: 'button',
          onClick: () => {
            selectedCount = value;
            renderAll();
          },
        },
        value === 'all' ? '全部' : `${value} 題`
      )
    );

    return el('div', { class: 'view view-quiz' }, [
      renderHeader(),
      el('div', { class: 'card form-card' }, [
        el('h3', { class: 'card-title' }, '測驗模式'),
        el('div', { class: 'option-group' }, modeButtons),
        el('h3', { class: 'card-title' }, '題目數量'),
        el('div', { class: 'option-group' }, countButtons),
        el('p', { class: 'hint-text' }, `目前共有 ${allWords.length} 筆單字可供出題。`),
        el('div', { class: 'form-actions' }, [
          el('button', { class: 'btn btn-primary', type: 'button', onClick: startQuiz }, '開始測驗'),
        ]),
      ]),
    ]);
  }

  function renderQuestion() {
    const question = questions[currentIndex];
    const answeredCount = correctCount + wrongCount;
    const accuracy = answeredCount ? Math.round((correctCount / answeredCount) * 100) : 0;

    const optionButtons = question.options.map((opt) => {
      let extraClass = '';
      if (answered) {
        if (opt.id === question.correctId) extraClass = 'option-correct';
        else if (opt.id === selectedOptionId) extraClass = 'option-wrong';
      }
      return el(
        'button',
        {
          class: `btn btn-option ${extraClass}`,
          type: 'button',
          disabled: answered,
          onClick: () => selectOption(opt.id),
        },
        opt.label
      );
    });

    const feedback = answered
      ? el(
          'p',
          { class: selectedOptionId === question.correctId ? 'form-success' : 'form-error' },
          selectedOptionId === question.correctId
            ? '✅ 答對了！'
            : `❌ 答錯了，正確答案是：${question.options.find((o) => o.id === question.correctId).label}`
        )
      : null;

    return el('div', { class: 'view view-quiz' }, [
      renderHeader(`第 ${currentIndex + 1} / ${questions.length} 題`),
      el('div', { class: 'card quiz-stats' }, [
        el('span', {}, `答對：${correctCount}`),
        el('span', {}, `答錯：${wrongCount}`),
        el('span', {}, `正確率：${accuracy}%`),
      ]),
      el('div', { class: 'card quiz-question' }, [
        el('p', { class: 'quiz-mode-label' }, MODE_LABELS[selectedMode]),
        el('h3', { class: 'quiz-prompt' }, question.promptText),
        el('div', { class: 'quiz-options' }, optionButtons),
        feedback,
        answered
          ? el(
              'div',
              { class: 'form-actions' },
              [
                el(
                  'button',
                  { class: 'btn btn-primary', type: 'button', onClick: nextQuestion },
                  currentIndex < questions.length - 1 ? '下一題' : '查看結果'
                ),
              ]
            )
          : null,
      ]),
    ]);
  }

  function renderResult() {
    const total = questions.length;
    const accuracy = total ? Math.round((correctCount / total) * 100) : 0;

    return el('div', { class: 'view view-quiz' }, [
      renderHeader('測驗結果'),
      el('div', { class: 'card result-card' }, [
        el('h3', { class: 'card-title' }, '測驗完成！'),
        el('p', { class: 'result-score' }, `${correctCount} / ${total}`),
        el('p', { class: 'hint-text' }, `正確率：${accuracy}%（答對 ${correctCount} 題、答錯 ${wrongCount} 題）`),
        el('div', { class: 'form-actions' }, [
          el('button', { class: 'btn btn-primary', type: 'button', onClick: restartQuiz }, '再測驗一次'),
          el('button', { class: 'btn btn-secondary', type: 'button', onClick: () => navigate('review') }, '前往錯題複習'),
          el('button', { class: 'btn btn-ghost', type: 'button', onClick: () => navigate('home') }, '返回首頁'),
        ]),
      ]),
    ]);
  }

  function renderAll() {
    clear(container);
    let view;
    if (screen === 'setup') view = renderSetup();
    else if (screen === 'question') view = renderQuestion();
    else view = renderResult();
    container.appendChild(view);
  }

  renderAll();
}
