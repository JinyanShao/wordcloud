import {describe, expect, it} from 'bun:test';
import {createStudyStore, studyKey} from '../learning/study-store.mjs';
import {ELISION_PREFIXES, extractSentences, FUNCTION_WORDS, inferContextPosHint, isAfterAuxiliary, normalizeFrench, rankResolvedCandidates, tokenizeFrench} from '../learning/reader.mjs';
import {pickBestFrenchVoice, pickBestNativeAudio} from '../learning/speech.mjs';
import {getMessages, hasCjk, nextLang, resolveInitialLang, SUPPORTED_LANGS, translateFormTag, translateMorphChip, translateMorphLabel} from '../learning/i18n.mjs';
import {PATTERN_CATEGORIES} from '../learning/patterns.mjs';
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

  it('merges cross-device backups monotonically and tracks daily review count', () => {
    const devAStorage = makeStorage({
      'wordcloud.personal.v2': JSON.stringify({
        nodes: [{id: 'mine-a', word: 'motA', pos: '我的词', gloss: 'A', note: '', x: 0, y: 0, size: 3.4}],
        edges: [],
        notes: {'jour|NOM': '笔记A'},
      }),
    });
    const storeA = createStudyStore(devAStorage, {officialIds: new Set(['13871', '7199'])});
    const t0 = new Date('2026-12-02T08:00:00.000Z');
    const scheduler = fsrs({enable_fuzz: false});
    const card1 = scheduler.next(createEmptyCard(t0), t0, Rating.Good).card;
    storeA.update('écrire|VER', {favorite: true, mastery: 'learning', card: card1});
    expect(storeA.recordReview(t0)).toBe(1);
    expect(storeA.todayCount(t0)).toBe(1);

    const devBStorage = makeStorage({
      'wordcloud.personal.v2': JSON.stringify({
        nodes: [{id: 'mine-b', word: 'motB', pos: '我的词', gloss: 'B', note: '', x: 5, y: 5, size: 3.4}],
        edges: [{a: 'mine-b', b: '7199', label: '搭配'}],
        notes: {'écrire|VER': '笔记B'},
      }),
    });
    const storeB = createStudyStore(devBStorage, {officialIds: new Set(['13871', '7199'])});
    const t1 = new Date('2026-12-02T09:00:00.000Z');
    const card2 = scheduler.next(card1, t1, Rating.Easy).card;
    storeB.update('écrire|VER', {favorite: true, mastery: 'known', card: card2});
    storeB.update('jour|NOM', {favorite: true, mastery: 'learning', card: null});

    const merged = storeA.mergeBackup(storeB.exportBackup());
    expect(merged).toEqual({
      addedStudy: 1,
      updatedStudy: 1,
      addedPersonalNodes: 1,
      addedPersonalEdges: 1,
      addedNotes: 1,
    });
    expect(storeA.get('écrire|VER')?.card?.reps).toBe(card2.reps);
    expect(storeA.get('écrire|VER')?.mastery).toBe('known');
    expect(storeA.get('jour|NOM')?.favorite).toBe(true);
    const mergedPersonal = JSON.parse(devAStorage.getItem('wordcloud.personal.v2'));
    expect(mergedPersonal.nodes.map((n) => n.word).sort()).toEqual(['motA', 'motB']);
    expect(mergedPersonal.notes['jour|NOM']).toBe('笔记A');
    expect(mergedPersonal.notes['écrire|VER']).toBe('笔记B');
  });

  it('merges a personal review record into the surviving node across devices', () => {
    const backup = (id, review) => ({
      app: 'wordcloud', version: 1, study: review ? {[`mine:${id}`]: review} : {},
      personal: {nodes: [{id, word: 'écouter', pos: 'VER'}], edges: [], notes: {}},
    });
    const target = createStudyStore(makeStorage());
    target.restoreBackup(JSON.stringify(backup('device-a')));
    const t0 = new Date('2026-12-02T08:00:00.000Z');
    const card = fsrs({enable_fuzz: false}).next(createEmptyCard(t0), t0, Rating.Good).card;
    const payload = JSON.stringify(backup('device-b', {favorite: true, mastery: 'learning', card}));
    expect(target.mergeBackup(payload).addedStudy).toBe(1);
    expect(target.get('mine:device-a')?.card?.reps).toBe(card.reps);
    expect(target.get('mine:device-b')).toBeUndefined();
    expect(target.mergeBackup(payload).updatedStudy).toBe(0);
  });

  it('keeps source timestamps when applying the same backup repeatedly', () => {
    const original = {mastery: 'learning', favorite: false, card: null,
      updatedAt: '2026-11-28T08:00:00.000Z'};
    const received = {...original, mastery: 'known', updatedAt: '2026-11-29T08:00:00.000Z'};
    const target = createStudyStore(makeStorage({
      'wordcloud.study.v1': JSON.stringify({'écrire|VER': original}),
    }));
    const source = createStudyStore(makeStorage({
      'wordcloud.study.v1': JSON.stringify({'écrire|VER': received}),
    }));
    const backup = source.exportBackup();
    expect(target.mergeBackup(backup).updatedStudy).toBe(1);
    expect(target.get('écrire|VER')).toEqual(received);
    expect(target.mergeBackup(backup).updatedStudy).toBe(0);
  });
});

describe('reader tokenization', () => {
  it('handles French elisions, typographic apostrophes, hyphens, and sentence extraction', () => {
    expect(normalizeFrench('Écrire')).toBe('ecrire');
    const tokens = tokenizeFrench("Aujourd'hui, l'école d’été est peut-être ouverte. J'aime lire!");
    const words = tokens.filter((t) => t.isWord).map((t) => t.raw);
    expect(words).toEqual(["Aujourd'hui", 'école', 'été', 'est', 'peut-être', 'ouverte', 'aime', 'lire']);
    expect(tokens.some((t) => t.isElision && t.raw === "l'")).toBe(true);
    expect(ELISION_PREFIXES["l'"][0]).toContain('定冠词');
    expect(FUNCTION_WORDS.hier[0]).toContain('副词');
    expect(Object.hasOwn(FUNCTION_WORDS, 'demain')).toBe(false);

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

    const pcTokens = tokenizeFrench("J'ai pris l'habitude d'écrire.");
    const prisIdx = pcTokens.findIndex((t) => t.raw === 'pris');
    expect(isAfterAuxiliary(pcTokens, prisIdx)).toBe(true);
    const rankedPris = rankResolvedCandidates([
      {node: {id: '100', word: 'pris', pos: 'ADJ', freq: 50}, form: '', detail: ''},
      {node: {id: '101', word: 'prendre', pos: 'VER', freq: 2000}, form: 'pris', detail: 'verbe'},
    ], 'pris', {posHint: inferContextPosHint(pcTokens, prisIdx)});
    expect(rankedPris[0].node.word).toBe('prendre');

    const detTokens = tokenizeFrench('Il ferme la porte et lit un livre.');
    const fermeIdx = detTokens.findIndex((t) => t.raw === 'ferme');
    const porteIdx = detTokens.findIndex((t) => t.raw === 'porte');
    const livreIdx = detTokens.findIndex((t) => t.raw === 'livre');
    expect(inferContextPosHint(detTokens, fermeIdx)).toBe('VER');
    expect(inferContextPosHint(detTokens, porteIdx)).toBe('NOM');
    expect(inferContextPosHint(detTokens, livreIdx)).toBe('NOM');

    const cliticTokens = tokenizeFrench('Il le porte chaque matin.');
    const cliticPorteIdx = cliticTokens.findIndex((t) => t.raw === 'porte');
    expect(inferContextPosHint(cliticTokens, cliticPorteIdx)).toBe('VER');

    expect(FUNCTION_WORDS.mais[0]).toContain('连词');
    expect(FUNCTION_WORDS.pendant[0]).toContain('介词');
  });
});

describe('speech voice and native audio selection', () => {
  it('avoids macOS novelty voices like Eddy and prefers neural or natural French voices', () => {
    const macVoices = [
      {name: 'Eddy (French (France))', lang: 'fr-FR', localService: true},
      {name: 'Flo (French (France))', lang: 'fr-FR', localService: true},
      {name: 'Thomas', lang: 'fr-FR', localService: true},
      {name: 'Google français', lang: 'fr-FR', localService: false},
    ];
    expect(pickBestFrenchVoice(macVoices).name).toBe('Google français');

    const localOnly = macVoices.filter((v) => v.localService);
    expect(pickBestFrenchVoice(localOnly).name).toBe('Thomas');

    const withEnhanced = [...macVoices, {name: 'Audrey (Enhanced)', lang: 'fr-FR', localService: true}];
    expect(pickBestFrenchVoice(withEnhanced).name).toBe('Audrey (Enhanced)');
  });

  it('picks authentic French native recordings and ignores non-French or unsupported codecs', () => {
    const entries = [
      {title: 'File:En-us-table.ogg', url: 'https://upload.wikimedia.org/En-us-table.ogg'},
      {title: 'Fichier:Fr-table.ogg', url: 'https://upload.wikimedia.org/Fr-table.ogg'},
      {title: 'Fichier:LL-Q150 (fra)-Benoît Prieur-table.wav', url: 'https://upload.wikimedia.org/LL-Q150.wav'},
    ];
    const best = pickBestNativeAudio(entries, {ogg: true, wav: true, mp3: true});
    expect(best.source).toBe('Lingua Libre');
    expect(best.url).toContain('LL-Q150.wav');

    const noWav = pickBestNativeAudio(entries, {ogg: true, wav: false, mp3: true});
    expect(noWav.source).toBe('Wiktionnaire');

    const safariOnly = pickBestNativeAudio(entries.slice(0, 2), {ogg: false, wav: true, mp3: true});
    expect(safariOnly).toBeNull();
  });
});

describe('bilingual UI i18n (zh / fr)', () => {
  it('resolves URL query ?lang=fr ahead of stored preference and defaults unknown values to zh', () => {
    expect(resolveInitialLang('?lang=fr', 'zh')).toBe('fr');
    expect(resolveInitialLang('?lang=en', 'zh')).toBe('zh');
    expect(resolveInitialLang('', 'fr')).toBe('fr');
    expect(resolveInitialLang('', '')).toBe('zh');
    expect(nextLang('zh')).toBe('fr');
    expect(nextLang('fr')).toBe('zh');
    for (const lang of SUPPORTED_LANGS) {
      const msg = getMessages(lang);
      expect(msg.title.length).toBeGreaterThan(5);
      expect(msg.pos.VER.length).toBeGreaterThan(1);
    }
  });

  it('enforces zero CJK characters across all fr (pure French) dictionaries and helpers', () => {
    const collectStrings = (obj, out = []) => {
      if (typeof obj === 'string') {
        out.push(obj);
      } else if (Array.isArray(obj)) {
        for (const item of obj) collectStrings(item, out);
      } else if (obj && typeof obj === 'object') {
        for (const val of Object.values(obj)) collectStrings(val, out);
      }
      return out;
    };
    const msg = getMessages('fr');
    const allStrings = collectStrings(msg);
    const leaks = allStrings.filter((s) => hasCjk(s));
    expect(leaks).toEqual([]);
    expect(hasCjk(translateFormTag('现在时', 'fr'))).toBe(false);
    expect(hasCjk(translateFormTag('过去分词', 'fr'))).toBe(false);
    expect(hasCjk(translateMorphLabel('词性转换', 'conversion', 'fr'))).toBe(false);
    expect(hasCjk(translateMorphLabel('前缀 · re-', 'prefixation', 'fr'))).toBe(false);
    expect(hasCjk(translateMorphLabel('异形词族 · -able', 'semantic_derivation', 'fr'))).toBe(false);
    expect(translateMorphLabel('后缀 · -ion', 'suffixation', 'zh', 'NOM')).toContain('变名词');
    expect(translateMorphLabel('后缀 · -ment', 'suffixation', 'zh', 'ADV')).toContain('副词');
    expect(translateMorphChip('后缀 · -ure', 'suffixation', 'zh', 'NOM')).toBe('-ure 名');
    expect(translateMorphChip('后缀 · -ment', 'suffixation', 'zh', 'ADV')).toBe('-ment 副');
    expect(hasCjk(translateMorphChip('前缀 · re-', 'prefixation', 'fr'))).toBe(false);
    for (const cat of PATTERN_CATEGORIES) {
      expect(hasCjk(cat.fr)).toBe(false);
      for (const rule of cat.rules) {
        expect(hasCjk(rule.badgeFr || rule.badge)).toBe(false);
        expect(hasCjk(rule.fr)).toBe(false);
        expect(hasCjk(rule.plainFr)).toBe(false);
        expect(hasCjk(rule.cautionFr)).toBe(false);
      }
    }
  });
});
