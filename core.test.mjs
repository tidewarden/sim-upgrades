import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, parseCSV, readTooltip, isNoise, handNote } from './core.js';

const SLOTS = ['Head', 'Ring 1', 'Ring 2', 'Main Hand', 'Off Hand'];
const HEAD = ['encounter', 'duration', 'talents', 'talents_string', 'rotation', 'settings', 'current_gear', 'dps', 'dps_margin_95', 'diff', ...SLOTS.flatMap(s => [s, s + ' wowhead', s + ' item id', s + ' enchant id'])];
const NOW = { Head: 1, 'Ring 1': 2, 'Ring 2': 3, 'Main Hand': 4, 'Off Hand': 5 };
const line = (diff, gear = {}, extra = {}) => {
  const worn = { ...NOW, ...gear };
  const r = { encounter: 'Boss', duration: 180, talents: 'T', talents_string: '32-1', dps: 1000 + diff, dps_margin_95: 1, diff, ...extra };
  for (const s of SLOTS) if (worn[s]) Object.assign(r, { [s]: `Item ${worn[s]}`, [s + ' wowhead']: `https://wowhead.com/forever/item=${worn[s]}?level=60`, [s + ' item id']: worn[s] });
  return HEAD.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',');
};
const csv = (...l) => [HEAD.join(','), ...l].join('\r\n');
const current = line(0, {}, { current_gear: 'yes' });
const slot = (sim, n) => sim.slots.find(s => s.slot === n);

test('quotes, commas, doubled quotes and a BOM', () => {
  assert.deepEqual(parseCSV('\uFEFFa,b\r\n"x, y","say ""hi"""\n').rows, [{ a: 'x, y', b: 'say "hi"' }]);
});
test('ranks upgrades, hides losses, names the closest loss', () => {
  const [s] = analyze(csv(line(3, { Head: 10 }), line(9, { Head: 11 }), line(-2, { Head: 12 }), current));
  assert.deepEqual(slot(s, 'Head').up.map(x => x.items[0].id), ['11', '10']);
  assert.equal(slot(s, 'Head').next.items[0].id, '12');
  assert.equal(s.baseline, 1000); assert.equal(s.talents, '5/1');
});
test('a ring simmed on both fingers is listed once, at its better place', () => {
  const [s] = analyze(csv(line(9, { 'Ring 1': 10 }), line(4, { 'Ring 2': 10 }), current));
  assert.equal(slot(s, 'Rings').up.length, 1);
  assert.equal(slot(s, 'Rings').up[0].replaces[0].id, '2');
});
test('each hand has its own list', () => {
  const [s] = analyze(csv(line(9, { 'Main Hand': 10 }), line(7, { 'Off Hand': 10 }), current));
  assert.equal(slot(s, 'Main Hand').up[0].dps, 9); assert.equal(slot(s, 'Off Hand').up[0].dps, 7);
  assert.equal(slot(s, 'Main Hand').current[0].id, '4'); assert.equal(handNote(slot(s, 'Main Hand').up[0]), '');
});
test('a new main hand that sends the old one to the off hand', () => {
  const [s] = analyze(csv(line(5, { 'Main Hand': 10 }), line(9, { 'Main Hand': 10, 'Off Hand': 4 }), current));
  const { up } = slot(s, 'Main Hand');
  assert.equal(up.length, 1); assert.equal(up[0].dps, 9);
  assert.equal(handNote(up[0]), 'Move Item 4 to off hand');
  assert.deepEqual(up[0].replaces.map(i => i.id), ['5']);
  assert.equal(slot(s, 'Off Hand').tested, 0);
});
test('a second copy of the main hand counts for the off hand', () => {
  assert.equal(slot(analyze(csv(line(3, { 'Off Hand': 4 }), current))[0], 'Off Hand').up[0].items[0].id, '4');
});
test('a staff over main hand and off hand, and a new pair over a staff', () => {
  const [s] = analyze(csv(line(9, { 'Main Hand': 10, 'Off Hand': 0 }), current));
  assert.equal(handNote(slot(s, 'Main Hand').up[0]), 'Replaces both hands');
  const staff = line(0, { 'Off Hand': 0 }, { current_gear: 'yes' });
  const [t] = analyze(csv(line(7, { 'Main Hand': 11, 'Off Hand': 12 }), staff));
  assert.equal(slot(t, 'Main Hand').up[0].items.length, 2);
  assert.equal(slot(analyze(csv(line(7, { 'Main Hand': 11, 'Off Hand': 0 }), staff))[0], 'Off Hand'), undefined);
});
test('several slots at once and unchanged gear are skipped', () => {
  const [s] = analyze(csv(line(9, { Head: 10, 'Ring 1': 11 }), line(5), current));
  assert.equal(s.skipped, 2); assert.equal(slot(s, 'Head').up.length, 0);
});
test('works without a current gear row', () => {
  const [s] = analyze(csv(line(9, { Head: 10 }), line(5, { 'Ring 1': 11 }), line(4, { 'Ring 2': 12 })));
  assert.equal(slot(s, 'Head').current[0].id, '1'); assert.equal(s.baseline, 1000);
});
test('separate encounters stay separate', () => {
  const o = { encounter: 'Other' };
  assert.equal(analyze(csv(line(9, { Head: 10 }), current, line(2, { Head: 10 }, o))).length, 2);
});
test('enchant is cut from the name only when there is one', () => {
  const t = csv(current).replace('"Item 1"', '"Helm (Old) (Arcanum of Rapidity)"').replace(/("https:[^"]*item=1\?level=60","1",)""/, '$1"2543"');
  assert.equal(slot(analyze(t)[0], 'Head').current[0].name, 'Helm (Old)');
});
test('rejects other files', () => {
  assert.throws(() => analyze('a,b\n1,2'), /not a WoWSims/);
  assert.throws(() => analyze(''), /not a WoWSims/);
  assert.throws(() => analyze(HEAD.join(',')), /no results/);
});
test('tooltip fields and margin', () => {
  const t = readTooltip({ icon: 'x"><b', quality: 4, tooltip: '<div class="whtt-extra whtt-droppedby">Dropped by: Umbrinoth</div>' });
  assert.deepEqual([t.icon, t.boss, t.chance], ['', 'Umbrinoth', '']);
  assert.match(t.tip, /Umbrinoth/); assert.equal(readTooltip({}).tip, '');
  assert.ok(isNoise({ dps: 0.4, margin: 0.7 }));
});
