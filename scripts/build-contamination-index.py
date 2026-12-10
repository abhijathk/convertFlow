#!/usr/bin/env python3
"""Build public/data/benchmarks-13gram.bin: hashed 13-word windows of public eval sets, for the Contamination Check.

Usage: python3 scripts/build-contamination-index.py <dir with the parquet files>
Sources (Hugging Face): openai/gsm8k (main/test), cais/mmlu (all/test), Rowan/hellaswag (validation + test ctx),
openai/openai_humaneval (test prompts), allenai/ai2_arc (ARC-Challenge + ARC-Easy test), google/IFEval (prompts).

Format: records of 6 bytes, sorted: 5-byte big-endian key (FNV-1a-32 of the window << 8 | low byte of a second
FNV-1a-32 with another seed) + 1-byte benchmark id. Every 6th window (and the last) of each item is stored, so any
verbatim copy of 18+ consecutive words is always found. Items shorter than 13 words store the whole item.
Must match src/lib/utilities/tools/contamination-check.ts (normalisation, hashing, window size).
"""
import sys, re, json, struct
import pyarrow.parquet as pq

BENCH = ['GSM8K', 'MMLU', 'HellaSwag', 'HumanEval', 'ARC', 'IFEval']
N, STRIDE, MIN_SHORT = 13, 6, 6

def norm(t): return re.sub(r'[^a-z0-9]+', ' ', t.lower()).split()
def fnv(s, basis):
    h = basis
    for b in s.encode('utf-8'): h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return h
def key(gram): return (fnv(gram, 0x811C9DC5) << 8) | (fnv(gram, 0x811C9DC5 ^ 0xDEADBEEF) & 0xFF)

def items(d):
    rd = lambda n: pq.read_table(f'{d}/{n}.parquet').to_pylist()
    yield from (('GSM8K', r['question']) for r in rd('gsm8k'))
    yield from (('MMLU', r['question']) for r in rd('mmlu'))
    for n in ('hsval', 'hstest'): yield from (('HellaSwag', r['ctx']) for r in rd(n))
    yield from (('HumanEval', r['prompt']) for r in rd('he'))
    for n in ('arcc', 'arce'): yield from (('ARC', r['question']) for r in rd(n))
    yield from (('IFEval', r['prompt']) for r in rd('ifeval'))

def main(d):
    recs, counts = set(), {b: 0 for b in BENCH}
    for bench, text in items(d):
        w = norm(text); bid = BENCH.index(bench); counts[bench] += 1
        if len(w) < N:
            if len(w) >= MIN_SHORT: recs.add((key(' '.join(w)), bid))
            continue
        starts = list(range(0, len(w) - N + 1, STRIDE))
        if starts[-1] != len(w) - N: starts.append(len(w) - N)
        for i in starts: recs.add((key(' '.join(w[i:i + N])), bid))
    out = bytearray()
    for k, bid in sorted(recs): out += k.to_bytes(5, 'big') + bytes([bid])
    open('public/data/benchmarks-13gram.bin', 'wb').write(out)
    json.dump({'benchmarks': BENCH, 'items': counts, 'records': len(recs), 'window': N, 'stride': STRIDE}, open('public/data/benchmarks-13gram.json', 'w'), indent=1)
    print(len(recs), 'records,', len(out), 'bytes', counts)

main(sys.argv[1])
