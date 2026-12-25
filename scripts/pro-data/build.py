#!/usr/bin/env python3
"""Turn scripts/pro-data/pubchem-check.json (from fetch-pubchem.py) into the app's data.

- CAS numbers: a number counts as checked when PubChem lists it from CAS Common Chemistry, CAS's own public registry.
  Where CAS Common Chemistry gives one different number, that number replaces the app's. Where it gives none, a number
  that two or more other official sources list, with no other number listed, counts as agreed; anything else is left
  unchecked and printed.
- Hazard labels: the EU harmonised classification (CLP Regulation (EC) No 1272/2008, Annex VI) where there is one,
  otherwise the European Chemicals Agency (ECHA) C&L Inventory notifications summary that PubChem shows (it keeps
  statements notified by more than 10% of companies, with the share in brackets).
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
    """(cas, how) where how is 'ccc' (CAS Common Chemistry lists it), 'agree' (no CCC entry, but two or more other
    official sources list it and none lists another), or '' (unchecked)."""
    ccc = sorted({e['cas'] for e in entries if e['source'] == CCC and valid(e['cas'])})
    if app and app in ccc: return app, 'ccc', None
    if len(ccc) == 1: return ccc[0], 'ccc', f'{app} -> {ccc[0]} (CAS Common Chemistry)'
    if len(ccc) > 1: return app, '', f'{app}: CAS Common Chemistry lists several ({", ".join(ccc)})'
    others = {e['cas'] for e in entries if valid(e['cas'])}
    n = sum(1 for e in entries if e['cas'] == app)
    if app and others == {app} and n >= 2: return app, 'agree', None
    return app, '', None

HARMONISED = 'Regulation (EC) No 1272/2008'
def norm(x):
    x = re.sub(r'[\s\-,\u00a0]+', '', (x or '').lower())
    for uk, us in (('sulph', 'sulf'), ('aluminium', 'aluminum'), ('caesium', 'cesium')): x = x.replace(uk, us)
    return x
def same_substance(rec_name, names=None):
    """A record counts only when it is for this substance itself, not a mixture or a product made from it."""
    # PubChem files each record under this compound; skip the ones that describe a product made with it, such as a dye
    low = (rec_name or '').lower()
    return not any(w in low for w in ('product-by-process', 'reaction mass', 'mixture', 'obtained by', 'polymer', 'reaction product'))

def not_classified(note):
    m = re.search(r'not meeting GHS hazard criteria (?:per|by) ([\d,]+) of ([\d,]+) reports', note or '')
    if not m: return None
    a, b = int(m[1].replace(',', '')), int(m[2].replace(',', ''))
    return f'{a:,} of {b:,}' if b and a / b >= 0.5 else None

def pick_ghs(recs, names=None):
    """The EU harmonised classification (CLP Annex VI) where there is one for this substance, otherwise the ECHA C&L
    notifications summary. Where most companies report it as not classified, no pictogram or signal word is given."""
    for want, kind in ((HARMONISED, 'h'), ('European Chemicals Agency', 'n')):
        for r in recs or []:
            if want not in r['source']: continue
            if not same_substance(r.get('name', ''), names): continue
            form = None
            if kind == 'h':
                # a harmonised entry must name this substance (it can add a form or strength, such as "magnesium powder")
                rn, cands = norm(r.get('name', '')), [norm(n) for n in names or [] if n]
                if not any(c and c in rn for c in cands): continue
                first = re.sub(r'^(and|mono)', '', norm(re.split(r';|, (?=[a-z])', r.get('name', ''))[0]))
                if first not in cands:
                    form = re.sub(r'\s+', ' ', r.get('name', '')).strip()
                    # Annex VI writes "acid ... %" for an entry that covers every strength, with limits by concentration
                    m = re.search(r'\[C\s*>\s*(\d+)\s*%\]', form)
                    if m: form = f'above {m[1]}% strength'
                    elif re.search(r'(\.\s*){3}\s*%|…\s*%', form): form = 'by concentration'
            hz = [h for h in r['hazards'] if re.match(r'^(EU)?H\d{3}', h)]
            nc = not_classified(r.get('note', '')) if kind == 'n' else None
            if any(h.startswith('Not Classified') for h in r['hazards']) and not hz: nc = nc or 'all'
            if not (hz or r['pictograms'] or nc): continue
            out = {'p': [] if nc else list(dict.fromkeys(r['pictograms'])), 's': '' if nc else r['signal'], 'h': hz, 'k': kind}
            if nc: out['nc'] = nc
            if form: out['f'] = form
            return out
    return None

def build(check, cas_app, names=None):
    cas_out = {'elements': {}, 'compounds': {}, 'checked': {'elements': {}, 'compounds': {}}}
    ghs_out = {'fetched': check['fetched'], 'elements': {}, 'compounds': {}}
    log = []
    for kind in ('elements', 'compounds'):
        for k, rec in check[kind].items():
            cas, how, note = pick_cas(cas_app[kind].get(k), rec.get('cas', []))
            if cas: cas_out[kind][k] = cas
            if how: cas_out['checked'][kind][k] = how
            if note: log.append(f'CAS {kind} {k} {rec["name"]}: {note}')
            elif not how: log.append(f'CAS not checked {kind} {k} {rec["name"]}: {cas or "none"}')
            g = pick_ghs(rec.get('ghs'), (names or {}).get(kind, {}).get(k, [rec['name']]))
            if g: ghs_out[kind][k] = g
    return cas_out, ghs_out, log

if __name__ == '__main__':
    check = json.load(open(os.path.join(here, 'pubchem-check.json')))
    cas_app = json.load(open(os.path.join(root, 'src/lib/pro/cas.json')))
    comps = json.load(open(os.path.join(root, 'src/lib/toolkit/compounds.json')))
    names = {'compounds': {str(c['CID']): [c['name'], c.get('Title'), c.get('IUPACName'), c.get('alias')] for c in comps}, 'elements': {k: [v['name']] for k, v in check['elements'].items()}}
    cas_out, ghs_out, log = build(check, cas_app, names)
    json.dump(cas_out, open(os.path.join(root, 'src/lib/pro/cas.json'), 'w'), separators=(',', ':'))
    json.dump(ghs_out, open(os.path.join(root, 'src/lib/pro/ghs.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('\n'.join(log)); print(f"checked CAS: {len(cas_out['checked']['elements'])} elements, {len(cas_out['checked']['compounds'])} compounds; hazard labels: {len(ghs_out['elements'])} elements, {len(ghs_out['compounds'])} compounds")
