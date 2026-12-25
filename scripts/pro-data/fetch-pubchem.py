#!/usr/bin/env python3
"""Fetch GHS hazard labels and CAS numbers for chemistryFlow's elements and compounds from PubChem (PUG REST / PUG View).

Runs on a machine with normal internet (GitHub Actions: .github/workflows/pro-data.yml). Writes
scripts/pro-data/pubchem-check.json with, per substance, PubChem's CAS entries and the source of each, and the GHS
classification record from the European Chemicals Agency (ECHA) C&L Inventory as PubChem shows it.
Nothing here is copied into the app directly: scripts/pro-data/build.py checks it and writes src/lib/pro/ghs.json.
"""
import json, time, urllib.request, urllib.parse, sys, os

BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest'
UA = {'User-Agent': 'convertFlow-data-check/1.0'}
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.abspath(os.path.join(here, '..', '..'))

def get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                time.sleep(0.25)  # PubChem asks for no more than 5 requests a second
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            time.sleep(2 + 3 * i)
        except Exception:
            time.sleep(2 + 3 * i)
    return None

def view(cid, heading):
    return get(f'{BASE}/pug_view/data/compound/{cid}/JSON?heading={urllib.parse.quote(heading)}')

def walk(sections):
    for s in sections or []:
        yield s
        yield from walk(s.get('Section'))

def text_of(v):
    out = []
    for m in (v or {}).get('StringWithMarkup', []):
        out.append(m.get('String', ''))
    return out

def cas_entries(cid):
    d = view(cid, 'CAS')
    if not d: return []
    refs = {r['ReferenceNumber']: r.get('SourceName', '') for r in d['Record'].get('Reference', [])}
    out = []
    for s in walk(d['Record'].get('Section')):
        for inf in s.get('Information', []):
            for t in text_of(inf.get('Value')):
                out.append({'cas': t.strip(), 'source': refs.get(inf.get('ReferenceNumber'), '')})
    return out

def ghs(cid):
    d = view(cid, 'GHS Classification')
    if not d: return None
    refs = {r['ReferenceNumber']: r for r in d['Record'].get('Reference', [])}
    recs = {}
    for s in walk(d['Record'].get('Section')):
        if s.get('TOCHeading') != 'GHS Classification': continue
        for inf in s.get('Information', []):
            n = inf.get('ReferenceNumber'); r = recs.setdefault(n, {'source': refs.get(n, {}).get('SourceName', ''), 'name': refs.get(n, {}).get('Name', ''), 'pictograms': [], 'signal': '', 'hazards': [], 'note': ''})
            name = inf.get('Name', '')
            if name.startswith('Pictogram'):
                for m in inf.get('Value', {}).get('StringWithMarkup', []):
                    for mk in m.get('Markup', []):
                        if mk.get('Extra'): r['pictograms'].append(mk['Extra'])
            elif name == 'Signal':
                r['signal'] = ' '.join(text_of(inf.get('Value'))).strip()
            elif name == 'GHS Hazard Statements':
                r['hazards'] += [t.strip() for t in text_of(inf.get('Value')) if t.strip()]
            elif name in ('ECHA C&L Notifications Summary', 'Note'):
                r['note'] = ' '.join(text_of(inf.get('Value')))[:400]
    return list(recs.values())

def main():
    comps = json.load(open(os.path.join(root, 'src/lib/toolkit/compounds.json')))
    cas_app = json.load(open(os.path.join(root, 'src/lib/pro/cas.json')))
    names = json.load(open(os.path.join(here, 'element-names.json')))
    out = {'fetched': time.strftime('%Y-%m-%d'), 'compounds': {}, 'elements': {}}
    for c in comps:
        cid = c['CID']
        out['compounds'][str(cid)] = {'name': c['name'], 'cas': cas_entries(cid), 'ghs': ghs(cid)}
        print('compound', cid, c['name'], flush=True)
    for z, name in names.items():
        ids = get(f'{BASE}/pug/compound/name/{urllib.parse.quote(name)}/cids/JSON')
        cid = ids['IdentifierList']['CID'][0] if ids and ids.get('IdentifierList') else None
        out['elements'][z] = {'name': name, 'cid': cid, 'cas': cas_entries(cid) if cid else [], 'ghs': ghs(cid) if cid else None, 'app_cas': cas_app['elements'].get(z)}
        print('element', z, name, cid, flush=True)
    json.dump(out, open(os.path.join(here, 'pubchem-check.json'), 'w'), indent=1, ensure_ascii=False)

if __name__ == '__main__':
    main()
