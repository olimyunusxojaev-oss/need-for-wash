// Живые обновления в демо: события ходят между вкладками одного браузера
const bus = 'BroadcastChannel' in globalThis ? new BroadcastChannel('nfw-live') : null, open = new Set();
const deliver = ({ room, type, data }) => { for (const s of open) if (s.room === room) s.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data) })); };
if (bus) bus.onmessage = e => deliver(e.data);
export const join = () => {}, emit = (room, type, data = {}) => { bus?.postMessage({ room, type, data }); setTimeout(() => deliver({ room, type, data })); };
export class DemoEvents extends EventTarget { constructor(u) { super(); this.room = u.endsWith('/live') ? 'staff' : 'site'; open.add(this); setTimeout(() => this.onopen?.()); } close() { open.delete(this); } }
