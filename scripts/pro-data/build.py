#!/usr/bin/env python3
"""Turn scripts/pro-data/pubchem-check.json (from fetch-pubchem.py) into the app's data.

- CAS numbers: a number counts as checked when PubChem lists it from CAS Common Chemistry, CAS's own public registry.
  Where CAS Common Chemistry gives a different number, that number replaces the app's; where it gives none, the app's
  number stays and is left unchecked.
- Hazard labels: only the European Chemicals Agency (ECHA) C&L Inventory record that PubChem shows is used: its
  pictograms, signal word and hazard statements (PubChem keeps statements notified by more than 10% of companies).
Writes src/lib/pro/cas.json and src/lib/pro/ghs.json, and prints every change and every gap.
"""
import json, os, re, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.abspath(os.path.join(here, '..', '..'))
CCC = 'CAS Common Chemistry'

def valid(c):
    m = re.match(r'^(\d{2,7})-(\d{2})-(\d)$', c or '')
    if not m: return False
    d = (m[1] + m[2])[::-1]; return sum(int(x) * (i + 1) for i, x in enumerate(d)) % 10 == int(m[3])

def pick_cas(app, entries):
    ccc = [e['cas'] for e in entries if e['source'] == CCC and valid(e['cas'])]
    if app and app in ccc: return app, True, None
    if ccc: return ccc[0], True, f'{app} -> {ccc[0]}'
    return app, False, None

def pick_ghs(recs):
    for r in recs or []:
        if 'European Chemicals Agency' in r['source'] and (r['hazards'] or r['pictograms']):
            hz = [h for h in r['hazards'] if re.match(r'^(EU)?H\d{3}', h)]
            return {'p': sorted(set(r['pictograms']), key=r['pictograms'].index), 's': r['signal'], 'h': hz}
    return None

def build(check, cas_app):
    cas_out = {'elements': {}, 'compounds': {}, 'checked': {'elements': [], 'compounds': []}}
    ghs_out = {'fetched': check['fetched'], 'source': 'ECHA C&L Inventory, as shown by PubChem', 'elements': {}, 'compounds': {}}
    log = []
    for kind, key in (('elements', 'elements'), ('compounds', 'compounds')):
        for k, rec in check[key].items():
            app = cas_app[kind].get(k)
            cas, ok, change = pick_cas(app, rec.get('cas', []))
            if cas: cas_out[kind][k] = cas
            if ok: cas_out['checked'][kind].append(k)
            if change: log.append(f'CAS changed {kind} {k} {rec["name"]}: {change}')
            if not ok: log.append(f'CAS not checked {kind} {k} {rec["name"]}: {cas or "none"}')
            g = pick_ghs(rec.get('ghs'))
            if g: ghs_out[kind][k] = g
    return cas_out, ghs_out, log

if __name__ == '__main__':
    check = json.load(open(os.path.join(here, 'pubchem-check.json')))
    cas_app = json.load(open(os.path.join(root, 'src/lib/pro/cas.json')))
    cas_out, ghs_out, log = build(check, cas_app)
    json.dump(cas_out, open(os.path.join(root, 'src/lib/pro/cas.json'), 'w'), separators=(',', ':'))
    json.dump(ghs_out, open(os.path.join(root, 'src/lib/pro/ghs.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('\n'.join(log)); print(f"checked CAS: {len(cas_out['checked']['elements'])} elements, {len(cas_out['checked']['compounds'])} compounds; hazard labels: {len(ghs_out['elements'])} elements, {len(ghs_out['compounds'])} compounds")
