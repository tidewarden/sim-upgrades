"""Build sources.json (item id -> where it comes from) from the WoWSims Forever database.

    curl -LO https://raw.githubusercontent.com/wowsims/forever/HEAD/assets/database/db.json
    python3 tools/build_sources.py db.json
"""
import json, sys

db = json.load(open(sys.argv[1]))
npcs = {n['id']: n['name'] for n in db['npcs']}
zones = {z['id']: z['name'] for z in db['zones']}
reps = {f['id']: f['name'] for f in db['factions']}


def label(source):
    kind, v = next(iter(source.items()))
    if kind == 'drop':
        return npcs.get(v.get('npcId')) or v.get('otherName') or '', zones.get(v.get('zoneId'), '')
    if kind == 'quest':
        return 'Quest: ' + v['name'] if v.get('name') else 'Quest', zones.get(v.get('zoneId'), '')
    if kind == 'soldBy':
        return 'Sold by ' + v['npcName'] if v.get('npcName') else 'Vendor', zones.get(v.get('zoneId'), '')
    if kind == 'rep':
        return reps.get(v.get('repFactionId'), 'Reputation'), ''
    return {'crafted': 'Crafted', 'pvp': 'PvP'}.get(kind, ''), ''


names, index, items = [], {}, {}
for item in db['items']:
    for source in item.get('sources', []):
        pair = label(source)
        if not pair[0]:
            if not pair[1]:
                continue
            pair = (pair[1], '')
        if pair not in index:
            index[pair] = len(names)
            names.append(list(pair))
        items[item['id']] = index[pair]
        break
with open('sources.json', 'w') as f:
    json.dump({'names': names, 'items': items}, f, separators=(',', ':'))
    f.write('\n')
print(len(items), 'items,', len(names), 'sources')
