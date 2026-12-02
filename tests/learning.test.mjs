import {describe, expect, it} from 'bun:test';
import {createStudyStore, studyKey} from '../learning/study-store.mjs';
import {extractSentences, FUNCTION_WORDS, normalizeFrench, rankResolvedCandidates, tokenizeFrench} from '../learning/reader.mjs';
import {createEmptyCard, fsrs, Rating} from '../learning/vendor/ts-fsrs.mjs';

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  let failSet = false;
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      if (failSet) throw new Error('quota exceeded');
      map.set(k, String(v));
    },
    removeItem: (k) => map.delete(k),
    setFail: (v) => { failSet = v; },
    dump: () => Object.fromEntries(map),
  };
}

describe('studyKey', () => {
  it('builds canonical keys for official and personal nodes and skips samples', () => {
    expect(studyKey({id: '13871', word: 'écrire', pos: 'VER', status: 'eligible'})).toBe('écrire|VER');
    expect(studyKey({id: 'mine-1', word: 'approfondir', pos: '我的词', personal: true})).toBe('mine:mine-1');
    expect(studyKey({id: 'family-lent', word: 'lent', status: 'sample'})).toBe('');
    expect(studyKey(null)).toBe('');
  });
});

describe('createStudyStore', () => {
  it('persists updates, prunes default state, and rolls back storage errors', () => {
    const storage = makeStorage();
    const store = createStudyStore(storage, {officialIds: new Set(['13871', '7199'])});

    store.update('écrire|VER', {favorite: true, mastery: 'learning'});
    expect(store.get('écrire|VER')?.favorite).toBe(true);
    expect(store.entries().length).toBe(1);

    storage.setFail(true);
    expect(() => store.update('jour|NOM', {favorite: true})).toThrow();
    expect(store.get('jour|NOM')).toBeUndefined();
    storage.setFail(false);

    store.update('écrire|VER', {favorite: false, mastery: 'new', card: null});
    expect(store.get('écrire|VER')).toBeUndefined();
    expect(store.entries().length).toBe(0);
  });

  it('exports, validates, and restores both study records and personal knowledge map', () => {
    const storage = makeStorage({
      'wordcloud.personal.v2': JSON.stringify({
        nodes: [{id: 'mine-1', word: 'approfondir', pos: '我的词', gloss: '深化', note: '课文', x: 10, y: 20, size: 3.4}],
        edges: [{a: 'mine-1', b: '13871', label: '写作深化'}],
        notes: {'écrire|VER': '注意不规则变位'},
      }),
    });
    const store = createStudyStore(storage, {officialIds: new Set(['13871'])});
    const now = new Date('2026-12-02T09:00:00.000Z');
    const card = fsrs({enable_fuzz: false}).next(createEmptyCard(now), now, Rating.Good).card;
    store.update('écrire|VER', {favorite: true, mastery: 'learning', card});

    const backup = store.exportBackup();
    const freshStorage = makeStorage();
    const restoredStore = createStudyStore(freshStorage, {officialIds: new Set(['13871'])});
    const stats = restoredStore.restoreBackup(backup);

    expect(stats).toEqual({studyCount: 1, personalNodes: 1, personalEdges: 1});
    expect(restoredStore.get('écrire|VER')?.favorite).toBe(true);
    const restoredPersonal = JSON.parse(freshStorage.getItem('wordcloud.personal.v2'));
    expect(restoredPersonal.nodes[0].word).toBe('approfondir');
    expect(restoredPersonal.edges[0].label).toBe('写作深化');
    expect(restoredPersonal.notes['écrire|VER']).toBe('注意不规则变位');

    expect(() => restoredStore.prepareBackup('{"app":"other","version":1}')).toThrow();
    expect(() => restoredStore.prepareBackup('not-json')).toThrow();
  });
});

describe('reader tokenization', () => {
  it('handles French elisions, typographic apostrophes, hyphens, and sentence extraction', () => {
    expect(normalizeFrench('Écrire')).toBe('ecrire');
    const tokens = tokenizeFrench("Aujourd'hui, l'école d’été est peut-être ouverte. J'aime lire!");
    const words = tokens.filter((t) => t.isWord).map((t) => t.raw);
    expect(words).toEqual(["Aujourd'hui", 'école', 'été', 'est', 'peut-être', 'ouverte', 'aime', 'lire']);

    const sentences = extractSentences(tokens);
    expect(sentences.get(0)).toBe("Aujourd'hui, l'école d’été est peut-être ouverte.");
    expect(sentences.get(1)).toBe("J'aime lire!");

    const ranked = rankResolvedCandidates([
      {node: {id: '1500', word: 'boire', pos: 'VER', freq: 500}, form: 'bus', detail: ''},
      {node: {id: '1767', word: 'bus', pos: 'NOM', freq: 20}, form: '', detail: ''},
    ], 'bus');
    expect(ranked[0].node.word).toBe('bus');

    const rankedEst = rankResolvedCandidates([
      {node: {id: '4851', word: 'est', pos: 'NOM', freq: 79}, form: '', detail: ''},
      {node: {id: '14232', word: 'être', pos: 'VER', freq: 28371}, form: 'est', detail: ''},
    ], 'est');
    expect(rankedEst[0].node.word).toBe('être');
    expect(FUNCTION_WORDS.mais[0]).toContain('连词');
    expect(FUNCTION_WORDS.pendant[0]).toContain('介词');
  });
});
