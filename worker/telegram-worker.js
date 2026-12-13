/*
 * Cloudflare Worker: принимает заявку с формы сайта и пересылает её в Telegram.
 *
 * Переменные окружения (Cloudflare → Worker → Settings → Variables and Secrets, тип Secret):
 *   BOT_TOKEN       токен бота от @BotFather
 *   CHAT_ID         id чата, куда слать заявки (ваш личный chat_id)
 *   ALLOWED_ORIGIN  адрес сайта без пути и без «/» в конце, например https://veben88.github.io
 *                   Можно несколько через запятую: https://veben88.github.io,http://localhost:8000
 *
 * Ни токен, ни chat_id в этот файл не вписываются.
 */

// Максимальная длина каждого поля (лишнее обрезается)
const LIMITS = {
  name: 100,
  contact: 150,
  type: 50,
  volume: 100,
  deadline: 30,
  description: 2000,
  link: 500
};

const LABELS = {
  name: 'Имя',
  contact: 'Контакт',
  type: 'Тип проекта',
  volume: 'Объём',
  deadline: 'Дедлайн',
  description: 'Описание',
  link: 'Ссылка'
};

// Тело запроса больше этого размера не читаем
const MAX_BODY_BYTES = 16 * 1024;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = allowedOrigins(env);
    const originOk = origin !== '' && allowed.includes(origin);

    if (request.method === 'OPTIONS') {
      if (!originOk) return json({ ok: false, error: 'origin' }, 403);
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method !== 'POST') {
      return json({ ok: false, error: 'method' }, 405, originOk ? origin : null, { Allow: 'POST, OPTIONS' });
    }

    if (!originOk) return json({ ok: false, error: 'origin' }, 403);

    // Частые ошибки при вставке секретов: пробелы, кавычки, лишний префикс «bot» у токена
    const botToken = String(env.BOT_TOKEN || '').trim().replace(/^["']|["']$/g, '').replace(/^bot/i, '');
    const chatId = String(env.CHAT_ID || '').trim().replace(/^["']|["']$/g, '');
    if (!botToken || !chatId) {
      return json({ ok: false, error: 'config' }, 500, origin);
    }

    const type = request.headers.get('Content-Type') || '';
    if (!type.toLowerCase().includes('application/json')) {
      return json({ ok: false, error: 'content-type' }, 415, origin);
    }

    const declared = Number(request.headers.get('Content-Length') || 0);
    if (declared > MAX_BODY_BYTES) return json({ ok: false, error: 'too-large' }, 413, origin);

    let raw;
    try {
      raw = await request.text();
    } catch (e) {
      return json({ ok: false, error: 'body' }, 400, origin);
    }
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
      return json({ ok: false, error: 'too-large' }, 413, origin);
    }

    let data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return json({ ok: false, error: 'json' }, 400, origin);
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return json({ ok: false, error: 'json' }, 400, origin);
    }

    // Ловушка: поле website заполняют только боты. Отвечаем «успешно», но ничего не отправляем.
    if (clean(data.website, 200) !== '') {
      return json({ ok: true }, 200, origin);
    }

    const fields = {};
    for (const key of Object.keys(LIMITS)) fields[key] = clean(data[key], LIMITS[key]);

    if (!fields.name || !fields.contact) {
      return json({ ok: false, error: 'required' }, 400, origin);
    }

    const lines = ['<b>Новая заявка с сайта</b>', ''];
    for (const key of Object.keys(LIMITS)) {
      if (fields[key]) lines.push('<b>' + LABELS[key] + ':</b> ' + escapeHtml(fields[key]));
    }

    let tg;
    try {
      tg = await fetch('https://api.telegram.org/bot' + botToken + '/sendMessage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: lines.join('\n'),
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true }
        })
      });
    } catch (e) {
      return json({ ok: false, error: 'telegram' }, 502, origin);
    }

    if (!tg.ok) {
      // В лог и в ответ идут только код и описание ошибки Telegram: ни токена, ни текста заявки.
      // 401 Unauthorized — неверный BOT_TOKEN; 400 chat not found — неверный CHAT_ID;
      // 403 Forbidden — бот не может писать в этот чат (не нажали Start или указан id бота).
      let reason = '';
      try { reason = String((await tg.json()).description || '').slice(0, 200); } catch (e) { reason = ''; }
      console.log('Telegram API error ' + tg.status + ': ' + reason);
      return json({ ok: false, error: 'telegram', telegram_status: tg.status, telegram_error: reason }, 502, origin);
    }

    return json({ ok: true }, 200, origin);
  }
};

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

// Строка без управляющих символов, обрезанная до max символов
function clean(value, max) {
  if (value == null) return '';
  let s = String(value)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  const chars = Array.from(s);
  if (chars.length > max) s = chars.slice(0, max - 1).join('') + '…';
  return s;
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function json(body, status, origin, extra) {
  const headers = Object.assign(
    { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    origin ? corsHeaders(origin) : { Vary: 'Origin' },
    extra || {}
  );
  return new Response(JSON.stringify(body), { status, headers });
}
