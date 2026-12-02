#!/usr/bin/env python3
"""Index attested Lexique 4 word forms against exact graph lemma and POS."""
import argparse
import csv
import hashlib
from functools import reduce
import json
import unicodedata
from collections import defaultdict

from runtime_graph import ROOT, load_runtime

BUCKET_COUNT = 64
BASE = ROOT / 'learning' / 'forms'


def fold(word):
    return ''.join(ch for ch in unicodedata.normalize('NFD', word.lower()) if not '\u0300' <= ch <= '\u036f')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', nargs='?', default=ROOT / 'data/raw/Lexique400.tsv')
    args = parser.parse_args()
    nodes = {(n[1], n[2]): n[0] for n in load_runtime()['nodes']}
    buckets = [defaultdict(set) for _ in range(BUCKET_COUNT)]
    with open(args.source, newline='', encoding='utf-8-sig') as source:
        for row in csv.DictReader(source, delimiter='\t'):
            form, lemma, pos = (row[k] for k in ('1_Mot', '4_Lemme', '5_Cgram'))
            pos = 'VER' if pos == 'AUX' else pos
            node = nodes.get((lemma, pos))
            if node is None or form == lemma or not form:
                continue
            key = fold(form)
            if not key:
                continue
            detail = row['7_Genre'] + row['8_Nombre'] if pos in {'ADJ', 'NOM'} else ''
            buckets[reduce(lambda h, ch: (h * 31 + ord(ch)) % BUCKET_COUNT, key, 0)][key].add((node, form, detail))
    BASE.mkdir(parents=True, exist_ok=True)
    for slot, bucket in enumerate(buckets):
        path = BASE / f'{slot}.json'
        path.write_text(json.dumps({word: sorted(entries) for word, entries in sorted(bucket.items())},
                                   ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    with open(args.source, 'rb') as source:
        digest = hashlib.file_digest(source, 'sha256').hexdigest()
    print(json.dumps({'keys': sum(map(len, buckets)), 'candidates': sum(len(rows) for b in buckets for rows in b.values()),
                      'sha256': digest}))


if __name__ == '__main__':
    main()
