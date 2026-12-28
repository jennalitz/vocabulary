// 手寫單字照片辨識服務：縮圖後直接由瀏覽器呼叫 Claude API（不經過任何自建後端）
// API 金鑰由使用者自行輸入、只存在該裝置的 localStorage，絕不可寫進程式碼或 repo。

const MODEL = 'claude-opus-5-6';
const MAX_EDGE = 2576; // 模型可用的最大長邊，更大只會增加上傳流量
const JPEG_QUALITY = 0.9;

const WORDS_SCHEMA = {
  type: 'object',
  properties: {
    words: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          english: { type: 'string' },
          chinese: { type: 'string' },
          example: { type: 'string' },
          uncertain: { type: 'boolean' },
        },
        required: ['english', 'chinese', 'example', 'uncertain'],
        additionalProperties: false,
      },
    },
  },
  required: ['words'],
  additionalProperties: false,
};

const PROMPT = `這張照片是我手寫的英文單字整理，內容為英文單字（或片語）與對應的中文意思，可能有多欄。
請依閱讀順序列出照片中的每一筆單字：
- english：英文單字或片語，不含編號與詞性標記。
- chinese：照片上寫的中文意思，使用繁體中文；同一單字有多個意思時以「；」分隔，可保留詞性。照片上沒寫中文就填空字串，不要自行翻譯。
- example：照片上有寫英文例句才填，否則填空字串，不要自行造句。
- uncertain：字跡模糊、被遮住，或英文疑似拼錯時為 true，否則為 false。
忽略已劃掉的內容、標題、日期與頁碼。每一筆都要列出，不要遺漏。照片中沒有單字時回傳空陣列。`;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('無法讀取這張照片，請改用 JPG 或 PNG 格式。'));
    };
    image.src = url;
  });
}

/** 將照片縮小並轉為 JPEG，回傳不含 data URL 前綴的 base64 */
async function toJpegBase64(file) {
  const image = await loadImage(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY).split(',')[1];
}

function toFriendlyError(Anthropic, err) {
  if (err instanceof Anthropic.AuthenticationError) return new Error('API 金鑰無效或已過期，請重新設定。');
  if (err instanceof Anthropic.PermissionDeniedError) return new Error('這組 API 金鑰沒有使用權限，請檢查金鑰設定。');
  if (err instanceof Anthropic.RateLimitError) return new Error('使用次數過於頻繁，請稍後再試。');
  if (err instanceof Anthropic.APIConnectionError) return new Error('無法連線，請確認手機網路後再試。');
  if (err instanceof Anthropic.APIError) return new Error(`辨識服務發生錯誤（${err.status}）：${err.message}`);
  return err;
}

/**
 * 辨識一張手寫單字照片
 * @param {File} file
 * @param {string} apiKey
 * @param {AbortSignal} signal
 * @returns {Promise<Array<{english: string, chinese: string, example: string, uncertain: boolean}>>}
 */
export async function recognizePhoto(file, apiKey, signal) {
  const data = await toJpegBase64(file);
  // 需要辨識時才載入 SDK，不拖慢一般開啟速度
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

  let response;
  try {
    response = await client.beta.messages.create(
      {
        model: MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: WORDS_SCHEMA } },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
              { type: 'text', text: PROMPT },
            ],
          },
        ],
      },
      { signal }
    );
  } catch (err) {
    throw toFriendlyError(Anthropic, err);
  }

  if (response.stop_reason === 'max_tokens') throw new Error('單字太多，請分成幾張照片拍攝。');
  if (response.stop_reason !== 'end_turn') throw new Error('這張照片無法辨識，請重拍後再試。');

  const text = response.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');
  let words;
  try {
    ({ words } = JSON.parse(text));
  } catch {
    throw new Error('辨識結果格式異常，請再試一次。');
  }
  return words
    .map((w) => ({
      english: w.english.trim(),
      chinese: w.chinese.trim(),
      example: w.example.trim(),
      uncertain: w.uncertain,
    }))
    .filter((w) => w.english || w.chinese);
}
