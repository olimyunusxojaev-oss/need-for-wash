/**
 * Официальные плееры Spotify и YouTube: песню отдаёт страница правообладателя, на сайте её файла нет.
 * Плеер по правилам обеих площадок остаётся видимым. Скрипты площадок загружаются только после входа в бокс.
 */
export const OFFICIAL = [
  { title: 'Nine Thou (Superstars Remix)', artist: 'Styles of Beyond', sp: '1tecfydTJfh9cKUJV4d3vo', main: true },
  { title: 'Do Ya Thing', artist: 'P$C feat. Young Dro', sp: '0mnKMVxj1CEW5EnpwrUzPS' },
  { title: 'In A Hood Near You', artist: 'Suni Clay', yt: 'bj7VCaNMQIY' },
  { title: 'Sets Go Up', artist: 'Juvenile feat. Wacko', sp: '083NbPKjyzaXqtpTR8soAK' },
  { title: 'Fired Up', artist: 'Hush', yt: '7sLHlg_VW2A' },
  { title: 'B-Side Wins Again', artist: 'DJ Spooky, Dave Lombardo', yt: 'aAd9r4SCOjg' },
  { title: 'Shapeshifter', artist: 'Celldweller feat. Styles of Beyond', sp: '0lh9SN28AiSNGLZFz4KBF0' },
];
const apis = {}, SRC = { sp: ['https://open.spotify.com/embed/iframe-api/v1', 'onSpotifyIframeApiReady', a => a], yt: ['https://www.youtube.com/iframe_api', 'onYouTubeIframeAPIReady', () => window.YT] };
const load = k => apis[k] ??= new Promise((ok, no) => { const [src, cb, get] = SRC[k], s = document.createElement('script'); window[cb] = a => ok(get(a)); s.src = src; s.async = true; s.onerror = () => no(new Error('нет связи с плеером')); setTimeout(() => no(new Error('плеер не ответил')), 12000); document.head.append(s); });

/** on: started() заиграла, ended() закончилась, failed() недоступна, paused(да/нет) нажали паузу в самом плеере */
export function createOfficial(box, on) {
  let n = 0, kind = '', p = null, want = false, ready = false, begun = false;
  const drop = () => { try { p?.destroy(); } catch { /* плеер уже убран */ } p = null; kind = ''; ready = false; box.innerHTML = ''; };
  const go = () => { if (!ready || !want) return; if (kind === 'yt') p.playVideo(); else begun ? p.resume() : p.play(); };
  const start = () => { if (!begun) { begun = true; on.started(); } };
  async function play(t) {
    const my = ++n, k = t.sp ? 'sp' : 'yt', live = () => my === n; want = true; begun = false; drop(); kind = k; box.className = k; box.hidden = false; document.body.classList.add('official', k); document.body.classList.remove(k === 'sp' ? 'yt' : 'sp');
    const late = setTimeout(() => { if (live() && !ready) on.failed(); }, 13000); let api; try { api = await load(k); } catch { clearTimeout(late); if (live()) on.failed(); return; } if (!live()) return clearTimeout(late);
    const d = box.appendChild(document.createElement('div')), up = () => { clearTimeout(late); if (live()) { ready = true; go(); } };
    if (k === 'sp') api.createController(d, { uri: `spotify:track:${t.sp}`, width: '100%', height: 80 }, c => {
      if (!live()) return c.destroy(); p = c; let done = false, was = false; c.addListener('ready', up);
      c.addListener('playback_update', ({ data: e }) => { if (!live() || done || !e.duration) return; if (e.position > 0) start(); if (begun && e.position >= e.duration - 350) { done = true; return on.ended(); } if (begun && !e.isBuffering && e.isPaused !== was) { was = e.isPaused; want = !was; on.paused(was); } });
    }); else p = new api.Player(d, { width: '100%', height: 200, videoId: t.yt, playerVars: { playsinline: 1, rel: 0 }, events: { onReady: up, onError: () => { if (live()) on.failed(); }, onStateChange: e => { if (!live()) return; if (e.data === 1) { start(); want = true; on.paused(false); } if (e.data === 2) { want = false; on.paused(true); } if (e.data === 0) on.ended(); } } });
  }
  return { play, stop() { n++; want = false; drop(); box.hidden = true; document.body.classList.remove('official', 'sp', 'yt'); }, pause() { want = false; if (ready) kind === 'yt' ? p.pauseVideo() : p.pause(); }, resume() { want = true; go(); } };
}
