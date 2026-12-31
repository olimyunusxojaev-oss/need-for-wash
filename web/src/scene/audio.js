/**
 * Оригинальный гаражный трек Need for Wash: синтезируется в браузере (WebAudio), 96 BPM, ми минор.
 * Если есть плейлист (папка music или файл из админки), играет он, а синтезированный трек остаётся последним в списке.
 */
export function createAudio() {
  let list = [], idx = 0, playing = true, fails = 0, onTrack = () => {}, el2, ctx, out, music, fx, an, data, timer, el, on = true, step = 0, next = 0, noise, fileUrl = '';
  const bpm = 96, S16 = 60 / bpm / 4, hz = n => 440 * 2 ** ((n - 69) / 12);
  // 16 шагов на такт, 8 тактов формы
  const K = ['x..x..x...x.....', 'x..x....x.x..x..'], SN = ['....x.......x..x', '....x..x....x...'], HH = 'x.xxx.xxx.xxx.xx';
  const BASS = [[28, 0, 0, 28, 0, 0, 31, 0, 28, 0, 0, 26, 0, 0, 24, 0], [28, 0, 0, 28, 0, 35, 0, 33, 0, 0, 31, 0, 26, 0, 27, 0]], STAB = { 0: [[0, [52, 55, 59]], [6, [52, 57, 59]]], 1: [[10, [50, 55, 57]]], 2: [[0, [48, 52, 59]], [7, [48, 55, 57]]], 3: [[3, [51, 54, 57]], [12, [47, 54, 57]]] }, LEAD = [76, 0, 0, 79, 0, 0, 74, 0, 0, 71, 0, 0, 72, 0, 71, 0];
  function init() {
    if (ctx) return; ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); const c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5; out.connect(c); c.connect(ctx.destination); an = ctx.createAnalyser(); an.fftSize = 256; data = new Uint8Array(128); music = ctx.createGain(); music.gain.value = 0; music.connect(an); music.connect(out); fx = ctx.createGain(); fx.gain.value = .5; fx.connect(out);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const env = (t, a, d, g, to) => { const n = ctx.createGain(); n.gain.setValueAtTime(.0001, t); n.gain.exponentialRampToValueAtTime(g, t + a); n.gain.exponentialRampToValueAtTime(.0001, t + a + d); n.connect(to); return n; };
  const filt = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  const osc = (type, f, t, d, to, det = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; o.connect(to); o.start(t); o.stop(t + d); return o; };
  const ns = (t, d, to) => { const n = ctx.createBufferSource(); n.buffer = noise; n.connect(to); n.start(t, Math.random(), d); };
  let curve; const drive = to => { curve ??= Float32Array.from({ length: 512 }, (_, i) => Math.tanh((i / 256 - 1) * 4)); const w = ctx.createWaveShaper(); w.curve = curve; w.connect(to); return w; };
  function play(i, t) {
    const bar = Math.floor(i / 16) % 32, s = i % 16, p = bar % 2, intro = bar < 4, brk = bar % 16 === 15, sw = s % 2 ? S16 * .16 : 0; t += sw;
    if (bar > 0) if (K[p][s] === 'x' && !(brk && s > 7)) { const o = osc('sine', 150, t, .34, env(t, .002, .3, .95, music)); o.frequency.exponentialRampToValueAtTime(42, t + .11); ns(t, .02, filt('highpass', 2500, .5, env(t, .001, .018, .2, music))); }
    if (!intro && SN[p][s] === 'x') { ns(t, .2, filt('bandpass', 1900, .7, env(t, .001, .17, s === 15 || s === 7 ? .22 : .62, music))); osc('triangle', 196, t, .12, env(t, .001, .09, .34, music)); }
    if (bar > 0 && HH[s] === 'x') ns(t, .06, filt('highpass', 7800, .8, env(t, .001, s === 6 ? .14 : .035, s % 4 ? .10 : .17, music)));
    if (brk && s > 7) ns(t, .1, filt('bandpass', 900 + s * 260, 2, env(t, .001, .08, .5, music)));
    if (intro && s === 0) { const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.2, t + .25); g.gain.linearRampToValueAtTime(.12, t + 2.2); g.gain.linearRampToValueAtTime(.0001, t + 2.9); g.connect(music); const f = filt('lowpass', 180 + bar * 160, 4, g); f.frequency.linearRampToValueAtTime(340 + bar * 160, t + 2.5); for (const [n, d] of [[28, -8], [40, 8], [47, 5]]) osc('sawtooth', hz(n), t, 2.95, f, d); }
    const b = BASS[p][s]; if (b && bar > 0) { const len = S16 * 2.1, g = env(t, .006, len, .36, music), f = filt('lowpass', intro ? 260 : 760, 5, g); f.frequency.setValueAtTime(intro ? 300 : 1300, t); f.frequency.exponentialRampToValueAtTime(140, t + len); const dr = drive(f); osc('sawtooth', hz(b), t, len + .05, dr, -7); osc('square', hz(b), t, len + .05, dr, 7); osc('sine', hz(b), t, len, env(t, .005, len, .42, music)); }
    for (const [at, ch] of STAB[bar % 4] ?? []) if (at === s) { const f = filt('bandpass', 1300, .9, env(t, .004, .34, .13, music)), dr = drive(f); for (const n of ch) { osc('sawtooth', hz(n), t, .4, dr, -9); osc('sawtooth', hz(n), t, .4, dr, 9); } }
    if (bar >= 16 && bar < 24 && LEAD[s]) { const g = env(t, .01, .36, .055, music); osc('square', hz(LEAD[s] - (bar % 4 === 3 ? 5 : 0)), t, .4, filt('lowpass', 2300, 3, g)); osc('square', hz(LEAD[s]), t + S16 * 3, .4, filt('lowpass', 1200, 3, env(t + S16 * 3, .01, .3, .02, music))); }
    if (s === 0 && bar % 8 === 0) ns(t, 1.6, filt('highpass', 5200, .4, env(t, .004, 1.4, .13, music)));
  }
  function sched() { while (next < ctx.currentTime + .14) { play(step++, next); next += S16; } }
  const api = {
    official: null, get on() { return on; },
    get track() { return list[idx]; }, get index() { return idx; }, get list() { return list; }, get playing() { return playing; },
    setList(l, start = 0, cb) { list = [...l, { title: 'Ночная смена', artist: 'Need for Wash', own: true }]; idx = start % list.length; if (cb) onTrack = cb; },
    pick(i) {
      idx = (i + list.length) % list.length; playing = true; clearInterval(timer); el?.pause(); const t = list[idx], web = t.sp || t.yt; if (!web) api.official?.stop(); onTrack(t, idx); if (!ctx) return;
      if (web) { api.official.play(t); return; }
      if (t.own) { step = 0; next = ctx.currentTime + .1; timer = setInterval(sched, 40); return; }
      if (!el) { el = new Audio(); ctx.createMediaElementSource(el).connect(music); el.onended = () => api.pick(idx + 1); el.onplaying = () => { fails = 0; }; el.onerror = () => { if (++fails <= list.length) api.pick(idx + 1); }; }
      el.src = t.url; el.play().catch(() => {});
    },
    skip() { if (++fails <= list.length) api.pick(idx + 1); }, played() { fails = 0; }, held(v) { playing = !v; },
    next() { api.pick(idx + 1); }, prev() { if (el && list[idx].url && el.currentTime > 4) { el.currentTime = 0; return; } api.pick(idx - 1); },
    pause() { playing = !playing; const t = list[idx]; if (t.sp || t.yt) playing ? api.official.resume() : api.official.pause(); else if (t.own) { clearInterval(timer); if (playing) { next = ctx.currentTime + .1; timer = setInterval(sched, 40); } } else playing ? el?.play().catch(() => {}) : el?.pause(); return playing; },
    levels() { if (!an) return null; an.getByteFrequencyData(data); return data; },
    // стартёр, запуск и две прогазовки: всё из осцилляторов и шума
    rev() { if (!ctx) return; const t = ctx.currentTime, g = ctx.createGain(), f = filt('lowpass', 420, 2, g), d = drive(f); g.connect(fx); g.gain.setValueAtTime(.0001, t); for (let i = 0; i < 6; i++) ns(t + i * .09, .05, filt('bandpass', 700, 3, env(t + i * .09, .004, .05, .3, fx)));
      const K2 = [[.55, 34, .2], [.75, 150, .9], [1.25, 62, .4], [2.6, 74, .42], [4.1, 60, .4], [5.4, 168, .85], [5.85, 222, 1], [6.05, 138, .7], [7.2, 204, 1], [8.1, 96, .5], [9.6, 50, .24], [11.3, 46, .0001]]; for (const [m, det, ty] of [[1, 0, 'sawtooth'], [.5, 6, 'square'], [1.5, -9, 'sawtooth']]) { const o = ctx.createOscillator(); o.type = ty; o.detune.value = det; o.frequency.setValueAtTime(30 * m, t); for (const [a, hz2] of K2) o.frequency.linearRampToValueAtTime(hz2 * m, t + a); o.connect(d); o.start(t); o.stop(t + 11.4); }
      for (const [a, , v] of K2) g.gain.linearRampToValueAtTime(Math.max(.0001, v * .5), t + a); f.frequency.linearRampToValueAtTime(1500, t + .8); f.frequency.linearRampToValueAtTime(480, t + 1.25); f.frequency.linearRampToValueAtTime(420, t + 4.2); f.frequency.linearRampToValueAtTime(2100, t + 5.85); f.frequency.linearRampToValueAtTime(1200, t + 6.05); f.frequency.linearRampToValueAtTime(2400, t + 7.2); f.frequency.linearRampToValueAtTime(380, t + 8.9); },
    // визг шин при заезде: два резонанса по шуму и дрожащий тон
    skid() { if (!ctx) return; const t = ctx.currentTime, e = env(t, .09, 1.25, .34, fx); for (const [f, q, g] of [[1150, 9, 1], [1720, 12, .6]]) { const b = filt('bandpass', f, q, e); b.frequency.linearRampToValueAtTime(f * .72, t + 1.3); ns(t, 1.4, b); } const o = osc('sawtooth', 880, t, 1.4, filt('bandpass', 1300, 5, env(t, .12, 1.0, .07, fx))); o.frequency.linearRampToValueAtTime(610, t + 1.3); },
    hit() { if (!ctx) return; const t = ctx.currentTime, o = osc('sine', 120, t, .5, env(t, .002, .42, .9, fx)); o.frequency.exponentialRampToValueAtTime(34, t + .3); ns(t, .3, filt('lowpass', 1800, .6, env(t, .002, .24, .5, fx))); },
    async start() { init(); await ctx.resume(); api.pick(idx); music.gain.linearRampToValueAtTime(on ? .5 : 0, ctx.currentTime + .5); },
    toggle() { on = !on; if (ctx) { music.gain.cancelScheduledValues(ctx.currentTime); music.gain.setTargetAtTime(on ? .5 : 0, ctx.currentTime, .12); fx.gain.setTargetAtTime(on ? .5 : 0, ctx.currentTime, .05); } return on; },
    beat() { if (!an || !on) return 0; an.getByteFrequencyData(data); return Math.max(0, ((data[0] + data[1]) / 510 - .62) * 2.4); },
    tick() { if (!ctx) return; const t = ctx.currentTime; ns(t, .03, filt('bandpass', 3200, 6, env(t, .001, .026, .5, fx))); osc('triangle', 520, t, .05, env(t, .001, .04, .16, fx)); },
    swoosh() { if (!ctx) return; const t = ctx.currentTime, f = filt('bandpass', 380, 1.2, env(t, .18, .5, .5, fx)); f.frequency.exponentialRampToValueAtTime(2400, t + .3); f.frequency.exponentialRampToValueAtTime(300, t + .7); ns(t, .8, f); },
    ok() { if (!ctx) return; const t = ctx.currentTime;[64, 71, 76].forEach((n, i) => osc('triangle', hz(n), t + i * .07, .3, env(t + i * .07, .004, .26, .3, fx))); },
    spray(sec) { if (!ctx) return; const t = ctx.currentTime, g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.32, t + .3); g.gain.setValueAtTime(.32, t + sec - .4); g.gain.linearRampToValueAtTime(.0001, t + sec); g.connect(fx); const f = filt('highpass', 1700, .6, g), n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; n.connect(f); n.start(t); n.stop(t + sec); api.stopSpray(); api._s = [n, g]; },
    stopSpray() { if (api._s) { const [n, g] = api._s; g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, .08); n.stop(ctx.currentTime + .4); api._s = null; } },
  };
  return api;
}
