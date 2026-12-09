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
});
