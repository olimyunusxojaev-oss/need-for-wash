// Запасной режим без WebGL: готовые кадры той же сцены с медленным наездом
const SHOTS = ['home', 'wash', 'complex', 'interior', 'polish', 'engine', 'diag', 'tyres', 'brakes', 'body', 'optics', 'suspension', 'booking', 'reviews', 'gallery', 'contacts', 'chat'];
export function createStills(canvas) {
  const box = document.createElement('div'); box.id = 'stills'; canvas.replaceWith(box); let now = '';
  const go = n => { if (!SHOTS.includes(n) || n === now) return; now = n; const i = new Image(); i.alt = 'Машина в боксе мойки'; i.src = `/assets/still/${n}.jpg`; i.onload = () => { if (now !== n) return; box.append(i); while (box.children.length > 2) box.firstChild.remove(); }; };
  go('home'); return { go, service: id => { go(id || 'home'); }, enter() {}, setPanel() {}, setBeat() {}, wipe() {}, paint() {}, turn() {} };
}
