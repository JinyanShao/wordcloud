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

# Curated Lexique 4 noun gender fixes:
# - arc-en-ciel mislabeled 'f' -> 'm'
# - Single-gender nouns mislabeled epicene 'e' -> 'm' / 'f'
# - Nouns missing gender in Lexique 4 (or differing only by oe/œ ligature)
NOM_GENRE_OVERRIDES = {
    'alentour': 'm',
    'après-midi': 'e',
    'arc-en-ciel': 'm',
    "aujourd'hui": 'm',
    'aurore': 'f',
    'automne': 'm',
    'banane': 'f',
    'banque': 'f',
    'beaux-arts': 'm',
    'best-seller': 'm',
    'bloc-notes': 'm',
    'boeuf': 'm',
    'bonhomme': 'm',
    'bonus': 'm',
    'bordure': 'f',
    'bulle': 'f',
    'centre-ville': 'm',
    'cerise': 'f',
    'chut': 'm',
    'chère': 'f',
    'clone': 'm',
    'coffre-fort': 'm',
    'cosmétique': 'm',
    'couturière': 'f',
    'environ': 'm',
    'fast-food': 'm',
    'flash-back': 'm',
    'foetus': 'm',
    'fourmilière': 'f',
    'grand-chose': 'm',
    'grands-parents': 'm',
    'gratte-ciel': 'm',
    'gîte': 'm',
    'laissez-passer': 'm',
    'liquide': 'm',
    'litre': 'm',
    'légume': 'm',
    'manoeuvre': 'f',
    'marque': 'f',
    'masque': 'm',
    'mi-temps': 'e',
    'micro': 'm',
    'micro-onde': 'f',
    'modèle': 'm',
    'monte': 'f',
    'noeud': 'm',
    'nouveau-né': 'm',
    'nouvelle': 'f',
    'nébuleuse': 'f',
    'oeuf': 'm',
    'orange': 'f',
    'pamplemousse': 'm',
    'part': 'f',
    'petite-fille': 'f',
    'phonographe': 'm',
    'porte-parole': 'e',
    'pousse': 'f',
    'princesse': 'f',
    'prétexte': 'm',
    'pur-sang': 'm',
    'radio': 'f',
    'robot': 'm',
    'samba': 'f',
    'sans-abri': 'e',
    'sauce': 'f',
    'science-fiction': 'f',
    'sors': 'm',
    'sous-sol': 'm',
    'station-service': 'f',
    'sud-est': 'm',
    'sœur': 'f',
    'tee-shirt': 'm',
    'tempo': 'm',
    'trouble': 'm',
    'télégraphe': 'm',
    'vestiaire': 'm',
    'évêque': 'm',
    'œil': 'm',
}

FORM_ORTHO_NORMALIZATIONS = {
    'boeufs': 'bœufs',
    'soeurs': 'sœurs',
    'oeils': 'œils',
    'oeufs': 'œufs',
}


def normalize_nom_forms(nom_genre: str, picked: list[list[str]]) -> tuple[str, list[list[str]]]:
    """Normalize orthography, infer missing noun gender from forms, and unify plural tags."""
    normalized = [[FORM_ORTHO_NORMALIZATIONS.get(mot, mot), tag] for mot, tag in picked]
    if not nom_genre and normalized:
        tags = {tag for _, tag in normalized}
        if tags == {'阴性复数'}:
            nom_genre = 'f'
        elif tags == {'阳性复数'}:
            nom_genre = 'm'
    has_fem_singular = any(tag == '阴性单数' for _, tag in normalized)
    fixed = []
    for mot, tag in normalized:
        if nom_genre == 'e' and tag in {'阳性复数', '阴性复数'} and not has_fem_singular:
            tag = '复数'
        elif nom_genre == 'f' and tag == '阳性复数':
            tag = '阴性复数'
        elif nom_genre == 'm' and tag == '阴性复数' and not has_fem_singular:
            tag = '阳性复数'
        fixed.append([mot, tag])
    return nom_genre, fixed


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
    # Support oe/œ ligature variants in Lexique 4 lookups (e.g. sœur vs soeur)
    for (lemma, pos), target in list(nodes.items()):
        alt = lemma.replace('œ', 'oe')
        if alt != lemma and (alt, pos) not in nodes:
            nodes[(alt, pos)] = target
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

            if mot == lemma or mot.replace('oe', 'œ') == lemma or row['14_IsLem'] == '1':
                ipa = (row['3_Phono_IPA'] or '').strip()
                nom_genre = genre if node_pos == 'NOM' else ''
                if ipa or nom_genre:
                    score = (1 if (mot == lemma or mot.replace('oe', 'œ') == lemma) else 0, 1 if row['14_IsLem'] == '1' else 0, freq_lem)
                    prev = best.get(nid)
                    if prev is None or score > prev[0]:
                        best[nid] = (score, [ipa, nom_genre])

            if mot and mot != lemma and mot.replace('oe', 'œ') != lemma and node_pos in {'NOM', 'ADJ', 'VER'}:
                tag = describe_form_tag(node_pos, genre, nombre, info_ver)
                # Keep highest-frequency entry per surface form
                prev_f = forms_by_node[nid].get(mot)
                if prev_f is None or freq_mot > prev_f[0]:
                    forms_by_node[nid][mot] = (freq_mot, tag)

    nodes_by_id = {n[0]: (n[1], n[2]) for n in runtime_nodes}
    buckets = [{} for _ in range(BUCKET_COUNT)]
    all_ids = set(best) | set(forms_by_node)
    for nid in sorted(all_ids):
        ipa, nom_genre = best[nid][1] if nid in best else ('', '')
        lemma, node_pos = nodes_by_id[nid]
        if node_pos == 'NOM' and lemma in NOM_GENRE_OVERRIDES:
            nom_genre = NOM_GENRE_OVERRIDES[lemma]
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
        if node_pos == 'NOM':
            nom_genre, picked = normalize_nom_forms(nom_genre, picked)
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
