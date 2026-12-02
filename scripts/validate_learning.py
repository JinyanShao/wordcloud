#!/usr/bin/env python3
"""Verify browser learning assets against the runtime and optional ATILF exports."""
import argparse
import collections
import json
import xml.etree.ElementTree as ET
from functools import reduce
from pathlib import Path

from build_form_index import BUCKET_COUNT, fold
from runtime_graph import ROOT, load_runtime

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--atilf', type=Path, help='directory holding the four v3.2 BEL XML files')
args = parser.parse_args()
runtime = load_runtime()
nodes = {row[0]: row for row in runtime['nodes']}
learning = ROOT / 'learning'
contexts = json.loads((learning / 'contexts.json').read_text())
expected = collections.defaultdict(list)
for node, rows in contexts.items():
    assert int(node) in nodes and rows, node
    senses = {(g['entry'], s['number']) for g in runtime['senses'][node] for s in g['senses']}
    for row in rows:
        assert (row['entry'], row['sense']) in senses, (node, row)
        assert row['fr'] and row['zh'] and row['source'] and row['example'], (node, row)
        assert len(row['example'].split()) <= 20 and row['rl'] > 0 and row['bel'] > 0, row
        expected[row['bel']].append(row)

if args.atilf:
    found = set()
    paths = sorted(args.atilf.glob('bel-*.xml'))
    assert len(paths) == 4, paths
    for path in paths:
        for _, element in ET.iterparse(path, events=('end',)):
            if not element.tag.endswith('}cit'):
                continue
            key = int(element.get('source').split(':')[-1])
            for row in expected[key] if key in expected else []:
                for quote in element.iter():
                    if not quote.tag.endswith('}quote'):
                        continue
                    text = ' '.join(''.join(quote.itertext()).split())
                    ids = {seg.get('source', '').rsplit('/', 1)[-1] for seg in quote.iter()}
                    if row['example'] in text and str(row['rl']) in ids:
                        found.add((row['bel'],row['rl'],row['example']))
            element.clear()
    missing = [(r['bel'],r['rl'],r['example']) for rows in contexts.values() for r in rows
               if (r['bel'],r['rl'],r['example']) not in found]
    assert not missing, missing

num_forms = 0
for bucket in range(BUCKET_COUNT):
    forms = json.loads((learning / 'forms' / f'{bucket}.json').read_text())
    for word, matches in forms.items():
        assert reduce(lambda h, ch: (h * 31 + ord(ch)) % BUCKET_COUNT, word, 0) == bucket
        assert matches and len({tuple(row) for row in matches}) == len(matches)
        for node, form, _ in matches:
            assert node in nodes and fold(form) == word and form != nodes[node][1], (node, form)
    num_forms += len(forms)

num_meta = 0
for bucket in range(BUCKET_COUNT):
    meta = json.loads((learning / 'meta' / f'{bucket}.json').read_text())
    for nid_str, payload in meta.items():
        nid = int(nid_str)
        assert nid in nodes and nid % BUCKET_COUNT == bucket, (nid_str, bucket)
        assert isinstance(payload, list) and len(payload) == 3, (nid_str, payload)
        ipa, genre, forms_list = payload
        assert isinstance(ipa, str) and genre in {'', 'm', 'f', 'e'}, (nid_str, payload)
        assert isinstance(forms_list, list) and all(isinstance(x, list) and len(x) == 2 for x in forms_list), (nid_str, payload)
    num_meta += len(meta)

print(json.dumps({'context_lexemes':len(contexts), 'context_senses':sum(len(rows) for rows in contexts.values()),
                  'patterns':sum('pattern' in row for rows in contexts.values() for row in rows),
                  'form_keys':num_forms, 'meta_nodes':num_meta, 'atilf_extracts_checked':bool(args.atilf)}))
