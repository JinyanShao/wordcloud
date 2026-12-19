#!/usr/bin/env python3
"""Verify browser learning assets against the runtime and optional ATILF exports."""
import argparse
import collections
import json
import re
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

# Audit reproducible indexing, not the truth of every source definition.
def pair(a, b, kind):
    return (*sorted((int(a), int(b))), kind)


catalog = json.loads((learning / 'core-relations.json').read_text())
pair_exclusions = {pair(a, b, '')[:2] for a, b in catalog.get('suppressEdges', ())}
typed_exclusions = {pair(a, b, t) for a, b, t in catalog.get('suppressTypedEdges', ())}

def visible(key):
    return key[:2] not in pair_exclusions and key not in typed_exclusions


required = {
    'core': {key for r in catalog['relations'] if visible(key := pair(r['a'], r['b'], r['relation']))},
    'seed': {key for r in runtime['official_edges'] if r[9] == 'editorial_seed' and visible(key := pair(*r[:3]))},
}
cards = catalog['comparisonCards']['records']
assert catalog['comparisonCards']['examplesSource'] == 'project_authored_usage_examples'
seen = {k: set() for k in (*required, 'new')}
cjk_re = re.compile(r'[\u4e00-\u9fff]')
legal_domains = {'https://www.dictionnaire-academie.fr/', 'https://www.cnrtl.fr/', 'https://fr.wiktionary.org/'}
for card in cards:
    a, b, kind = pair(card['a'], card['b'], card['relation'])
    key = a, b, kind
    assert a in nodes and b in nodes and a != b, key
    assert kind in {'ant', 'compare', 'fam', 'syn', 'cause', 'trap', 'drift'}, key
    assert card['kind'] in {'usage', 'related'}, key
    assert not any(key in bucket for bucket in seen.values()), key
    seen[card['origin']].add(key)
    assert card['fr'].strip() and not cjk_re.search(card['fr']), key
    assert cjk_re.search(card['zh']), key
    assert len(card['examples']) == 2 and len(set(card['examples'])) == 2, key
    for sentence in card['examples']:
        assert len(sentence.split()) >= 2 and not cjk_re.search(sentence), (key, sentence)
    if 'examplesZh' in card:
        assert len(card['examplesZh']) == 2 and all(cjk_re.search(x) for x in card['examplesZh']), key
    for label, url in card.get('sources', ()):
        assert label and any(url.startswith(p) for p in legal_domains), (key, url)
assert all(seen[k] == required[k] for k in required), {
    k: sorted(required[k] ^ seen[k]) for k in required
}
assert len(seen['new']) >= 3, seen['new']
for item in catalog['familyInsights']:
    assert int(item['a']) in nodes and int(item['b']) in nodes and item['a'] != item['b'], item
    assert cjk_re.search(item['note_zh']) and not cjk_re.search(item['note_fr']), item

glosses_by_spelling = collections.defaultdict(lambda: collections.defaultdict(set))
for row in nodes.values():
    if row[4]:
        glosses_by_spelling[row[1].casefold()][row[4]].add(row[2])
unqualified_homographs = sum(any(len(poses) > 1 for poses in glosses.values()) for glosses in glosses_by_spelling.values())

print(json.dumps({
                  'project_comparison_cards': len(cards),
                  'existing_project_pairs_covered': sum(map(len, required.values())),
                  'source_sense_records': sum(len(g['senses']) for rows in runtime['senses'].values() for g in rows),
                  'raw_gloss_homographs_to_withhold': unqualified_homographs,
                  'context_lexemes':len(contexts), 'context_senses':sum(len(rows) for rows in contexts.values()),
                  'patterns':sum('pattern' in row for rows in contexts.values() for row in rows),
                  'form_keys':num_forms, 'meta_nodes':num_meta, 'atilf_extracts_checked':bool(args.atilf)}))
