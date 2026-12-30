import Anthropic from '@anthropic-ai/sdk';
import { betaTool } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { all, one, run, site, freeSlots, priceItems, book, localDate, localTime, Oops } from './db.js';
import { emit } from './live.js';

const hasKey = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE);
const client = hasKey ? new Anthropic({ timeout: 60_000 }) : null;
export const aiMode = () => (client ? 'claude' : 'basic');
const money = n => n.toLocaleString('ru-RU').replace(/\u00a0/g, ' ') + ' сум';

const SYSTEM = () => { const s = site(); return `Ты администратор автомойки «${s.settings.name}» в Ташкенте. Отвечаешь клиентам в чате и в Telegram: про услуги, цены, адрес, и записываешь на мойку.

Работаем каждый день с 8:00 до 21:00, три бокса. Адрес: ${s.settings.address}. Как доехать: ${s.settings.route}${s.settings.phone ? ` Телефон: ${s.settings.phone}.` : ''}

Пиши коротко и по-человечески, на языке клиента, без разметки: одно-три предложения.
Цены и время бери только из инструментов. Если клиент сказал «вечером», это 17:00–21:00, «утром» 8:00–12:00, «днём» 12:00–17:00: предложи два-три ближайших свободных времени.
Для записи нужны услуга, день и время, имя и телефон. Спрашивай только то, чего не хватает. Если клиент просит просто «помыть машину», это мойка кузова. Записывай через create_booking, когда всё известно и клиент выбрал время; не говори, что запись создана, пока инструмент это не подтвердил.
Чего нет в инструментах и в этом описании, того ты не знаешь: не придумывай, вызови ask_owner и скажи, что передал вопрос владельцу.`; };

export function askOwner(chat, channel, text, contact = '') { run('INSERT INTO questions(channel,chat_id,text,contact,created_at) VALUES(?,?,?,?,?)', channel, chat, String(text).slice(0, 600), String(contact).slice(0, 80), Date.now()); emit('staff', 'questions'); }

const tools = (chat, channel) => {
  const T = (name, description, properties, required, fn) => betaTool({ name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false }, run: async a => { try { return JSON.stringify(await fn(a)); } catch (e) { if (e instanceof Oops) return JSON.stringify({ error: e.message }); throw e; } } });
  const ids = { type: 'array', items: { type: 'integer' }, description: 'id услуг из get_services' }, date = { type: 'string', description: 'Дата ГГГГ-ММ-ДД' };
  return [
    T('get_services', 'Список услуг с id, ценами, длительностью и действующими акциями.', {}, [], () => { const s = site(); return { services: s.services.map(x => ({ id: x.id, name: x.name, price: x.price, price_is_from: !!x.price_from, minutes: x.minutes, descr: x.descr })), promos: s.promos }; }),
    T('get_free_slots', 'Свободное время начала на дату для выбранных услуг. Учитывает три бокса и длительность.', { service_ids: ids, date }, ['service_ids', 'date'], a => { const it = priceItems(a.service_ids); return { free: freeSlots(a.date, it.reduce((s, x) => s + x.minutes, 0)), total: it.reduce((s, x) => s + x.price, 0) }; }),
    T('create_booking', 'Создаёт запись. Вызывай, только когда клиент выбрал время и назвал имя и телефон.', { service_ids: ids, date, time: { type: 'string', description: 'ЧЧ:ММ из get_free_slots' }, name: { type: 'string' }, phone: { type: 'string' }, car: { type: 'string', description: 'Марка или номер, если назвали' } }, ['service_ids', 'date', 'time', 'name', 'phone'], a => { const o = book({ services: a.service_ids, date: a.date, time: a.time, client: a.name, phone: a.phone, car: a.car, source: channel === 'tg' ? 'telegram' : 'ai' }); emit('staff', 'orders'); emit('site', 'slots'); return { ok: true, number: o.id, date: o.date, time: o.time, total: o.total }; }),
    T('ask_owner', 'Передаёт владельцу вопрос, на который нет ответа в инструментах и описании.', { question: { type: 'string' }, contact: { type: 'string', description: 'Имя или телефон, если известны' } }, ['question'], a => { askOwner(chat, channel, a.question, a.contact); return { ok: true }; }),
  ];
};

const load = id => { const c = one('SELECT * FROM chats WHERE id=?', id); return c ? { log: JSON.parse(c.log), api: JSON.parse(c.api), state: JSON.parse(c.state) } : { log: [], api: [], state: {} }; };
const save = (id, c) => run('INSERT INTO chats(id,log,api,state,updated) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET log=excluded.log,api=excluded.api,state=excluded.state,updated=excluded.updated', id, JSON.stringify(c.log.slice(-200)), JSON.stringify(c.api), JSON.stringify(c.state), Date.now());
export const history = id => load(id).log;
export function ownerReply(q, text) { const c = load(q.chat_id); c.log.push({ who: 'owner', text, at: Date.now() }); c.state.owner = [...(c.state.owner ?? []), text]; save(q.chat_id, c); }

const busyChats = new Map();
export function chat(id, channel, text) { const p = (busyChats.get(id) ?? Promise.resolve()).then(() => turn(id, channel, text)); const q = p.catch(() => {}); busyChats.set(id, q); q.then(() => { if (busyChats.get(id) === q) busyChats.delete(id); }); return p; }

async function turn(id, channel, text) {
  const c = load(id); text = String(text).trim().slice(0, 1500); c.log.push({ who: 'client', text, at: Date.now() }); let answer;
  if (client) try {
    // Новый день разговора начинаем с чистого листа: история только дописывается, старые ходы не редактируются
    if (c.api.length > 60) c.api = [];
    const wd = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', timeZone: 'Asia/Tashkent' }).format(Date.now()); const own = c.state.owner?.length ? `\nВладелец уже ответил этому клиенту: ${c.state.owner.join(' / ')}` : ''; c.state.owner = [];
    const runner = client.beta.messages.toolRunner({ model: 'claude-opus-5-6', max_tokens: 16000, max_iterations: 8, thread: false, output_config: { effort: 'low' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', cache_control: { type: 'ephemeral' }, system: c.state.system ??= SYSTEM(), tools: tools(id, channel), messages: [...c.api, { role: 'user', content: `[Сейчас ${wd}, ${localDate()}, ${localTime(Date.now())}${own}]\n${text}` }] });
    const m = await runner.runUntilDone(); answer = m.stop_reason === 'refusal' ? '' : m.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    if (answer) { const msgs = runner.params.messages, last = msgs.at(-1); c.api = last?.role === 'assistant' ? msgs : [...msgs, { role: 'assistant', content: m.content }]; } else { c.api = []; askOwner(id, channel, text); answer = 'Этот вопрос я передал владельцу, он ответит здесь же.'; }
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) console.error('ИИ: лимит запросов'); else if (e instanceof Anthropic.APIError) console.error('ИИ: ошибка API', e.status); else if (e instanceof Anthropic.AnthropicError) console.error('ИИ: нет связи'); else console.error('ИИ:', e);
    c.api = []; delete c.state.system;
  }
  answer ||= basic(c, id, channel, text); c.log.push({ who: 'bot', text: answer, at: Date.now() }); save(id, c); return answer;
}

/* Запасной режим без ключа API: понимает услуги, цены, адрес, дату и время, доводит запись до конца. Остальное передаёт владельцу. */
const WORDS = [[/комплекс|кузов и салон/, 'complex'], [/химчист|салон/, 'interior'], [/полиров/, 'polish'], [/двигател|мотор/, 'engine'], [/диагност/, 'diag'], [/(?<![а-яё])(?:шин|колес|колёс|диск)/, 'tyres'], [/тормоз|колодк/, 'brakes'], [/покрас|рихтов/, 'body'], [/(?<![а-яё])(?:фар|оптик|свет)/, 'optics'], [/подвеск|ходов/, 'suspension'], [/помы|мойк|мыть|кузов/, 'wash']];
export function parseWhen(t, now = Date.now()) {
  const r = {}; if (/послезавтра/.test(t)) r.date = localDate(now + 1728e5); else if (/завтра/.test(t)) r.date = localDate(now + 864e5); else if (/сегодня|сейчас/.test(t)) r.date = localDate(now);
  const d = t.match(/(?:^|\D)(\d{1,2})[.](\d{2})(?!\d)/); if (d && +d[2] >= 1 && +d[2] <= 12 && +d[1] <= 31 && !r.date) { const y = localDate(now).slice(0, 4), s = `${y}-${d[2]}-${d[1].padStart(2, '0')}`; r.date = s < localDate(now) ? `${+y + 1}${s.slice(4)}` : s; }
  const h = t.match(/(?:^|\D)([01]?\d|2[0-3]):([0-5]\d)/) || t.match(/(?:^|\s)(?:в|на|к)\s+([01]?\d|2[0-3])(?![\d.:])/); if (h) r.time = `${String(h[1]).padStart(2, '0')}:${h[2] ?? '00'}`;
  if (/вечер/.test(t)) { r.part = [17, 21]; if (h && +h[1] < 9) r.time = `${+h[1] + 12}:${h[2] ?? '00'}`; } else if (/утр/.test(t)) r.part = [8, 12]; else if (/дн[её]м|обед/.test(t)) r.part = [12, 17]; return r;
}
function basic(c, id, channel, raw) {
  const t = raw.toLowerCase(), s = site(), b = c.state.b ??= {}; const w = parseWhen(t), ph = raw.match(/\+?\d[\d\s()-]{7,}\d/); const hit = WORDS.filter(([r]) => r.test(t)).map(x => x[1]); const svc = s.services.filter(x => hit.includes(x.scene) && !(x.scene === 'wash' && hit.length > 1));
  const price = /сколько|(?<![а-яё])цен(?!тр)|стоит|прайс|услуг/.test(t), want = /запис|запиш|хочу|можно|помы|заброни/.test(t) || w.date || w.time;
  if (!b.on && /адрес|где вы|наход|доехать|как проехать/.test(t)) return `${s.settings.address}. ${s.settings.route}`;
  if (!b.on && /работаете|график|до скольк|во скольк/.test(t)) return 'Работаем каждый день с 8:00 до 21:00. На какое время записать?';
  if (price && !w.date) { const l = svc.length ? svc : s.services.filter(x => x.kind === 'wash'); return l.map(x => `${x.name}: ${x.price_from ? 'от ' : ''}${money(x.price)}, ${x.minutes} мин`).join('\n') + '\nНа какой день записать?'; }
  if (/отмен|не надо|передумал/.test(t) && b.on) { c.state.b = {}; return 'Хорошо, не записываю. Если понадобится, я здесь.'; }
  if (!b.on && !want && !svc.length) { if (/привет|здравств|салом|салам|добрый/.test(t) && t.length < 40) return `Здравствуйте! Это ${s.settings.name}. Подскажу цены и запишу на мойку. Когда удобно приехать?`; askOwner(id, channel, raw); return 'Точного ответа у меня нет, передал вопрос владельцу. Он ответит здесь же.'; }
  b.on = true; if (svc.length) b.ids = svc.map(x => x.id); b.ids ??= [s.services.find(x => x.scene === 'wash')?.id ?? s.services[0].id]; if (w.date) b.date = w.date; if (w.part) b.part = w.part; if (w.time) { b.time = w.time; b.date ??= localDate(); }
  if (ph) { b.phone = ph[0]; const n = raw.replace(ph[0], ' ').replace(/меня зовут|зовут|имя|телефон|номер|мой|это|я\s/gi, ' ').match(/[A-Za-zА-Яа-яЁёЎўҚқҒғҲҳ']{2,}/); if (n) b.name = n[0]; } else if (b.asked === 'name' && /^[\p{L}' -]{2,40}$/u.test(raw)) b.name = raw;
  if (!b.date) return 'На какой день записать: сегодня, завтра или другую дату?';
  try {
    const items = priceItems(b.ids), free = freeSlots(b.date, items.reduce((a, x) => a + x.minutes, 0)), sum = items.reduce((a, x) => a + x.price, 0), what = items.map(x => x.name).join(' + '); const day = b.date.split('-').reverse().slice(0, 2).join('.');
    if (!free.length) { delete b.date; delete b.time; return `На ${day} свободного времени уже нет. Какой другой день подойдёт?`; }
    if (!b.time || !free.includes(b.time)) { const p = b.part ? free.filter(x => +x.slice(0, 2) >= b.part[0] && +x.slice(0, 2) < b.part[1]) : free, l = p.length ? p : free, st = Math.max(1, Math.floor(l.length / 3)), pick = [l[0], l[st], l[st * 2]].filter((x, i, a) => x && a.indexOf(x) === i); const was = b.time; delete b.time; return `${was ? `${was} занято. ` : ''}${what}, ${money(sum)}. ${day} свободно: ${pick.join(', ')}. Какое время подходит?`; }
    if (!b.phone) { b.asked = 'phone'; return `Держу ${day} в ${b.time}: ${what}, ${money(sum)}. Напишите имя и телефон.`; }
    if (!b.name) { b.asked = 'name'; return 'Как вас зовут?'; }
    const o = book({ services: b.ids, date: b.date, time: b.time, client: b.name, phone: b.phone, source: channel === 'tg' ? 'telegram' : 'ai' }); emit('staff', 'orders'); emit('site', 'slots'); c.state.b = {}; return `Готово, ${o.client}! Запись №${o.id}: ${day} в ${o.time}, ${what}, ${money(o.total)}. Ждём вас.`;
  } catch (e) { if (!(e instanceof Oops)) throw e; delete b.time; return `${e.message}. Какое время подойдёт?`; }
}
