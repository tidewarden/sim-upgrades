// Turns a WoWSims upgrade CSV into ranked upgrades per slot. No DOM or network here.

const MERGED = { 'Ring 1': 'Rings', 'Ring 2': 'Rings', 'Trinket 1': 'Trinkets', 'Trinket 2': 'Trinkets', 'Main Hand': 'Weapons', 'Off Hand': 'Weapons' };
const slotName = column => MERGED[column] || column;

export function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() || [];
  return { head, rows: rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))) };
}

function readItem(row, column) {
  const id = row[column + ' item id'];
  if (!/^[1-9]\d*$/.test(id)) return null;
  const link = /wowhead\.com\/(?:([a-z-]+)\/)?item=\d+(?:.*[?&]level=(\d+))?/.exec(row[column + ' wowhead'] || '') || [];
  // The enchant is written after the item name, in brackets.
  const name = row[column + ' enchant id'] ? row[column].replace(/ \([^()]*(?:\([^()]*\)[^()]*)*\)$/, '') : row[column];
  return { id, name: name || 'Item ' + id, game: link[1] || '', level: link[2] || '' };
}

const points = s => s && /^[\d-]+$/.test(s) ? s.split('-').map(t => [...t].reduce((a, d) => a + +d, 0)).join('/') : '';

function analyzeSim(rows, columns, fallback) {
  const isCurrent = r => /^(yes|true|1)$/i.test(r.current_gear);
  const current = rows.find(isCurrent) || fallback;
  const worn = {};
  for (const c of columns) worn[c] = current ? readItem(current, c) : commonest(rows.map(r => readItem(r, c)));

  const slots = new Map();
  for (const c of columns) {
    const name = slotName(c);
    if (!slots.has(name)) slots.set(name, { slot: name, current: [], best: new Map() });
    if (worn[c]) slots.get(name).current.push(worn[c]);
  }

  let skipped = 0;
  for (const r of rows) {
    if (isCurrent(r)) continue;
    const dps = parseFloat(r.diff);
    const changed = columns.filter(c => (readItem(r, c)?.id || '') !== (worn[c]?.id || ''));
    const names = new Set(changed.map(slotName));
    const slot = slots.get([...names][0]);
    const items = names.size === 1 ? changed.map(c => readItem(r, c)).filter(i => i && !slot.current.some(w => w.id === i.id)) : [];
    if (!items.length || !Number.isFinite(dps)) { skipped++; continue; }
    const key = items.map(i => i.id).sort().join('+');
    if (slot.best.has(key) && slot.best.get(key).dps >= dps) continue;
    slot.best.set(key, { items, dps, margin: parseFloat(r.dps_margin_95) || 0, replaces: changed.map(c => worn[c]).filter(Boolean) });
  }

  const first = current && rows.includes(current) ? current : rows[0];
  return {
    label: [first.encounter, first.duration && first.duration + 's', first.talents, first.rotation].filter(Boolean).join(', '),
    baseline: parseFloat(first.dps) - (parseFloat(first.diff) || 0),
    duration: first.duration || '', talents: points(first.talents_string), skipped,
    slots: [...slots.values()].map(({ slot, current, best }) => {
      const all = [...best.values()].sort((a, b) => b.dps - a.dps);
      return { slot, current, tested: all.length, up: all.filter(x => x.dps > 0), next: all.find(x => x.dps <= 0) || null };
    }).filter(s => s.current.length || s.tested),
  };
}

function commonest(items) {
  const n = new Map();
  for (const i of items) { const k = i?.id || ''; n.set(k, { i, c: (n.get(k)?.c || 0) + 1 }); }
  return [...n.values()].sort((a, b) => b.c - a.c)[0]?.i || null;
}

export function analyze(text) {
  const { head, rows } = parseCSV(text);
  const columns = head.filter(h => head.includes(h + ' item id'));
  if (!columns.length || !head.includes('diff') || !head.includes('dps')) throw new Error('This is not a WoWSims upgrade results CSV. Export the results table from the upgrade finder and try again.');
  if (!rows.length) throw new Error('This CSV has headings but no results.');
  const sims = new Map();
  for (const r of rows) {
    const key = JSON.stringify(['encounter', 'duration', 'talents', 'talents_string', 'rotation', 'settings'].map(k => r[k]));
    if (!sims.has(key)) sims.set(key, []);
    sims.get(key).push(r);
  }
  const fallback = rows.find(r => /^(yes|true|1)$/i.test(r.current_gear));
  return [...sims.values()].map(g => analyzeSim(g, columns, fallback));
}

export const isNoise = x => x.dps <= x.margin;

export function readTooltip(json) {
  const field = re => { const m = re.exec(json.tooltip || ''); return m ? m[1].replace(/<[^>]*>/g, '').trim() : ''; };
  return {
    icon: /^[\w-]+$/.test(json.icon) ? json.icon : '', quality: Number(json.quality) || 1,
    boss: field(/whtt-droppedby[^>]*>Dropped by: (.*?)<\/div>/), chance: field(/whtt-dropchance[^>]*>Drop Chance: (.*?)<\/div>/),
  };
}
