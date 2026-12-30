// Живые обновления: сервер сам толкает событие во все открытые вкладки (Server-Sent Events)
const rooms = { site: new Set(), staff: new Set() };
export function join(room, req, res) { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }); res.write('retry: 2000\n\n'); rooms[room].add(res); const ping = setInterval(() => res.write(': ping\n\n'), 25000); req.on('close', () => { clearInterval(ping); rooms[room].delete(res); }); }
export function emit(room, type, data = {}) { for (const r of rooms[room]) r.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`); }
