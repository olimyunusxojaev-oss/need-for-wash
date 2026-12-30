import { chat } from './ai.js';
const token = process.env.TELEGRAM_BOT_TOKEN; const api = (m, b, ms = 40000) => fetch(`https://api.telegram.org/bot${token}/${m}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), signal: AbortSignal.timeout(ms) }).then(r => r.json());
export const tgOn = !!token; let username = ''; export const tgName = () => username;
export const tgSend = (chatId, text) => token ? api('sendMessage', { chat_id: chatId.replace(/^tg:/, ''), text }) : Promise.resolve();
export async function startTelegram() {
  if (!token) return; let offset = 0;
  try { const me = await api('getMe', {}); if (!me.ok) { console.error('Telegram: токен не подошёл'); return; } username = me.result.username; console.log(`Telegram-бот: https://t.me/${username}`); } catch { console.error('Telegram: нет связи, пробую дальше'); }
  for (;;) try {
    const u = await api('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] }); if (!u.ok) { await new Promise(r => setTimeout(r, 5000)); continue; }
    for (const x of u.result) { offset = x.update_id + 1; const m = x.message; if (!m?.chat || m.chat.type !== 'private') continue; const id = 'tg:' + m.chat.id;
      (async () => { if (!m.text) return tgSend(id, 'Пока понимаю только текст. Напишите, когда хотите приехать.'); if (m.text === '/start') return tgSend(id, 'Здравствуйте! Это администратор мойки. Подскажу цены и запишу на удобное время. Когда хотите приехать?'); await api('sendChatAction', { chat_id: m.chat.id, action: 'typing' }); await tgSend(id, await chat(id, 'tg', m.text)); })().catch(e => console.error('Telegram:', e.name)); }
  } catch { await new Promise(r => setTimeout(r, 4000)); }
}
