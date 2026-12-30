import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = process.env.BOKS_DATA || path.join(ROOT, 'data');
fs.mkdirSync(path.join(DATA, 'uploads', 'private'), { recursive: true }); fs.mkdirSync(path.join(DATA, 'uploads', 'public'), { recursive: true });
export const db = new DatabaseSync(path.join(DATA, 'boks21.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS services(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, price INTEGER NOT NULL, price_from INTEGER NOT NULL DEFAULT 0, minutes INTEGER NOT NULL, descr TEXT NOT NULL DEFAULT '', scene TEXT NOT NULL DEFAULT 'wash', active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS promos(id INTEGER PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', percent INTEGER NOT NULL DEFAULT 0, service_id INTEGER, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS photos(id INTEGER PRIMARY KEY, url TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY, name TEXT NOT NULL, car TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, stars INTEGER NOT NULL DEFAULT 5, demo INTEGER NOT NULL DEFAULT 0, visible INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, role TEXT NOT NULL, login TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', pay_type TEXT NOT NULL DEFAULT 'percent', pay_value INTEGER NOT NULL DEFAULT 30, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, exp INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, client TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', car TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT 'site', status TEXT NOT NULL DEFAULT 'booked', start_at INTEGER NOT NULL, minutes INTEGER NOT NULL, box INTEGER, washer_id INTEGER, started_at INTEGER, finished_at INTEGER, client_where TEXT NOT NULL DEFAULT '', total INTEGER NOT NULL DEFAULT 0, earn INTEGER NOT NULL DEFAULT 0, photo TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS orders_start ON orders(start_at);
CREATE UNIQUE INDEX IF NOT EXISTS one_car_per_box ON orders(box) WHERE status='working';
CREATE TABLE IF NOT EXISTS order_items(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, service_id INTEGER, name TEXT NOT NULL, price INTEGER NOT NULL, minutes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS questions(id INTEGER PRIMARY KEY, channel TEXT NOT NULL, chat_id TEXT NOT NULL, text TEXT NOT NULL, contact TEXT NOT NULL DEFAULT '', answer TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY, log TEXT NOT NULL DEFAULT '[]', api TEXT NOT NULL DEFAULT '[]', state TEXT NOT NULL DEFAULT '{}', updated INTEGER NOT NULL);`);

export const all = (q, ...a) => db.prepare(q).all(...a), one = (q, ...a) => db.prepare(q).get(...a), run = (q, ...a) => db.prepare(q).run(...a);
export const tx = f => { db.exec('BEGIN IMMEDIATE'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
export const hashPass = p => { const s = randomBytes(16); return s.toString('hex') + ':' + scryptSync(p, s, 32).toString('hex'); };
export const checkPass = (p, h) => { const [s, k] = h.split(':'); return timingSafeEqual(scryptSync(p, Buffer.from(s, 'hex'), 32), Buffer.from(k, 'hex')); };
export const sha = t => createHash('sha256').update(t).digest('hex');
export class Oops extends Error { constructor(m, code = 400) { super(m); this.code = code; } }

/* Ташкент живёт без перевода часов: UTC+5 */
const TZ = 5 * 3600e3, DAY = 864e5;
export const OPEN = 8 * 60, CLOSE = 21 * 60, BOXES = 3, STEP = 30;
export const localDate = (ts = Date.now()) => new Date(ts + TZ).toISOString().slice(0, 10);
export const localTime = ts => new Date(ts + TZ).toISOString().slice(11, 16);
export const toTs = (date, time) => { if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(time)) throw new Oops('Неверная дата или время'); const t = Date.parse(`${date}T${time}:00Z`) - TZ; if (Number.isNaN(t)) throw new Oops('Неверная дата или время'); return t; };
export const dayRange = d => { const a = toTs(d, '00:00'); return [a, a + DAY]; };

const SETTINGS = {
  name: 'Need for Wash', tagline: 'Детейлинг и сервис на Чиланзаре', hero: 'Выезжай легендой', about: 'Три бокса, живой мастер на каждой машине и свет, под которым видно всё. Работаем каждый день с 8:00 до 21:00.',
  address: 'Ташкент, Чиланзарский район', route: 'Метро «Чиланзар», дальше 5 минут на машине. Заезд со двора, над воротами светятся голубые стрелки.', phone: '', map: 'https://yandex.uz/maps/?text=' + encodeURIComponent('Ташкент, метро Чиланзар'), telegram: '', music: '',
};
const SERVICES = [
  ['wash', 'Мойка кузова', 60000, 0, 30, 'Активная пена, ручная мойка, сушка турбиной.', 'wash'], ['wash', 'Комплекс: кузов и салон', 120000, 0, 60, 'Кузов под пеной, салон под пылесосом и влажной уборкой.', 'complex'],
  ['wash', 'Химчистка салона', 450000, 0, 240, 'Пар и экстрактор: сиденья, потолок, ковры, двери.', 'interior'], ['wash', 'Полировка кузова', 700000, 0, 300, 'Убираем паутинку и возвращаем глубину цвета.', 'polish'], ['wash', 'Мойка двигателя', 90000, 0, 40, 'Закрываем электрику, моем под низким давлением, сушим.', 'engine'],
  ['repair', 'Компьютерная диагностика', 100000, 1, 30, 'Читаем ошибки всех блоков и объясняем человеческим языком.', 'diag'], ['repair', 'Шины и диски', 160000, 1, 60, 'Снятие, шиномонтаж, балансировка четырёх колёс.', 'tyres'], ['repair', 'Тормоза', 180000, 1, 90, 'Замена колодок и проверка дисков на одной оси.', 'brakes'],
  ['repair', 'Кузов и покраска', 600000, 1, 360, 'Один элемент: рихтовка, подбор цвета, лак.', 'body'], ['repair', 'Свет и оптика', 150000, 1, 60, 'Полировка фар, замена ламп, регулировка луча.', 'optics'], ['repair', 'Подвеска', 200000, 1, 120, 'Осмотр на подъёмнике и замена изношенных деталей.', 'suspension'],
];
if (!one('SELECT 1 FROM services')) tx(() => {
  for (const [k, v] of Object.entries(SETTINGS)) run('INSERT OR IGNORE INTO settings VALUES(?,?)', k, v);
  SERVICES.forEach((s, i) => run('INSERT INTO services(kind,name,price,price_from,minutes,descr,scene,sort) VALUES(?,?,?,?,?,?,?,?)', ...s, i));
  run('INSERT INTO promos(title,text,percent,service_id) VALUES(?,?,?,?)', 'Утренний заезд', 'Комплекс дешевле на 10%', 10, 2);
  for (const r of [['Азиз', 'Cobalt', 'Записался с телефона, пока стоял в пробке. Приехал, бокс уже ждал.', 5], ['Дилноза', 'Tracker', 'После химчистки салон пахнет чистотой, а не освежителем.', 5], ['Тимур', 'Malibu', 'Полировка вернула цвет, про который я забыл.', 5]]) run('INSERT INTO reviews(name,car,text,stars,demo) VALUES(?,?,?,?,1)', ...r);
  const lines = ['Доступы Need for Wash, созданы при первом запуске. Файл лежит только у вас, в репозиторий не попадает.', ''];
  for (const [role, login, name, pt, pv] of [['admin', 'admin', 'Владелец', 'percent', 0], ['washer', 'sardor', 'Сардор', 'percent', 30], ['washer', 'jasur', 'Жасур', 'fixed', 25000]]) { const p = randomBytes(6).toString('base64url'); run('INSERT INTO users(role,login,pass,name,pay_type,pay_value) VALUES(?,?,?,?,?,?)', role, login, hashPass(p), name, pt, pv); lines.push(`${role === 'admin' ? 'Админка  /admin ' : 'Мойщик   /washer'}  логин: ${login}  пароль: ${p}`); }
  fs.writeFileSync(path.join(DATA, 'accounts.txt'), lines.join('\r\n') + '\r\n');
});

run("UPDATE settings SET value=? WHERE key='name' AND value='BOKS 21'", SETTINGS.name); // прежнее рабочее имя
run("UPDATE settings SET value=? WHERE key='hero' AND value='Заезжай грязным. Выезжай легендой.'", SETTINGS.hero); // прежний заголовок
export const settings = () => Object.fromEntries(all('SELECT * FROM settings').map(r => [r.key, r.value]));
export const SETTING_KEYS = Object.keys(SETTINGS);
export const site = () => ({ settings: settings(), services: all('SELECT id,kind,name,price,price_from,minutes,descr,scene FROM services WHERE active=1 ORDER BY sort,id'), promos: all('SELECT id,title,text,percent,service_id FROM promos WHERE active=1'), photos: all('SELECT id,url,caption FROM photos ORDER BY id DESC'), reviews: all('SELECT id,name,car,text,stars,demo FROM reviews WHERE visible=1 ORDER BY id DESC') });

export function priceItems(ids) {
  ids = [...new Set((Array.isArray(ids) ? ids : []).map(Number))]; if (!ids.length) throw new Oops('Выберите хотя бы одну услугу');
  const promos = all('SELECT * FROM promos WHERE active=1 AND percent>0');
  return ids.map(id => { const s = one('SELECT * FROM services WHERE id=? AND active=1', id); if (!s) throw new Oops('Такой услуги нет'); const pc = Math.max(0, ...promos.filter(p => !p.service_id || p.service_id === id).map(p => p.percent)); return { service_id: id, name: s.name, minutes: s.minutes, price: Math.round(s.price * (100 - pc) / 100 / 1000) * 1000 }; });
}
const busy = (a, b, except = 0) => all("SELECT start_at s, start_at+minutes*60000 e FROM orders WHERE id<>? AND (status='booked' OR status='working') AND start_at<? AND start_at+minutes*60000>?", except, b, a);
// Свободно, если в каждый момент работы занято меньше трёх боксов
function fits(a, b, except) { const o = busy(a, b, except); for (const p of [a, ...o.map(x => x.s).filter(x => x > a)]) if (o.filter(x => x.s <= p && x.e > p).length >= BOXES) return false; return true; }
export function freeSlots(date, minutes) { const out = [], now = Date.now(); const [d0] = dayRange(date); for (let m = OPEN; m + minutes <= CLOSE; m += STEP) { const a = d0 + m * 6e4; if (a < now + 5 * 6e4) continue; if (fits(a, a + minutes * 6e4)) out.push(localTime(a)); } return out; }

const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
export function book({ services, date, time, client, phone, car, source = 'site', note }) {
  client = str(client, 60); phone = str(phone, 24); if (!client) throw new Oops('Напишите имя'); if (phone.replace(/\D/g, '').length < 9) throw new Oops('Проверьте номер телефона');
  return tx(() => { const items = priceItems(services), minutes = items.reduce((a, x) => a + x.minutes, 0), ts = toTs(date, time); if (ts > Date.now() + 60 * DAY) throw new Oops('Записываем не дальше чем на 60 дней'); if (!freeSlots(date, minutes).includes(time)) throw new Oops('Это время уже занято, выберите другое', 409); return insertOrder({ items, minutes, ts, client, phone, car: str(car, 60), source, note: str(note, 300) }); });
}
function insertOrder({ items, minutes, ts, client = '', phone = '', car = '', source, note = '' }) { const total = items.reduce((a, x) => a + x.price, 0), id = Number(run('INSERT INTO orders(client,phone,car,source,start_at,minutes,total,note,created_at) VALUES(?,?,?,?,?,?,?,?,?)', client, phone, car, source, ts, minutes, total, note, Date.now()).lastInsertRowid); setItems(id, items); return getOrder(id); }
const setItems = (id, items) => { run('DELETE FROM order_items WHERE order_id=?', id); for (const x of items) run('INSERT INTO order_items(order_id,service_id,name,price,minutes) VALUES(?,?,?,?,?)', id, x.service_id, x.name, x.price, x.minutes); };
const hydrate = o => o && ({ ...o, items: all('SELECT service_id,name,price,minutes FROM order_items WHERE order_id=?', o.id), date: localDate(o.start_at), time: localTime(o.start_at), washer: o.washer_id ? one('SELECT name FROM users WHERE id=?', o.washer_id)?.name : null });
export const getOrder = id => hydrate(one('SELECT * FROM orders WHERE id=?', id));
export const ordersBetween = (a, b) => all("SELECT * FROM orders WHERE (start_at>=? AND start_at<?) OR status='working' ORDER BY start_at DESC", a, b).map(hydrate);
export const earnFor = (u, total) => u.pay_type === 'percent' ? Math.round(total * u.pay_value / 100) : u.pay_type === 'fixed' ? u.pay_value : 0;

export function takeOrder(user, { order_id, services, box, where, client, phone, car }) {
  box = Number(box); if (!(box >= 1 && box <= BOXES)) throw new Oops('Выберите бокс'); if (!['car', 'keys'].includes(where)) throw new Oops('Отметьте, где клиент');
  return tx(() => { if (one("SELECT 1 FROM orders WHERE box=? AND status='working'", box)) throw new Oops(`Бокс ${box} уже занят`, 409); if (one("SELECT 1 FROM orders WHERE washer_id=? AND status='working'", user.id)) throw new Oops('Сначала закончите текущую машину', 409);
    const items = priceItems(services), minutes = items.reduce((a, x) => a + x.minutes, 0), total = items.reduce((a, x) => a + x.price, 0); let o;
    if (order_id) { o = one("SELECT * FROM orders WHERE id=? AND status='booked'", Number(order_id)); if (!o || (o.washer_id && o.washer_id !== user.id)) throw new Oops('Этот заказ уже взяли', 409); setItems(o.id, items); } else o = insertOrder({ items, minutes, ts: Date.now(), client: str(client, 60), phone: str(phone, 24), car: str(car, 60), source: 'walkin' });
    run("UPDATE orders SET status='working',box=?,washer_id=?,started_at=?,start_at=?,client_where=?,minutes=?,total=?,car=CASE WHEN ?<>'' THEN ? ELSE car END WHERE id=?", box, user.id, Date.now(), Date.now(), where, minutes, total, str(car, 60), str(car, 60), o.id); return getOrder(o.id); });
}
export function finishOrder(user, id) { return tx(() => { const o = one("SELECT * FROM orders WHERE id=? AND status='working'", id); if (!o || (user.role !== 'admin' && o.washer_id !== user.id)) throw new Oops('Заказ не найден', 404); const w = one('SELECT * FROM users WHERE id=?', o.washer_id); run("UPDATE orders SET status='done',finished_at=?,earn=? WHERE id=?", Date.now(), earnFor(w, o.total), id); return getOrder(id); }); }
export const earned = (uid, a, b) => { const r = one("SELECT count(*) n, coalesce(sum(earn),0) s, coalesce(sum(total),0) t FROM orders WHERE washer_id=? AND status='done' AND finished_at>=? AND finished_at<?", uid, a, b); return { cars: r.n, earn: r.s, total: r.t }; };
export const monthRange = (ts = Date.now()) => { const d = localDate(ts).slice(0, 7), a = toTs(d + '-01', '00:00'), n = new Date(a + TZ); n.setUTCMonth(n.getUTCMonth() + 1); return [a, n.getTime() - TZ]; };
