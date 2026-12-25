"""Checks build.py's rules on a small made-up sample: python3 scripts/pro-data/test_build.py"""
import sys, json
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import build, pick_ghs, pick_cas
check = {'fetched': '2026-12-25', 'elements': {'26': {'name': 'Iron', 'cas': [{'cas': '7439-89-6', 'source': 'CAS Common Chemistry'}], 'ghs': []}},
  'compounds': {'702': {'name': 'Ethanol', 'cas': [{'cas': '64-17-5', 'source': 'CAS Common Chemistry'}, {'cas': '64-17-5', 'source': 'EPA DSSTox'}],
    'ghs': [{'source': 'Hazardous Substances Data Bank', 'pictograms': ['Corrosive'], 'signal': 'Danger', 'hazards': ['H314'], 'note': ''},
            {'source': 'European Chemicals Agency (ECHA)', 'pictograms': ['Flammable', 'Irritant'], 'signal': 'Danger', 'hazards': ['H225 (99.7%): Highly Flammable liquid and vapor [Danger Flammable liquids]', 'H319 (88%): Causes serious eye irritation'], 'note': ''}]},
    '999': {'name': 'Wrongium', 'cas': [{'cas': '50-00-0', 'source': 'CAS Common Chemistry'}], 'ghs': None},
    '998': {'name': 'Nosource', 'cas': [{'cas': '64-17-5', 'source': 'EPA DSSTox'}], 'ghs': None}}}
app = {'elements': {'26': '7439-89-6'}, 'compounds': {'702': '64-17-5', '999': '64-17-5', '998': '64-17-5'}}
cas, ghs, log = build(check, app)
assert cas['compounds']['702'] == '64-17-5' and '702' in cas['checked']['compounds']
assert cas['compounds']['999'] == '50-00-0' and any('999' in l and 'changed' in l for l in log)
assert '998' not in cas['checked']['compounds'] and cas['compounds']['998'] == '64-17-5'
assert ghs['compounds']['702'] == {'p': ['Flammable', 'Irritant'], 's': 'Danger', 'h': ['H225 (99.7%): Highly Flammable liquid and vapor [Danger Flammable liquids]', 'H319 (88%): Causes serious eye irritation']}
assert '26' not in ghs['elements']
print('fixture ok')
