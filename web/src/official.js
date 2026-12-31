/**
 * Официальный плеер Spotify: песню отдаёт страница правообладателя, на сайте её файла нет.
 * Полоска плеера по правилам Spotify остаётся видимой. Скрипт загружается только после входа в бокс.
 */
export const OFFICIAL = [
  { title: 'Nine Thou (Superstars Remix)', artist: 'Styles of Beyond', sp: '1tecfydTJfh9cKUJV4d3vo', main: true },
  { title: 'Do Ya Thing', artist: 'P$C feat. Young Dro', sp: '0mnKMVxj1CEW5EnpwrUzPS' },
  { title: 'Sets Go Up', artist: 'Juvenile feat. Wacko', sp: '083NbPKjyzaXqtpTR8soAK' },
  { title: 'Fired Up', artist: 'Hush', sp: '5gEg7KrsqXxUlgIkuhwVou' },
  { title: 'B-Side Wins Again', artist: 'DJ Spooky, Dave Lombardo', sp: '22nmAeLegd01yEg1enaeuf' },
  { title: 'Shapeshifter', artist: 'Celldweller feat. Styles of Beyond', sp: '0lh9SN28AiSNGLZFz4KBF0' },
];
let api; const load = () => api ??= new Promise((ok, no) => { const s = document.createElement('script'); window.onSpotifyIframeApiReady = ok; s.src = 'https://open.spotify.com/embed/iframe-api/v1'; s.async = true; s.onerror = () => no(new Error('нет связи с плеером')); setTimeout(() => no(new Error('плеер не ответил')), 12000); document.head.append(s); });

/** on: started() заиграла, ended() закончилась, failed() недоступна, paused(да/нет) нажали паузу в самом плеере */
export function createOfficial(box, on) {
  let n = 0, p = null, want = false, ready = false, begun = false;
  const drop = () => { try { p?.destroy(); } catch { /* плеер уже убран */ } p = null; ready = false; box.innerHTML = ''; };
  const go = () => { if (ready && want) begun ? p.resume() : p.play(); };
  async function play(t) {
    const my = ++n, live = () => my === n; want = true; begun = false; drop(); box.hidden = false; document.body.classList.add('official');
    const late = setTimeout(() => { if (live() && !ready) on.failed(); }, 13000); let a; try { a = await load(); } catch { clearTimeout(late); if (live()) on.failed(); return; } if (!live()) return clearTimeout(late);
    a.createController(box.appendChild(document.createElement('div')), { uri: `spotify:track:${t.sp}`, width: '100%', height: 80 }, c => {
      if (!live()) return c.destroy(); p = c; let done = false, was = false; c.addListener('ready', () => { clearTimeout(late); if (live()) { ready = true; go(); } });
      c.addListener('playback_update', ({ data: e }) => { if (!live() || done || !e.duration) return; if (e.position > 0 && !begun) { begun = true; on.started(); } if (begun && e.position >= e.duration - 350) { done = true; return on.ended(); } if (begun && !e.isBuffering && e.isPaused !== was) { was = e.isPaused; want = !was; on.paused(was); } });
    });
  }
  return { play, stop() { n++; want = false; drop(); box.hidden = true; document.body.classList.remove('official'); }, pause() { want = false; if (ready) p.pause(); }, resume() { want = true; go(); } };
}
