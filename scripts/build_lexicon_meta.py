#!/usr/bin/env python3
"""Build bucketed Lexique 4 IPA pronunciation and noun gender metadata for runtime nodes."""
import argparse
import csv
import json
from pathlib import Path

from runtime_graph import ROOT, load_runtime

BUCKET_COUNT = 64
BASE = ROOT / 'learning' / 'meta'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', nargs='?', default=ROOT / 'data/raw/Lexique400.tsv')
    args = parser.parse_args()

    runtime_nodes = load_runtime()['nodes']
    nodes = {(n[1], n[2]): (n[0], n[2]) for n in runtime_nodes}
    best = {}

    with open(args.source, newline='', encoding='utf-8-sig') as source:
        for row in csv.DictReader(source, delimiter='\t'):
            pos = 'VER' if row['5_Cgram'] == 'AUX' else row['5_Cgram']
            key = (row['4_Lemme'], pos)
            target = nodes.get(key)
            if target is None:
                continue
            if row['1_Mot'] != row['4_Lemme'] and row['14_IsLem'] != '1':
                continue
            nid, node_pos = target
            ipa = (row['3_Phono_IPA'] or '').strip()
            genre = (row['7_Genre'] or '').strip() if node_pos == 'NOM' else ''
            if not ipa and not genre:
                continue
            is_lem = 1 if row['14_IsLem'] == '1' else 0
            exact_mot = 1 if row['1_Mot'] == row['4_Lemme'] else 0
            freq = float(row['12_FreqLemme'] or 0.0)
            score = (exact_mot, is_lem, freq)
            prev = best.get(nid)
            if prev is None or score > prev[0]:
                best[nid] = (score, [ipa, genre])

    buckets = [{} for _ in range(BUCKET_COUNT)]
    for nid, (_, payload) in sorted(best.items()):
        buckets[nid % BUCKET_COUNT][str(nid)] = payload

    BASE.mkdir(parents=True, exist_ok=True)
    for slot, bucket in enumerate(buckets):
        path = BASE / f'{slot}.json'
        path.write_text(json.dumps(bucket, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')

    print(json.dumps({'meta_nodes': len(best), 'total_nodes': len(runtime_nodes), 'buckets': BUCKET_COUNT}))


if __name__ == '__main__':
    main()
