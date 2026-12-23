// Animated walkthrough: pans over screenshots of WoWSims and points at what to click.
const W = 1387, H = 716;
const STEPS = [
  { img: 'gear', zoom: 1, at: [[285, 142, 320, 570], [855, 142, 248, 500]], html: '<b>Equip your current items first.</b> Open your class on <a href="https://www.wowsims.com/forever/" target="_blank" rel="noopener">WoWSims</a> and make the Gear tab match what you wear, by hand or with Import. The sim compares every upgrade with these items.' },
  { img: 'gear', at: [[136, 138, 121, 31]], html: 'Click <b>Upgrades</b>.' },
  { img: 'setup', at: [[285, 424, 105, 29], [396, 424, 103, 29], [506, 424, 135, 29]], html: 'Under Quick picks, click all three raids: <b>Hyjal Summit</b>, <b>Onyxia\'s Lair</b> and <b>The Barrow Deeps</b>.' },
  { img: 'setup', at: [[14, 254, 243, 32]], html: 'Click <b>Find next upgrade</b>. It can take a couple of minutes.' },
  { img: 'results', at: [[355, 395, 53, 31]], html: 'When the results show, click <b>Items</b>.' },
  { img: 'results', at: [[1264, 395, 106, 31]], html: 'Click <b>Export CSV</b>, then load that file here.' },
];

const $ = id => document.getElementById(id);
const stage = $('stage'), film = $('film'), pointer = $('pointer');
let step = 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, timers = [];

$('steps').innerHTML = STEPS.map((s, i) => `<li><button type="button" data-step="${i}" aria-label="Show step ${i + 1}">${i + 1}</button><span>${s.html}</span></li>`).join('');
film.insertAdjacentHTML('afterbegin', ['gear', 'setup', 'results'].map(n => `<img data-shot="${n}" src="${new URL(`guide/${n}.jpg`, import.meta.url)}" alt="" width="${W}" height="${H}">`).join(''));

function show(n) {
  timers.forEach(clearTimeout); timers = [];
  step = n;
  const s = STEPS[n], [x0, y0] = s.at[0], last = s.at.at(-1);
  for (const li of $('steps').children) li.toggleAttribute('data-on', li === $('steps').children[n]);
  for (const img of film.querySelectorAll('img')) img.toggleAttribute('data-on', img.dataset.shot === s.img);
  stage.setAttribute('aria-label', 'WoWSims, step ' + (n + 1) + ': ' + $('steps').children[n].textContent.slice(String(n + 1).length));
  // Zoom so the targets are readable, keeping the picture's edges outside the frame.
  const zoom = s.zoom || (stage.clientWidth < 560 ? 2.3 : 1.6);
  const cx = (x0 + last[0] + last[2]) / 2 / W, cy = (y0 + last[1] + last[3]) / 2 / H;
  const pan = c => Math.min(0, Math.max(1 - zoom, .5 - c * zoom)) * 100;
  film.style.transform = `translate(${pan(cx)}%,${pan(cy)}%) scale(${zoom})`;
  film.querySelectorAll('i').forEach(e => e.remove());
  s.at.forEach(([x, y, w, h], k) => timers.push(setTimeout(() => {
    pointer.style.left = (x + w * .6) / W * 100 + '%'; pointer.style.top = (y + h * .6) / H * 100 + '%';
    pointer.insertAdjacentHTML('beforebegin', `<i style="left:${(x - 4) / W * 100}%;top:${(y - 4) / H * 100}%;width:${(w + 8) / W * 100}%;height:${(h + 8) / H * 100}%"></i>`);
  }, playing ? 500 + k * 900 : 0)));
  if (playing) timers.push(setTimeout(() => show((step + 1) % STEPS.length), 3600 + s.at.length * 900));
}
function setPlaying(on) { playing = on; $('play').textContent = on ? 'Pause' : 'Play'; show(step); }

$('steps').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) { step = +b.dataset.step; setPlaying(false); } });
$('play').addEventListener('click', () => setPlaying(!playing));
new ResizeObserver(() => { if (stage.clientWidth) show(step); }).observe(stage);
setPlaying(playing);
