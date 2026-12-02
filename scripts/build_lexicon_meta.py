#!/usr/bin/env python3
"""Build bucketed Lexique 4 IPA, noun gender, and top attested forms for runtime nodes."""
import argparse
import csv
import json
from collections import defaultdict

from runtime_graph import ROOT, load_runtime

BUCKET_COUNT = 64
BASE = ROOT / 'learning' / 'meta'

VER_TAG_PRIORITY = [
    ('ind:pre', '现在时'),
    ('par:pas', '过去分词'),
    ('ind:imp', '未完成过去'),
    ('ind:fut', '将来时'),
    ('imp:pre', '命令式'),
    ('sub:pre', '虚拟式'),
    ('cnd:pre', '条件式'),
    ('par:pre', '现在分词'),
]


def describe_form_tag(pos: str, genre: str, nombre: str, info_ver: str) -> str:
    if pos == 'VER':
        for prefix, label in VER_TAG_PRIORITY:
            if prefix in info_ver:
                return label
        return '变位'
    parts = []
    if genre == 'f':
        parts.append('阴性')
    elif genre == 'm':
        parts.append('阳性')
    if nombre == 'p':
        parts.append('复数')
    elif nombre == 's' and genre == 'f':
        parts.append('单数')
    return ''.join(parts) or '词形'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', nargs='?', default=ROOT / 'data/raw/Lexique400.tsv')
    args = parser.parse_args()

    runtime_nodes = load_runtime()['nodes']
    nodes = {(n[1], n[2]): (n[0], n[1], n[2]) for n in runtime_nodes}
    best = {}
    forms_by_node = defaultdict(dict)

    with open(args.source, newline='', encoding='utf-8-sig') as source:
        for row in csv.DictReader(source, delimiter='\t'):
            pos = 'VER' if row['5_Cgram'] == 'AUX' else row['5_Cgram']
            key = (row['4_Lemme'], pos)
            target = nodes.get(key)
            if target is None:
                continue
            nid, lemma, node_pos = target
            mot = (row['1_Mot'] or '').strip()
            freq_mot = float(row['10_FreqMot'] or 0.0)
            freq_lem = float(row['12_FreqLemme'] or 0.0)
            genre = (row['7_Genre'] or '').strip()
            nombre = (row['8_Nombre'] or '').strip()
            info_ver = (row['9_InfoVER'] or '').strip()

            if mot == lemma or row['14_IsLem'] == '1':
                ipa = (row['3_Phono_IPA'] or '').strip()
                nom_genre = genre if node_pos == 'NOM' else ''
                if ipa or nom_genre:
                    score = (1 if mot == lemma else 0, 1 if row['14_IsLem'] == '1' else 0, freq_lem)
                    prev = best.get(nid)
                    if prev is None or score > prev[0]:
                        best[nid] = (score, [ipa, nom_genre])

            if mot and mot != lemma and node_pos in {'NOM', 'ADJ', 'VER'}:
                tag = describe_form_tag(node_pos, genre, nombre, info_ver)
                # Keep highest-frequency entry per surface form
                prev_f = forms_by_node[nid].get(mot)
                if prev_f is None or freq_mot > prev_f[0]:
                    forms_by_node[nid][mot] = (freq_mot, tag)

    buckets = [{} for _ in range(BUCKET_COUNT)]
    all_ids = set(best) | set(forms_by_node)
    for nid in sorted(all_ids):
        ipa, nom_genre = best[nid][1] if nid in best else ('', '')
        raw_forms = forms_by_node.get(nid, {})
        # Prefer diverse tags first, sorted by corpus frequency
        ranked = sorted(raw_forms.items(), key=lambda kv: (-kv[1][0], kv[0]))
        picked = []
        seen_tags = set()
        for mot, (_, tag) in ranked:
            if tag not in seen_tags:
                picked.append([mot, tag])
                seen_tags.add(tag)
            if len(picked) >= 5:
                break
        if len(picked) < 5:
            picked_mots = {p[0] for p in picked}
            for mot, (_, tag) in ranked:
                if mot not in picked_mots:
                    picked.append([mot, tag])
                    picked_mots.add(mot)
                if len(picked) >= 5:
                    break
        buckets[nid % BUCKET_COUNT][str(nid)] = [ipa, nom_genre, picked]

    BASE.mkdir(parents=True, exist_ok=True)
    for slot, bucket in enumerate(buckets):
        path = BASE / f'{slot}.json'
        path.write_text(json.dumps(bucket, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')

    print(json.dumps({
        'meta_nodes': len(all_ids),
        'with_forms': sum(1 for nid in all_ids if forms_by_node.get(nid)),
        'total_nodes': len(runtime_nodes),
        'buckets': BUCKET_COUNT,
    }))


if __name__ == '__main__':
    main()
