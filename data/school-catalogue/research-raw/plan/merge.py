"""Merge research outputs into the catalogue files.

New records are appended to the university's file (created when the university is new).
A record whose record_id already exists replaces the old one only when --replace is passed
(gap-fill batches); otherwise it is reported and skipped.
"""
import json, glob, os, re, sys

ROOT = '/home/claude/campus-tracker/data/school-catalogue/universities'
CC = {'United States': 'us', 'United Kingdom': 'uk', 'Canada': 'ca', 'Australia': 'au', 'Singapore': 'sg', 'Hong Kong': 'hk'}
replace = '--replace' in sys.argv
outs = [a for a in sys.argv[1:] if not a.startswith('--')]

files = {}
by_id = {}
for f in glob.glob(f'{ROOT}/*/*.json'):
    d = json.load(open(f))
    files[d['school']] = (f, d)
    for r in d['records']:
        by_id[r['record_id']] = f

def slug(name):
    s = name.lower().replace('&', 'and')
    s = re.sub(r"[’'.,()]", '', s)
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s

stats = {'added': 0, 'replaced': 0, 'dup_skipped': 0, 'new_files': 0, 'bad': 0}
dirty = set()
for path in outs:
    try:
        data = json.load(open(path))
    except Exception as e:
        print('cannot read', path, e); continue
    for r in data.get('records', []):
        if not isinstance(r, dict) or not r.get('record_id') or not r.get('school', {}).get('name'):
            stats['bad'] += 1; continue
        name = r['school']['name']
        if name not in files:
            # match an existing file by country + slug before creating a new one
            cc = CC.get(r['school'].get('country'))
            if not cc:
                print('unknown country', r['record_id']); stats['bad'] += 1; continue
            f = f'{ROOT}/{cc}/{slug(name)}.json'
            if os.path.exists(f):
                d = json.load(open(f)); files[d['school']] = (f, d); name = d['school']
            else:
                files[name] = (f, {'school': name, 'country': r['school']['country'], 'records': []}); stats['new_files'] += 1
        f, d = files[name]
        ids = [x['record_id'] for x in d['records']]
        if r['record_id'] in ids:
            if replace:
                d['records'][ids.index(r['record_id'])] = r; stats['replaced'] += 1; dirty.add(name)
            else:
                stats['dup_skipped'] += 1; print('exists, skipped:', r['record_id'])
            continue
        if r['record_id'] in by_id and by_id[r['record_id']] != f:
            print('id used in another file:', r['record_id']); stats['dup_skipped'] += 1; continue
        d['records'].append(r); by_id[r['record_id']] = f; stats['added'] += 1; dirty.add(name)

for name in dirty:
    f, d = files[name]
    os.makedirs(os.path.dirname(f), exist_ok=True)
    with open(f, 'w') as fh:
        json.dump(d, fh, ensure_ascii=False, indent=2)
print(stats)
