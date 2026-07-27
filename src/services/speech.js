// 英文發音服務：封裝 Web Speech API（SpeechSynthesisUtterance）

let cachedVoices = [];

function refreshVoices() {
  if (!isSupported()) return;
  cachedVoices = window.speechSynthesis.getVoices() || [];
}

export function isSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

if (isSupported()) {
  refreshVoices();
  // 部分瀏覽器（如 Chrome）語音清單是非同步載入的，需監聽此事件
  window.speechSynthesis.onvoiceschanged = refreshVoices;
}

/** 從可用語音中挑選最適合的英文語音，優先選擇 en-US，其次 en-GB */
function pickEnglishVoice() {
  if (!cachedVoices.length) refreshVoices();
  const enUS = cachedVoices.find((v) => v.lang === 'en-US');
  if (enUS) return enUS;
  const enGB = cachedVoices.find((v) => v.lang === 'en-GB');
  if (enGB) return enGB;
  const anyEnUS = cachedVoices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en-us'));
  if (anyEnUS) return anyEnUS;
  const anyEnGB = cachedVoices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en-gb'));
  if (anyEnGB) return anyEnGB;
  const anyEnglish = cachedVoices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
  return anyEnglish || null;
}

/**
 * 播放英文單字／句子發音。播放前會先取消尚未完成的語音。
 * @param {string} textToSpeak
 */
export function speakEnglish(textToSpeak) {
  if (!isSupported()) {
    console.warn('此瀏覽器不支援語音合成功能');
    return;
  }
  const content = (textToSpeak || '').trim();
  if (!content) return;

  // 取消前一個尚未完成的語音，避免疊加播放
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(content);
  utterance.lang = 'en-US';
  const voice = pickEnglishVoice();
  if (voice) utterance.voice = voice;

  window.speechSynthesis.speak(utterance);
}
