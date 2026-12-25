"""Checks build.py's rules on a small made-up sample: python3 scripts/pro-data/test_build.py"""
import sys, json
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import build, pick_ghs, pick_cas
check = {'fetched': '2026-12-25', 'elements': {'26': {'name': 'Iron', 'cas': [{'cas': '7439-89-6', 'source': 'CAS Common Chemistry'}], 'ghs': []}},
  'compounds': {'702': {'name': 'Ethanol', 'cas': [{'cas': '64-17-5', 'source': 'CAS Common Chemistry'}, {'cas': '64-17-5', 'source': 'EPA DSSTox'}],
    'ghs': [{'source': 'Hazardous Substances Data Bank', 'name': 'ethanol', 'pictograms': ['Corrosive'], 'signal': 'Danger', 'hazards': ['H314'], 'note': ''},
            {'source': 'European Chemicals Agency (ECHA)', 'name': 'Ethanol (EC: 200-578-6)', 'pictograms': ['Flammable', 'Irritant'], 'signal': 'Danger', 'hazards': ['H225 (99.7%): Highly Flammable liquid and vapor [Danger Flammable liquids]', 'H319 (88%): Causes serious eye irritation'], 'note': ''}]},
    '999': {'name': 'Wrongium', 'cas': [{'cas': '50-00-0', 'source': 'CAS Common Chemistry'}], 'ghs': None},
    '998': {'name': 'Nosource', 'cas': [{'cas': '64-17-5', 'source': 'EPA DSSTox'}], 'ghs': None}}}
app = {'elements': {'26': '7439-89-6'}, 'compounds': {'702': '64-17-5', '999': '64-17-5', '998': '64-17-5'}}
cas, ghs, log = build(check, app)
assert cas['compounds']['702'] == '64-17-5' and cas['checked']['compounds']['702'] == 'ccc'
assert cas['compounds']['999'] == '50-00-0' and any('999' in l and '-> 50-00-0' in l for l in log)
assert '998' not in cas['checked']['compounds'] and cas['compounds']['998'] == '64-17-5'  # one other source only: unchecked
assert ghs['compounds']['702'] == {'p': ['Flammable', 'Irritant'], 's': 'Danger', 'h': ['H225 (99.7%): Highly Flammable liquid and vapor [Danger Flammable liquids]', 'H319 (88%): Causes serious eye irritation'], 'k': 'n'}
# a harmonised CLP record wins over the notifications summary
g = pick_ghs([{'source': 'European Chemicals Agency (ECHA)', 'name': 'x', 'pictograms': ['Irritant'], 'signal': 'Warning', 'hazards': ['H319 (40%): x'], 'note': ''}, {'source': 'Regulation (EC) No 1272/2008 of the European Parliament and of the Council', 'name': 'y', 'pictograms': ['Flammable'], 'signal': 'Danger', 'hazards': ['H225: y'], 'note': ''}], ['y'])
assert g == {'p': ['Flammable'], 's': 'Danger', 'h': ['H225: y'], 'k': 'h'}
# agreed by two other sources and no conflict
c, how, _ = pick_cas('7761-88-8', [{'cas': '7761-88-8', 'source': 'ECHA'}, {'cas': '7761-88-8', 'source': 'EPA DSSTox'}])
assert how == 'agree'
c, how, _ = pick_cas('497-19-8', [{'cas': '497-19-8', 'source': 'ECHA'}, {'cas': '497-19-8', 'source': 'EPA'}, {'cas': '7542-12-3', 'source': 'EPA'}])
assert how == ''
assert '26' not in ghs['elements']
print('fixture ok')

# a harmonised record for a dye that contains the substance is not the substance's own label
nacl = [{'source': 'Regulation (EC) No 1272/2008 of the European Parliament and of the Council', 'name': 'product-by-process definition polyazodyestuff obtained by coupling', 'pictograms': ['Corrosive'], 'signal': 'Danger', 'hazards': ['H318: x'], 'note': ''},
        {'source': 'European Chemicals Agency (ECHA)', 'name': 'Sodium chloride (EC: 231-598-3)', 'pictograms': ['Irritant'], 'signal': 'Warning', 'hazards': ['H319 (10.8%): Causes serious eye irritation'], 'note': 'Reported as not meeting GHS hazard criteria per 1,840 of 2063 reports by companies.'}]
g = pick_ghs(nacl, ['Sodium Chloride'])
assert g == {'p': [], 's': '', 'h': ['H319 (10.8%): Causes serious eye irritation'], 'k': 'n', 'nc': '1,840 of 2,063'}, g
w = pick_ghs([{'source': 'European Chemicals Agency (ECHA)', 'name': 'Water (EC: 231-791-2)', 'pictograms': [], 'signal': '', 'hazards': ['Not Classified'], 'note': ''}], ['Water'])
assert w['nc'] == 'all' and not w['p'] and not w['h']
e = pick_ghs([{'source': 'Regulation (EC) No 1272/2008 of the European Parliament and of the Council', 'name': 'ethanol; ethyl alcohol', 'pictograms': ['Flammable'], 'signal': 'Danger', 'hazards': ['H225: y'], 'note': ''}], ['Ethanol'])
assert e['k'] == 'h'
print('substance matching ok')

# a harmonised entry for another substance filed under this one (an ester under phthalic acid) is skipped
ph = pick_ghs([{'source': 'Regulation (EC) No 1272/2008', 'name': '1,2-benzenedicarboxylic acid; di-C6-8-branched alkylesters, C7-rich', 'pictograms': ['Health Hazard'], 'signal': 'Danger', 'hazards': ['H360D ***: x'], 'note': ''},
              {'source': 'European Chemicals Agency (ECHA)', 'name': 'Phthalic acid (EC: 201-873-2)', 'pictograms': ['Irritant'], 'signal': 'Warning', 'hazards': ['H319 (90%): y'], 'note': ''}], ['Phthalic Acid', 'phthalic acid'])
assert ph['k'] == 'n' and ph['s'] == 'Warning', ph
# a form-specific harmonised entry keeps the form, and UK spellings match
mg = pick_ghs([{'source': 'Regulation (EC) No 1272/2008', 'name': 'magnesium powder (pyrophoric)', 'pictograms': ['Flammable'], 'signal': 'Danger', 'hazards': ['H250: z'], 'note': ''}], ['Magnesium'])
assert mg['f'] == 'magnesium powder (pyrophoric)'
al = pick_ghs([{'source': 'Regulation (EC) No 1272/2008', 'name': 'aluminium powder (pyrophoric)', 'pictograms': ['Flammable'], 'signal': 'Danger', 'hazards': ['H250: z'], 'note': ''}], ['Aluminum'])
assert al and al['k'] == 'h'
h2s = pick_ghs([{'source': 'Regulation (EC) No 1272/2008', 'name': 'hydrogen sulphide, hydrogen sulfide', 'pictograms': ['Flammable'], 'signal': 'Danger', 'hazards': ['H220: z'], 'note': ''}], ['Hydrogen Sulfide'])
assert h2s['k'] == 'h'
print('harmonised matching ok')
