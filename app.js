import { analyze, handNote, isNoise, readTooltip } from './core.js?v=950a0f98';
import { tooltips } from './tip.js?v=4b781777';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('sim-upgrades:' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('sim-upgrades:' + k, JSON.stringify(v)); return true; } catch { return false; } },
  drop(k) { try { localStorage.removeItem('sim-upgrades:' + k); } catch { /* storage is off */ } },
};

// --- Wowhead item details, kept for two weeks ---
const WEEKS2 = 12096e5;
const cache = Object.fromEntries(Object.entries(store.get('items') || {}).filter(([, v]) => 'tip' in v && Date.now() - v.at < WEEKS2));
const asked = new Set(), failed = new Set(), queue = [];
let active = 0, saveTimer;
const keyOf = i => `${i.game}:${i.id}`;

function want(items) {
  for (const i of items) {
    const k = keyOf(i);
    if (cache[k] || asked.has(k)) continue;
    asked.add(k); queue.push(i);
  }
  pump();
}
function pump() {
  while (active < 6 && queue.length) {
    const i = queue.shift(), k = keyOf(i);
    active++;
    fetch(`https://nether.wowhead.com/${i.game ? i.game + '/' : ''}tooltip/item/${i.id}${i.level ? '?lvl=' + i.level : ''}`, { signal: AbortSignal.timeout(15000) })
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(j => { cache[k] = { ...readTooltip(j), at: Date.now() }; }, () => { failed.add(k); })
      .finally(() => {
        active--; patch(k); tips.render(); pump();
        clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set('items', cache), 400);
      });
  }
}

// --- Drawing ---
let sims = null, simIndex = 0, count = 3, sources = null;
const link = i => `https://www.wowhead.com/${i.game ? i.game + '/' : ''}item=${i.id}${i.level ? '?level=' + i.level : ''}`;
const gain = x => '+' + x.dps.toFixed(1);
const names = x => x.items.map(i => i.name).join(' + ');
const iconUrl = i => cache[keyOf(i)]?.icon ? `https://wow.zamimg.com/images/wow/icons/large/${cache[keyOf(i)].icon}.jpg` : 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const colour = i => 'q' + (cache[keyOf(i)]?.quality ?? 1);
const tipAttrs = i => `data-tip="${esc(keyOf(i))}" data-level="${esc(i.level)}" data-name="${esc(i.name)}"`;
const simSource = i => i.game === 'forever' && sources ? sources.names[sources.items[i.id]] : null;
const boss = i => simSource(i) ? simSource(i).filter(Boolean).join(', ') : cache[keyOf(i)] ? cache[keyOf(i)].boss || 'Source unknown' : failed.has(keyOf(i)) ? 'Source unavailable' : '...';

function patch(k) {
  const i = { game: k.split(':')[0], id: k.split(':')[1] }, q = CSS.escape(k);
  for (const el of document.querySelectorAll(`[data-item="${q}"]`)) {
    el.querySelector('img').src = iconUrl(i);
    el.querySelector('b').className = colour(i);
    el.querySelector('small').textContent = boss(i);
  }
}

const tips = tooltips(el => {
  const [game, id] = el.dataset.tip.split(':'), i = { game, id, level: el.dataset.level };
  want([i]);
  return { html: cache[keyOf(i)]?.tip, name: el.dataset.name, failed: failed.has(keyOf(i)) || keyOf(i) in cache };
});

// A weapon pair is one upgrade: both items are listed, the gain once.
const pick = x => `<div class="pick${isNoise(x) ? ' noise' : ''}">${x.items.map((i, n) => `<a class="item" data-item="${esc(keyOf(i))}" href="${esc(link(i))}" target="_blank" rel="noopener" ${tipAttrs(i)} data-note="${esc(`${gain(x)} DPS, margin ${x.margin.toFixed(1)}\nReplaces ${x.replaces.map(r => r.name).join(' and ') || 'nothing'}`)}"><img src="${iconUrl(i)}" width="28" height="28" alt=""><span><b class="${colour(i)}">${esc(i.name)}</b><small>${esc(boss(i))}</small>${n || !handNote(x) ? '' : `<em>${esc(handNote(x))}</em>`}</span><strong>${n ? '' : gain(x)}</strong></a>`).join('')}</div>`;

function draw() {
  tips.hide();
  $('list').hidden = $('tools').hidden = !sims;
  $('drop').hidden = !!sims;
  $('guide').hidden = !!sims && $('help').ariaExpanded !== 'true';
  $('text').hidden = true;
  if (!sims) {
    $('info').textContent = 'Load the results CSV from the WoWSims upgrade finder.';
    $('foot').textContent = '';
    return;
  }
  const sim = sims[simIndex];
  $('info').textContent = [`DPS gained over your current ${sim.baseline.toLocaleString('en', { maximumFractionDigits: 1 })}`, sim.duration && `${sim.duration}s fight`, sim.talents && `${sim.talents} talents`].filter(Boolean).join(', ');
  $('list').innerHTML = sim.slots.map(s => `<section class="slot"><header><h2>${esc(s.slot)}</h2><small>${s.current.map(i => `<a ${tipAttrs(i)} data-note="Equipped now" href="${esc(link(i))}" target="_blank" rel="noopener">${esc(i.name)}</a>`).join(', ') || 'Empty'}</small></header>${s.up.slice(0, count).map(pick).join('') || `<p class="none">${s.tested ? 'No upgrade' : 'Not simmed'}</p>`}</section>`).join('');
  const notes = ['Each item was simmed alone.'];
  if (sim.slots.some(s => s.up.slice(0, count).some(isNoise))) notes.push("Grey gains are within the sim's margin of error.");
  if (sim.skipped) notes.push(`${sim.skipped} results that change several slots, or none, are left out.`);
  $('foot').textContent = notes.join(' ');
  want(sim.slots.flatMap(s => s.up.slice(0, count).flatMap(x => x.items)));
}

function asText() {
  return `Best ${count === 1 ? 'upgrade' : `${count} upgrades`} per slot (DPS gain, source)\n` + sims[simIndex].slots.map(s => `\n${s.slot}\n` + (s.up.slice(0, count).map((x, n) => `${n + 1}. ${names(x)} ${gain(x)}${isNoise(x) ? ' (within margin)' : ''}${handNote(x) ? ` (${handNote(x)})` : ''} - ${[...new Set(x.items.map(boss))].join(' / ')}`).join('\n') || 'No upgrade')).join('\n');
}

// --- Loading and saving ---
function show(saved) {
  sims = saved; simIndex = 0;
  $('sim').innerHTML = (sims || []).map((s, i) => `<option value="${i}">${esc(s.label || 'Sim ' + (i + 1))}</option>`).join('');
  $('simBox').hidden = !sims || sims.length < 2;
  draw();
}
async function load(file) {
  if (!file) return;
  $('error').hidden = true; $('msg').textContent = '';
  try {
    if (file.size > 30e6) throw new Error('This file is over 30 MB, which is too large for an upgrade CSV.');
    const text = await file.text(), result = analyze(text);
    failed.forEach(k => asked.delete(k)); failed.clear();
    const kept = store.set('csv', text);
    store.drop('sims');
    $('help').ariaExpanded = 'false';
    show(result);
    if (!kept) $('msg').textContent = 'Your browser would not save this, so load the CSV again next time.';
    scrollTo(0, 0);
  } catch (e) { $('error').textContent = e.message; $('error').hidden = false; scrollTo(0, 0); }
}

$('file').addEventListener('change', e => { load(e.target.files[0]); e.target.value = ''; });
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('over'); load(e.dataTransfer.files[0]); });
$('count').innerHTML = [1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="count" value="${n}"><span>${n}</span></label>`).join('');
$('count').addEventListener('change', e => { count = +e.target.value; store.set('count', count); draw(); });
$('sim').addEventListener('change', e => { simIndex = +e.target.value; draw(); });
$('copy').addEventListener('click', async () => {
  const text = asText();
  try { await navigator.clipboard.writeText(text); $('msg').textContent = 'Copied.'; }
  catch { $('text').value = text; $('text').hidden = false; $('text').select(); $('msg').textContent = 'Select and copy the text below.'; }
});
$('help').addEventListener('click', () => { $('help').ariaExpanded = String($('help').ariaExpanded !== 'true'); draw(); });
$('clear').addEventListener('click', () => {
  for (const k of ['csv', 'sims', 'items', 'count']) store.drop(k);
  clearTimeout(saveTimer); $('msg').textContent = 'Removed from this browser.'; show(null);
});

count = [1, 2, 3, 4, 5].includes(store.get('count')) ? store.get('count') : 3;
$('count').querySelector(`[value="${count}"]`).checked = true;
// The CSV itself is kept, so fixes to how it is read reach people who already loaded one.
try { show(store.get('csv') ? analyze(store.get('csv')) : null); } catch { store.drop('csv'); show(null); }
if (!sims && store.get('sims')) $('msg').textContent = 'Main hand and off hand now have their own lists. Load your CSV once more to see them.';

// Item sources from the WoWSims database. Without them, Wowhead's bosses are shown.
fetch(new URL('sources.json?v=a63131f0', import.meta.url)).then(r => r.ok ? r.json() : null).then(s => { sources = s; if (sims && s) draw(); }, () => {});
