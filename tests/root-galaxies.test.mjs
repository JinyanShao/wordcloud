import { describe, expect, test } from 'bun:test';
import { ROOT_GALAXIES, buildRootGalaxies } from '../learning/root-galaxies.mjs';

describe('root-galaxies', () => {
  test('clusters French words into expected Latin/Greek root nebulae and excludes false positives', () => {
    const sampleNodes = [
      { id: '1', word: 'écrire', status: 'eligible', freq: 500 },
      { id: '2', word: 'description', status: 'eligible', freq: 120 },
      { id: '3', word: 'manuscrit', status: 'eligible', freq: 40 },
      { id: '4', word: 'écrin', status: 'eligible', freq: 5 }, // excluded from scrib
      { id: '5', word: 'conduire', status: 'eligible', freq: 300 },
      { id: '6', word: 'produire', status: 'eligible', freq: 280 },
      { id: '7', word: 'éducation', status: 'eligible', freq: 190 },
      { id: '8', word: 'venir', status: 'eligible', freq: 700 },
      { id: '9', word: 'devenir', status: 'eligible', freq: 450 },
      { id: '10', word: 'souvenir', status: 'eligible', freq: 220 },
      { id: '11', word: 'vent', status: 'eligible', freq: 200 }, // excluded from ven
      { id: '12', word: 'vendre', status: 'eligible', freq: 180 }, // excluded from ven
    ];

    const { galaxies, galaxyById, nodePositions } = buildRootGalaxies(sampleNodes);
    expect(galaxies.length).toBe(3);

    const scrib = galaxyById.get('scrib');
    expect(scrib.members.map((m) => m.word)).toEqual(['écrire', 'description', 'manuscrit']);
    expect(nodePositions.has('4')).toBe(false);

    const duc = galaxyById.get('duc');
    expect(duc.members.map((m) => m.word)).toEqual(['conduire', 'produire', 'éducation']);

    const ven = galaxyById.get('ven');
    expect(ven.members.map((m) => m.word)).toEqual(['venir', 'devenir', 'souvenir']);
    expect(nodePositions.has('11')).toBe(false);
    expect(nodePositions.has('12')).toBe(false);

    // Core word sits at galaxy center
    const corePos = nodePositions.get('8');
    expect(corePos.x).toBe(ven.cx);
    expect(corePos.y).toBe(ven.cy);
  });

  test('ROOT_GALAXIES entries have complete bilingual metadata', () => {
    for (const g of ROOT_GALAXIES) {
      expect(g.id).toBeTruthy();
      expect(g.root).toBeTruthy();
      expect(['latin', 'greek']).toContain(g.origin);
      expect(g.meaning_zh).toBeTruthy();
      expect(g.meaning_fr).toBeTruthy();
      expect(/[\u4e00-\u9fff]/.test(g.meaning_fr)).toBe(false);
      expect(g.patterns.length).toBeGreaterThan(0);
    }
  });

  test('tightened regex boundaries exclude false positives for dic, leg, fac, cap, scrib', () => {
    const nodes = [
      // scrib: valid + false positives
      { id: 's1', word: 'décrire', status: 'eligible', freq: 300 },
      { id: 's2', word: 'inscrire', status: 'eligible', freq: 250 },
      { id: 's3', word: 'écrier', status: 'eligible', freq: 50 },
      { id: 's4', word: 'décrier', status: 'eligible', freq: 10 },
      { id: 's5', word: 'discrimination', status: 'eligible', freq: 80 },
      // dic: valid + false positives
      { id: 'd1', word: 'dire', status: 'eligible', freq: 900 },
      { id: 'd2', word: 'contredire', status: 'eligible', freq: 60 },
      { id: 'd3', word: 'interdiction', status: 'eligible', freq: 110 },
      { id: 'd4', word: 'directeur', status: 'eligible', freq: 400 },
      { id: 'd5', word: 'discuter', status: 'eligible', freq: 350 },
      { id: 'd6', word: 'disparaître', status: 'eligible', freq: 320 },
      { id: 'd7', word: 'méditerranéen', status: 'eligible', freq: 90 },
      // leg: valid + false positives (including lex/legis legal words)
      { id: 'l1', word: 'lire', status: 'eligible', freq: 600 },
      { id: 'l2', word: 'lecture', status: 'eligible', freq: 200 },
      { id: 'l3', word: 'élite', status: 'eligible', freq: 100 },
      { id: 'l4', word: 'littérature', status: 'eligible', freq: 180 },
      { id: 'l5', word: 'littoral', status: 'eligible', freq: 70 },
      { id: 'l6', word: 'liste', status: 'eligible', freq: 250 },
      { id: 'l7', word: 'litre', status: 'eligible', freq: 120 },
      { id: 'l8', word: 'lisse', status: 'eligible', freq: 40 },
      { id: 'l9', word: 'lis', status: 'eligible', freq: 30 },
      { id: 'l10', word: 'légal', status: 'eligible', freq: 140 },
      { id: 'l11', word: 'législatif', status: 'eligible', freq: 80 },
      { id: 'l12', word: 'illégitime', status: 'eligible', freq: 40 },
      // vid: valid + false positive voire
      { id: 'v1', word: 'voir', status: 'eligible', freq: 900 },
      { id: 'v2', word: 'visage', status: 'eligible', freq: 400 },
      { id: 'v3', word: 'voire', status: 'eligible', freq: 120 },
      // port: valid + port (portus) / porte / portail (porta)
      { id: 'p1', word: 'porter', status: 'eligible', freq: 700 },
      { id: 'p2', word: 'transporter', status: 'eligible', freq: 200 },
      { id: 'p3', word: 'port', status: 'eligible', freq: 300 },
      { id: 'p4', word: 'porte', status: 'eligible', freq: 500 },
      { id: 'p5', word: 'portail', status: 'eligible', freq: 90 },
      // fac: valid + false positives
      { id: 'f1', word: 'faire', status: 'eligible', freq: 950 },
      { id: 'f2', word: 'facile', status: 'eligible', freq: 400 },
      { id: 'f3', word: 'efficace', status: 'eligible', freq: 220 },
      { id: 'f4', word: 'faillir', status: 'eligible', freq: 80 },
      { id: 'f5', word: 'faille', status: 'eligible', freq: 60 },
      { id: 'f6', word: 'faiblir', status: 'eligible', freq: 50 },
      { id: 'f7', word: 'faisceau', status: 'eligible', freq: 30 },
      { id: 'f8', word: 'ficelle', status: 'eligible', freq: 40 },
      // cap: valid + false positives
      { id: 'c1', word: 'capable', status: 'eligible', freq: 500 },
      { id: 'c2', word: 'capturer', status: 'eligible', freq: 90 },
      { id: 'c3', word: 'recevoir', status: 'eligible', freq: 450 },
      { id: 'c4', word: 'capital', status: 'eligible', freq: 300 },
      { id: 'c5', word: 'capitaine', status: 'eligible', freq: 150 },
      { id: 'c6', word: 'capitalisme', status: 'eligible', freq: 70 },
    ];

    const { galaxyById, nodePositions } = buildRootGalaxies(nodes);

    expect(galaxyById.get('scrib').members.map((m) => m.word)).toEqual(['décrire', 'inscrire']);
    expect(galaxyById.get('dic').members.map((m) => m.word)).toEqual(['dire', 'interdiction', 'contredire']);
    expect(galaxyById.get('leg').members.map((m) => m.word)).toEqual(['lire', 'lecture', 'élite']);
    expect(galaxyById.get('fac').members.map((m) => m.word)).toEqual(['faire', 'facile', 'efficace']);
    expect(galaxyById.get('cap').members.map((m) => m.word)).toEqual(['capable', 'recevoir', 'capturer']);
    expect(galaxyById.get('vid').members.map((m) => m.word)).toEqual(['voir', 'visage']);
    expect(galaxyById.get('port').members.map((m) => m.word)).toEqual(['porter', 'transporter']);

    for (const excludedId of ['s3', 's4', 's5', 'd4', 'd5', 'd6', 'd7', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9', 'l10', 'l11', 'l12', 'v3', 'p3', 'p4', 'p5', 'f4', 'f5', 'f6', 'f7', 'f8', 'c4', 'c5', 'c6']) {
      expect(nodePositions.has(excludedId)).toBe(false);
    }
  });

  test('press galaxy excludes pré- + sentir words (pressentir / pressentiment)', () => {
    const nodes = [
      { id: 'pr1', word: 'presser', status: 'eligible', freq: 200 },
      { id: 'pr2', word: 'impression', status: 'eligible', freq: 300 },
      { id: 'pr3', word: 'pressentir', status: 'eligible', freq: 50 },
      { id: 'pr4', word: 'pressentiment', status: 'eligible', freq: 40 },
    ];
    const { galaxyById, nodePositions } = buildRootGalaxies(nodes);
    expect(galaxyById.get('press').members.map((m) => m.word)).toEqual(['impression', 'presser']);
    expect(nodePositions.has('pr3')).toBe(false);
    expect(nodePositions.has('pr4')).toBe(false);
  });

  test('homographs and etymological false friends are separated by POS and root (lire NOM, pause, portus, tendere, dividere)', () => {
    const nodes = [
      // legere vs libra (la lire currency)
      { id: 'lg1', word: 'lire', pos: 'VER', status: 'eligible', freq: 600 },
      { id: 'lg2', word: 'lecture', pos: 'NOM', status: 'eligible', freq: 200 },
      { id: 'lg3', word: 'lire', pos: 'NOM', status: 'eligible', freq: 15 },
      // ponere/poser vs Greek pausis (pause)
      { id: 'ps1', word: 'poser', pos: 'VER', status: 'eligible', freq: 300 },
      { id: 'ps2', word: 'composer', pos: 'VER', status: 'eligible', freq: 250 },
      { id: 'ps3', word: 'pause', pos: 'NOM', status: 'eligible', freq: 120 },
      // portare vs portus/porta (passeport, aéroport, opportun, comporte NOM)
      { id: 'pt1', word: 'important', pos: 'ADJ', status: 'eligible', freq: 800 },
      { id: 'pt2', word: 'comportement', pos: 'NOM', status: 'eligible', freq: 300 },
      { id: 'pt3', word: 'passeport', pos: 'NOM', status: 'eligible', freq: 90 },
      { id: 'pt4', word: 'aéroport', pos: 'NOM', status: 'eligible', freq: 150 },
      { id: 'pt5', word: 'opportunité', pos: 'NOM', status: 'eligible', freq: 110 },
      { id: 'pt6', word: 'comporte', pos: 'NOM', status: 'eligible', freq: 2 },
      // tenere vs tendere (attention, intention)
      { id: 'tn1', word: 'appartenir', pos: 'VER', status: 'eligible', freq: 350 },
      { id: 'tn2', word: 'détention', pos: 'NOM', status: 'eligible', freq: 80 },
      { id: 'tn3', word: 'attention', pos: 'NOM', status: 'eligible', freq: 600 },
      { id: 'tn4', word: 'intention', pos: 'NOM', status: 'eligible', freq: 220 },
      // videre vs dividere
      { id: 'vd1', word: 'télévision', pos: 'NOM', status: 'eligible', freq: 400 },
      { id: 'vd2', word: 'invisible', pos: 'ADJ', status: 'eligible', freq: 120 },
      { id: 'vd3', word: 'diviser', pos: 'VER', status: 'eligible', freq: 160 },
      { id: 'vd4', word: 'division', pos: 'NOM', status: 'eligible', freq: 140 },
    ];
    const { galaxyById, nodePositions } = buildRootGalaxies(nodes);
    expect(galaxyById.get('leg').members.map((m) => `${m.word}|${m.pos}`)).toEqual(['lire|VER', 'lecture|NOM']);
    expect(nodePositions.has('lg3')).toBe(false);
    expect(galaxyById.get('pos').members.map((m) => m.word)).toEqual(['poser', 'composer']);
    expect(nodePositions.has('ps3')).toBe(false);
    expect(galaxyById.get('port').members.map((m) => m.word)).toEqual(['important', 'comportement']);
    for (const id of ['pt3', 'pt4', 'pt5', 'pt6', 'tn3', 'tn4', 'vd3', 'vd4']) {
      expect(nodePositions.has(id)).toBe(false);
    }
    expect(galaxyById.get('ten').members.map((m) => m.word)).toEqual(['appartenir', 'détention']);
    expect(galaxyById.get('vid').members.map((m) => m.word)).toEqual(['télévision', 'invisible']);
  });
});
