import {describe, expect, it} from 'bun:test';
import {createStudyStore, studyKey} from '../learning/study-store.mjs';
import {ELISION_PREFIXES, extractSentences, FUNCTION_WORDS, inferContextPosHint, isAfterAuxiliary, normalizeFrench, rankResolvedCandidates, tokenizeFrench} from '../learning/reader.mjs';
import {pickBestFrenchVoice, pickBestNativeAudio} from '../learning/speech.mjs';
import {getMessages, hasCjk, nextLang, resolveInitialLang, SUPPORTED_LANGS, translateFormTag, translateMorphChip, translateMorphLabel} from '../learning/i18n.mjs';
import {PATTERN_CATEGORIES, patternNodeIdsForRule} from '../learning/patterns.mjs';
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
  it('resolves URL query ?lang= ahead of stored preference and defaults unknown values to fr', () => {
    expect(resolveInitialLang('?lang=zh', 'fr')).toBe('zh');
    expect(resolveInitialLang('?lang=fr', 'zh')).toBe('fr');
    expect(resolveInitialLang('?lang=en', 'zh')).toBe('zh');
    expect(resolveInitialLang('?lang=en', '')).toBe('fr');
    expect(resolveInitialLang('', 'zh')).toBe('zh');
    expect(resolveInitialLang('', 'fr')).toBe('fr');
    expect(resolveInitialLang('', '')).toBe('fr');
    expect(nextLang('fr')).toBe('zh');
    expect(nextLang('zh')).toBe('fr');
    for (const lang of SUPPORTED_LANGS) {
      const msg = getMessages(lang);
      expect(msg.title.length).toBeGreaterThan(5);
      expect(msg.pos.VER.length).toBeGreaterThan(1);
    }
  });

  it('keeps initial static shell (index.html, lang-init.js, manifest.webmanifest) 100% French with zero CJK', async () => {
    const {readFileSync} = await import('node:fs');
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const langInit = readFileSync(new URL('../lang-init.js', import.meta.url), 'utf8');
    const manifest = readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8');
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('id="lang-toggle"');
    expect(html).toContain('>FR</button>');
    expect(hasCjk(html)).toBe(false);
    expect(hasCjk(langInit)).toBe(false);
    expect(hasCjk(manifest)).toBe(false);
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
    const rlNotice = msg.noticeItems.find((item) => item.name.includes('RL-fr'));
    expect(rlNotice?.desc).toContain('œuvres citées');
  });

  it('synthesizes ADJ->ADV -ment pairs and filters noisy suffix pairs like cape->capable', () => {
    const nodeById = new Map([
      ['1', { id: '1', word: 'lent', pos: 'ADJ' }],
      ['2', { id: '2', word: 'lentement', pos: 'ADV' }],
      ['3', { id: '3', word: 'évident', pos: 'ADJ' }],
      ['4', { id: '4', word: 'évidemment', pos: 'ADV' }],
      ['5', { id: '5', word: 'cape', pos: 'NOM' }],
      ['6', { id: '6', word: 'capable', pos: 'ADJ' }],
      ['7', { id: '7', word: 'accepter', pos: 'VER' }],
      ['8', { id: '8', word: 'acceptable', pos: 'ADJ' }],
      ['9', { id: '9', word: 'blesser', pos: 'VER' }],
      ['10', { id: '10', word: 'vulnérable', pos: 'ADJ' }],
      ['11', { id: '11', word: 'boire', pos: 'VER' }],
      ['12', { id: '12', word: 'potable', pos: 'ADJ' }],
      ['13', { id: '13', word: 'action', pos: 'NOM' }],
      ['14', { id: '14', word: 'actionnaire', pos: 'NOM' }],
      ['15', { id: '15', word: 'nation', pos: 'NOM' }],
      ['16', { id: '16', word: 'national', pos: 'ADJ' }],
      ['17', { id: '17', word: 'cour', pos: 'NOM' }],
      ['18', { id: '18', word: 'courtiser', pos: 'VER' }],
      ['19', { id: '19', word: 'moderne', pos: 'ADJ' }],
      ['20', { id: '20', word: 'moderniser', pos: 'VER' }],
    ]);
    const edges = [
      { a: '5', b: '6', relation: 'fam', label: '后缀 · -able', direction: '5->6' },
      { a: '7', b: '8', relation: 'fam', label: '后缀 · -able', direction: '7->8' },
      { a: '9', b: '10', relation: 'fam', label: '异形词族 · -able', direction: '9->10' },
      { a: '11', b: '12', relation: 'fam', label: '异形词族 · -able', direction: '11->12' },
      { a: '13', b: '14', relation: 'fam', label: '后缀 · -aire', direction: '13->14' },
      { a: '15', b: '16', relation: 'fam', label: '后缀 · -al', direction: '15->16' },
      { a: '17', b: '18', relation: 'fam', label: '后缀 · -iser', direction: '17->18' },
      { a: '19', b: '20', relation: 'fam', label: '后缀 · -iser', direction: '19->20' },
    ];
    const mentIds = patternNodeIdsForRule('suffix:-ment-adv', { edges, nodeById });
    expect(mentIds).toEqual(new Set(['1', '2', '3', '4']));
    const ableIds = patternNodeIdsForRule('suffix:-able', { edges, nodeById });
    expect(ableIds).toEqual(new Set(['7', '8']));
    const relIds = patternNodeIdsForRule('suffix:-rel', { edges, nodeById });
    expect(relIds).toEqual(new Set(['15', '16']));
    const iserIds = patternNodeIdsForRule('suffix:-iser', { edges, nodeById });
    expect(iserIds).toEqual(new Set(['19', '20']));
  });
});

describe('cloze grading linguistic rules & Service Worker cache upgrade', () => {
  it('evaluateClozeInput distinguishes exact, ligature, article/reflexive prefix, benign accent, and semantic accent collisions', async () => {
    const { evaluateClozeInput } = await import('../learning/study.mjs');
    const known = new Set(['sur', 'sûr', 'mur', 'mûr', 'tache', 'tâche', 'jeune', 'jeûne', 'maison', 'école', 'sœur', 'dépêcher', 'où', 'ou']);

    // Exact & case-insensitive
    expect(evaluateClozeInput('sûr', { word: 'sûr', pos: 'ADJ' }, known).kind).toBe('exact');
    expect(evaluateClozeInput('Maison', { word: 'maison', pos: 'NOM' }, known).kind).toBe('exact');

    // Optional article on NOM and reflexive pronoun on VER
    expect(evaluateClozeInput('la maison', { word: 'maison', pos: 'NOM' }, known).kind).toBe('exact');
    expect(evaluateClozeInput("l'école", { word: 'école', pos: 'NOM' }, known).kind).toBe('exact');
    expect(evaluateClozeInput('se dépêcher', { word: 'dépêcher', pos: 'VER' }, known).kind).toBe('exact');

    // Keyboard oe/ae ligature equivalence
    expect(evaluateClozeInput('soeur', { word: 'sœur', pos: 'NOM' }, known).kind).toBe('ligature');
    expect(evaluateClozeInput('une soeur', { word: 'sœur', pos: 'NOM' }, known).kind).toBe('ligature');

    // Diacritic minimal-pair semantic collisions (must warn learner that accent changes meaning!)
    expect(evaluateClozeInput('sur', { word: 'sûr', pos: 'ADJ' }, known).kind).toBe('accent_collision');
    expect(evaluateClozeInput('mur', { word: 'mûr', pos: 'ADJ' }, known).kind).toBe('accent_collision');
    expect(evaluateClozeInput('tache', { word: 'tâche', pos: 'NOM' }, known).kind).toBe('accent_collision');
    expect(evaluateClozeInput('jeune', { word: 'jeûne', pos: 'NOM' }, known).kind).toBe('accent_collision');
    expect(evaluateClozeInput('pecheur', { word: 'pêcheur', pos: 'NOM' }, new Set(['pécheur', 'pêcheur'])).kind).toBe('accent');
    expect(evaluateClozeInput('pécheur', { word: 'pêcheur', pos: 'NOM' }, new Set(['pécheur', 'pêcheur'])).kind).toBe('accent_collision');
    expect(evaluateClozeInput('ou', { word: 'où', pos: 'ADV' }, known).kind).toBe('accent_collision');

    // Benign missing accent where unaccented string is NOT another French word
    expect(evaluateClozeInput('ecole', { word: 'école', pos: 'NOM' }, known).kind).toBe('accent');

    // Inflected plural or wrong lemma rejected
    expect(evaluateClozeInput('maisons', { word: 'maison', pos: 'NOM' }, known).kind).toBe('wrong');
    expect(evaluateClozeInput('', { word: 'maison', pos: 'NOM' }, known).kind).toBe('empty');
  });

  it('Service Worker upgrade purges older caches and includes the current homepage app and serves fresh knowledge assets without version mixing', async () => {
    const fs = await import('node:fs');
    const swSource = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

    const store = new Map();
    const makeCache = (name) => {
      if (!store.has(name)) store.set(name, new Map());
      const map = store.get(name);
      return {
        async addAll(urls) { for (const u of urls) map.set(new URL(u, 'https://example.test/').href, `precached:${u}`); },
        async match(req) { const k = typeof req === 'string' ? new URL(req, 'https://example.test/').href : req.url; return map.get(k) || undefined; },
        async put(req, res) { const k = typeof req === 'string' ? new URL(req, 'https://example.test/').href : req.url; map.set(k, res); },
        async keys() { return Array.from(map.keys()).map((url) => ({ url })); },
        async delete(req) { const k = typeof req === 'string' ? req : req.url; return map.delete(k); },
      };
    };

    // Seed legacy caches from previous deployments with stale knowledge payload
    await (await makeCache('wordcloud-v2')).put('https://example.test/learning/gloss-overrides.json', { body: 'STALE_V2', ok: true, clone() { return this; } });
    await (await makeCache('wordcloud-v3')).put('https://example.test/learning/gloss-overrides.json', { body: 'STALE_V3', ok: true, clone() { return this; } });
    await (await makeCache('wordcloud-v4')).put('https://example.test/learning/gloss-overrides.json', { body: 'STALE_V4', ok: true, clone() { return this; } });
    await (await makeCache('wordcloud-v5-lexical')).put('https://example.test/learning/gloss-overrides.json', { body: 'STALE_V5', ok: true, clone() { return this; } });
    await (await makeCache('wordcloud-shards-v1')).put('https://example.test/learning/meta/0.json', { body: 'SHARD_OK', ok: true, clone() { return this; } });

    const listeners = {};
    let skippedWaiting = false;
    let claimedClients = false;
    const selfMock = {
      location: new URL('https://example.test/sw.js'),
      skipWaiting: async () => { skippedWaiting = true; },
      clients: { claim: async () => { claimedClients = true; } },
      addEventListener(type, fn) { listeners[type] = fn; },
    };
    const cachesMock = {
      open: async (name) => makeCache(name),
      keys: async () => Array.from(store.keys()),
      delete: async (name) => store.delete(name),
      match: async (req) => {
        for (const c of store.values()) {
          const hit = c.get(typeof req === 'string' ? req : req.url);
          if (hit) return hit;
        }
        return undefined;
      },
    };
    const fetchMock = async (req) => ({
      ok: true,
      body: `FRESH_NETWORK:${req.url}`,
      clone() { return { ...this }; },
    });

    new Function('self', 'caches', 'fetch', 'URL', swSource)(selfMock, cachesMock, fetchMock, URL);

    // 1. Run install
    let installPromise;
    listeners.install({ waitUntil(p) { installPromise = p; } });
    await installPromise;
    expect(skippedWaiting).toBe(true);
    expect(store.get('wordcloud-v14-p1-data')?.has('https://example.test/app.js?v=fr-default-1')).toBe(true);
    expect(store.get('wordcloud-v14-p1-data')?.has('https://example.test/graph-details.json?v=split-details-1')).toBe(true);
    expect(store.has('wordcloud-v14-p1-data')).toBe(true);

    // 2. Run activate -> must purge previous homepage caches
    let activatePromise;
    listeners.activate({ waitUntil(p) { activatePromise = p; } });
    await activatePromise;
    expect(claimedClients).toBe(true);
    expect(store.has('wordcloud-v2')).toBe(false);
    expect(store.has('wordcloud-v3')).toBe(false);
    expect(store.has('wordcloud-v4')).toBe(false);
    expect(store.has('wordcloud-v5-lexical')).toBe(false);
    expect(store.has('wordcloud-v6-home')).toBe(false);
    expect(store.has('wordcloud-v7-panel-display')).toBe(false);
    expect(store.has('wordcloud-v8-panel-display')).toBe(false);
    expect(store.has('wordcloud-v9-panel-display')).toBe(false);
    expect(store.has('wordcloud-v10-panel-display')).toBe(false);
    expect(store.has('wordcloud-v11-panel-display')).toBe(false);
    expect(store.has('wordcloud-v12-panel-display')).toBe(false);
    expect(store.has('wordcloud-v13-fr-default')).toBe(false);
    expect(store.has('wordcloud-v14-p1-data')).toBe(true);
    expect(store.has('wordcloud-shards-v1')).toBe(true);

    // 3. Fetch gloss-overrides.json -> must hit fresh network and never return a stale earlier payload
    let responsePromise;
    listeners.fetch({
      request: { method: 'GET', mode: 'cors', url: 'https://example.test/learning/gloss-overrides.json' },
      respondWith(p) { responsePromise = p; },
    });
    const res = await responsePromise;
    expect(res.body).toBe('FRESH_NETWORK:https://example.test/learning/gloss-overrides.json');
  });

  it('rejects oversized backup payloads and ignores prototype-polluting keys', () => {
    const store = createStudyStore(makeStorage());
    const huge = JSON.stringify({
      app: 'wordcloud',
      version: 1,
      study: { padding: 'x'.repeat(5 * 1024 * 1024 + 1024) },
      personal: { nodes: [], edges: [], notes: {} },
    });
    expect(() => store.prepareBackup(huge)).toThrow(/too large/);

    const protoPayload = '{"app":"wordcloud","version":1,"study":{"__proto__":{"favorite":true,"mastery":"known"},"aller|VER":{"favorite":true,"mastery":"learning"}},"personal":{"nodes":[],"edges":[],"notes":{"__proto__":"pwned"}}}';
    const res = store.restoreBackup(protoPayload);
    expect(res.studyCount).toBe(1);
    expect(({}).favorite).toBeUndefined();
    expect(store.get('aller|VER')?.mastery).toBe('learning');
  });
});

describe('P1 study prefs, session-only Gist token, and reader polysemy', () => {
  it('persists studyPrefs.autoAdvance under wordcloud.studyPrefs.v1 and defaults to true', async () => {
    const { STUDY_PREFS_KEY, loadStudyPrefs, saveStudyPrefs } = await import('../learning/study.mjs');
    const storage = makeStorage();
    expect(loadStudyPrefs(storage)).toEqual({ autoAdvance: true });

    saveStudyPrefs(storage, { autoAdvance: false });
    expect(JSON.parse(storage.getItem(STUDY_PREFS_KEY))).toEqual({ autoAdvance: false });
    expect(loadStudyPrefs(storage)).toEqual({ autoAdvance: false });

    saveStudyPrefs(storage, { autoAdvance: true });
    expect(JSON.parse(storage.getItem(STUDY_PREFS_KEY))).toEqual({ autoAdvance: true });
    expect(loadStudyPrefs(storage)).toEqual({ autoAdvance: true });

    storage.setItem(STUDY_PREFS_KEY, '{bad json');
    expect(loadStudyPrefs(storage)).toEqual({ autoAdvance: true });
  });

  it('auto-advances to next due card after rating when enabled and shows summary when done', async () => {
    const prevDoc = globalThis.document;
    const prevLocal = globalThis.localStorage;
    const prevSession = globalThis.sessionStorage;

    const makeEl = (tag) => {
      const el = {
        tagName: tag.toUpperCase(),
        children: [],
        className: '',
        textContent: '',
        value: '',
        type: '',
        checked: false,
        disabled: false,
        open: false,
        classList: {
          _set: new Set(),
          add(c) { this._set.add(c); },
          remove(c) { this._set.delete(c); },
          contains(c) { return this._set.has(c); },
        },
        setAttribute() {},
        addEventListener() {},
        querySelector(sel) {
          if (sel === '[data-study-body]') return bodyEl;
          if (sel === '[data-study-status]') return statusEl;
          if (sel === '[data-study-close]') return closeBtn;
          return null;
        },
        append(...nodes) {
          nodes.forEach((n) => { if (n && typeof n === 'object') n._parent = this; });
          this.children.push(...nodes);
        },
        replaceChildren(...nodes) {
          nodes.forEach((n) => { if (n && typeof n === 'object') n._parent = this; });
          this.children = [...nodes];
        },
        replaceWith(...nodes) {
          if (this._parent) {
            nodes.forEach((n) => { if (n && typeof n === 'object') n._parent = this._parent; });
            const idx = this._parent.children.indexOf(this);
            if (idx >= 0) this._parent.children.splice(idx, 1, ...nodes);
          }
        },
        focus() {},
        showModal() { this.open = true; },
        close() { this.open = false; },
        get firstElementChild() { return this.children[0] || null; },
      };
      return el;
    };
    const bodyEl = makeEl('div');
    const statusEl = makeEl('p');
    const closeBtn = makeEl('button');
    const dialogEl = makeEl('dialog');

    globalThis.document = {
      createElement: (tag) => {
        const el = makeEl(tag);
        const origAppend = el.append.bind(el);
        el.append = (...nodes) => {
          nodes.forEach((n) => { if (n && typeof n === 'object') n._parent = el; });
          origAppend(...nodes);
        };
        const origReplace = el.replaceChildren.bind(el);
        el.replaceChildren = (...nodes) => {
          nodes.forEach((n) => { if (n && typeof n === 'object') n._parent = el; });
          origReplace(...nodes);
        };
        return el;
      },
      createDocumentFragment: () => makeEl('fragment'),
      querySelector: (sel) => (sel === '#study-dialog' ? dialogEl : null),
    };
    const local = makeStorage();
    const session = makeStorage();
    globalThis.localStorage = local;
    globalThis.sessionStorage = session;

    try {
      const { setupStudy, STUDY_PREFS_KEY } = await import('../learning/study.mjs');
      const nodes = [
        { id: '1', word: 'aller', pos: 'VER', level: 'A1', freq: 100 },
        { id: '2', word: 'venir', pos: 'VER', level: 'A1', freq: 90 },
      ];
      const study = setupStudy({
        nodes,
        neighbors: () => [],
        selected: () => nodes[0],
        go: () => {},
        home: () => {},
        redraw: () => {},
        gloss: (n) => n.word,
        answer: async (n) => ({ gloss: n.word, definitions: [], exampleFr: '' }),
        restorePersonal: () => {},
        getUi: () => getMessages('zh'),
      });
      study.setQuickFavorite(nodes[0], true);
      study.setQuickFavorite(nodes[1], true);

      // Auto-advance is enabled by default; open first due card, reveal, and click rating 3 ("记得")
      await study.open();
      expect(JSON.parse(local.getItem(STUDY_PREFS_KEY) || '{}').autoAdvance ?? true).toBe(true);

      study.openReview(nodes[0]);
      const revealBtn = bodyEl.children.find((c) => c.tagName === 'BUTTON' && c.className === 'primary-button');
      await revealBtn.onclick();
      const ratingsDiv = bodyEl.children.find((c) => c.className.includes('study-ratings'));
      await ratingsDiv.children[2].onclick();

      // Should have auto-advanced to nodes[1] with brief saved status of nodes[0]
      expect(statusEl.textContent).toContain('aller');
      const heading = bodyEl.children.find((c) => c.className === 'study-term-row')?.children[0];
      expect(heading?.textContent).toBe('venir');

      // Grade the last due card -> should show completion summary
      const revealBtn2 = bodyEl.children.find((c) => c.tagName === 'BUTTON' && c.className === 'primary-button');
      await revealBtn2.onclick();
      const ratingsDiv2 = bodyEl.children.find((c) => c.className.includes('study-ratings'));
      await ratingsDiv2.children[2].onclick();
      expect(bodyEl.children.some((c) => c.textContent === getMessages('zh').study.allDone)).toBe(true);

      // Verify Gist session-only checkbox clears persisted token in localStorage while keeping session token
      local.setItem('wordcloud.gistSync.v1', JSON.stringify({ token: 'ghp_persisted12345', gistId: 'gist42', lastSyncedAt: '' }));
      await study.open();
      const backupDetails = bodyEl.children.find((c) => c.className === 'study-backup-details');
      const gistBox = backupDetails.children.find((c) => c.className === 'backup-gist-box');
      const sessionToggleLabel = gistBox.children.find((c) => c.className === 'backup-gist-session-toggle');
      const sessionCheckbox = sessionToggleLabel.children[0];
      sessionCheckbox.checked = true;
      sessionCheckbox.onchange();
      expect(JSON.parse(local.getItem('wordcloud.gistSync.v1')).token).toBe('');
      expect(session.getItem('wordcloud.gistSessionToken.v1')).toBe('ghp_persisted12345');
    } finally {
      globalThis.document = prevDoc;
      globalThis.localStorage = prevLocal;
      globalThis.sessionStorage = prevSession;
    }
  });

  it('disambiguates polysemous French words (plus, bien, encore, même, tout) by grammatical context', async () => {
    const { tokenizeFrench, resolveTokenDecision, FUNCTION_WORDS } = await import('../learning/reader.mjs');

    expect(FUNCTION_WORDS.bien).toBeDefined();
    expect(FUNCTION_WORDS.même).toBeDefined();
    expect(FUNCTION_WORDS.tout).toBeDefined();

    // 1. ne ... plus -> grammatical adverb, NOT plaire (VER)
    const tokPlusNeg = tokenizeFrench("Il n'a plus de temps.");
    const idxPlusNeg = tokPlusNeg.findIndex((t) => t.raw === 'plus');
    const decPlusNeg = resolveTokenDecision(tokPlusNeg, idxPlusNeg, [
      { node: { id: 'plaire', word: 'plaire', pos: 'VER' }, form: 'plus' },
      { node: { id: 'grammar-plus', word: 'plus', pos: 'GRAM' }, grammatical: true },
    ]);
    expect(decPlusNeg.index).toBe(1);

    // 2. plus + ADJ -> grammatical adverb
    const tokPlusAdj = tokenizeFrench("C'est plus grand.");
    const idxPlusAdj = tokPlusAdj.findIndex((t) => t.raw === 'plus');
    const decPlusAdj = resolveTokenDecision(tokPlusAdj, idxPlusAdj, [
      { node: { id: 'plaire', word: 'plaire', pos: 'VER' }, form: 'plus' },
      { node: { id: 'grammar-plus', word: 'plus', pos: 'GRAM' }, grammatical: true },
    ]);
    expect(decPlusAdj.index).toBe(1);

    // 3. un plus -> NOM
    const tokPlusNom = tokenizeFrench("C'est un plus.");
    const idxPlusNom = tokPlusNom.findIndex((t) => t.raw === 'plus');
    const decPlusNom = resolveTokenDecision(tokPlusNom, idxPlusNom, [
      { node: { id: 'plus-nom', word: 'plus', pos: 'NOM' } },
      { node: { id: 'grammar-plus', word: 'plus', pos: 'GRAM' }, grammatical: true },
    ]);
    expect(decPlusNom.index).toBe(0);

    // 4. bien que -> grammatical, le bien -> NOM
    const tokBienQue = tokenizeFrench("Bien qu'il pleuve, je sors.");
    const idxBienQue = tokBienQue.findIndex((t) => t.raw.toLowerCase() === 'bien');
    const decBienQue = resolveTokenDecision(tokBienQue, idxBienQue, [
      { node: { id: 'bien-nom', word: 'bien', pos: 'NOM' } },
      { node: { id: 'grammar-bien', word: 'bien', pos: 'GRAM' }, grammatical: true },
    ]);
    expect(decBienQue.index).toBe(1);

    const tokLeBien = tokenizeFrench('Le bien commun.');
    const idxLeBien = tokLeBien.findIndex((t) => t.raw === 'bien');
    const decLeBien = resolveTokenDecision(tokLeBien, idxLeBien, [
      { node: { id: 'bien-nom', word: 'bien', pos: 'NOM' } },
      { node: { id: 'grammar-bien', word: 'bien', pos: 'GRAM' }, grammatical: true },
    ]);
    expect(decLeBien.index).toBe(0);

    // 5. le même (ADJ) vs même si (GRAM)
    const tokLeMeme = tokenizeFrench("C'est le même livre.");
    const idxLeMeme = tokLeMeme.findIndex((t) => t.raw === 'même');
    const decLeMeme = resolveTokenDecision(tokLeMeme, idxLeMeme, [
      { node: { id: 'meme-adj', word: 'même', pos: 'ADJ' } },
      { node: { id: 'grammar-même', word: 'même', pos: 'GRAM' }, grammatical: true },
    ]);
    expect(decLeMeme.index).toBe(0);

    const tokMemeSi = tokenizeFrench("Même s'il vient, je pars.");
    const idxMemeSi = tokMemeSi.findIndex((t) => t.raw.toLowerCase() === 'même');
    const decMemeSi = resolveTokenDecision(tokMemeSi, idxMemeSi, [
      { node: { id: 'meme-adj', word: 'même', pos: 'ADJ' } },
      { node: { id: 'grammar-même', word: 'même', pos: 'GRAM' }, grammatical: true },
    ]);
    expect(decMemeSi.index).toBe(1);

    // 6. tout le monde (ADJ/DET) vs un tout (NOM) vs tout va bien (GRAM)
    const tokToutMonde = tokenizeFrench('Tout le monde vient.');
    const idxToutMonde = tokToutMonde.findIndex((t) => t.raw.toLowerCase() === 'tout');
    const decToutMonde = resolveTokenDecision(tokToutMonde, idxToutMonde, [
      { node: { id: 'tout-adj', word: 'tout', pos: 'ADJ' } },
      { node: { id: 'tout-nom', word: 'tout', pos: 'NOM' } },
      { node: { id: 'grammar-tout', word: 'tout', pos: 'GRAM' }, grammatical: true },
    ]);
    expect(decToutMonde.index).toBe(0);

    const tokUnTout = tokenizeFrench("C'est un tout.");
    const idxUnTout = tokUnTout.findIndex((t) => t.raw === 'tout');
    const decUnTout = resolveTokenDecision(tokUnTout, idxUnTout, [
      { node: { id: 'tout-adj', word: 'tout', pos: 'ADJ' } },
      { node: { id: 'tout-nom', word: 'tout', pos: 'NOM' } },
      { node: { id: 'grammar-tout', word: 'tout', pos: 'GRAM' }, grammatical: true },
    ]);
    expect(decUnTout.index).toBe(1);

    const tokToutVa = tokenizeFrench('Tout va bien.');
    const idxToutVa = tokToutVa.findIndex((t) => t.raw.toLowerCase() === 'tout');
    const decToutVa = resolveTokenDecision(tokToutVa, idxToutVa, [
      { node: { id: 'tout-adj', word: 'tout', pos: 'ADJ' } },
      { node: { id: 'tout-nom', word: 'tout', pos: 'NOM' } },
      { node: { id: 'grammar-tout', word: 'tout', pos: 'GRAM' }, grammatical: true },
    ]);
    expect(decToutVa.index).toBe(2);
  });
});

describe('Phase 2 deck prefs, ignored mastery, and learn flow', () => {
  it('persists ignored mastery in study-store v1 export/import/merge', () => {
    const storage = makeStorage();
    const store = createStudyStore(storage);
    store.update('être|VER', { mastery: 'ignored', favorite: false });
    expect(store.get('être|VER')?.mastery).toBe('ignored');
    const backup = store.exportBackup();
    const store2 = createStudyStore(makeStorage());
    const merged = store2.mergeBackup(backup);
    expect(merged.addedStudy).toBe(1);
    expect(store2.get('être|VER')?.mastery).toBe('ignored');
  });

  it('persists deck prefs under wordcloud.decks.proto.v1 and resets dailyNewKeys on new day', async () => {
    const { DECK_PREFS_KEY, loadDeckPrefs, saveDeckPrefs } = await import('../learning/study.mjs');
    const storage = makeStorage();
    const day1 = new Date('2026-12-20T10:00:00Z');
    const day2 = new Date('2026-12-21T10:00:00Z');
    expect(loadDeckPrefs(storage, day1)).toEqual({
      activeBookId: 'A1',
      dailyNewLimit: 10,
      dailyNewDate: '2026-12-20',
      dailyNewKeys: [],
      onboarded: false,
    });
    saveDeckPrefs(storage, { activeBookId: 'C1-C2', dailyNewLimit: 15, dailyNewKeys: ['a|NOM'] }, day1);
    expect(JSON.parse(storage.getItem(DECK_PREFS_KEY)).activeBookId).toBe('C1-C2');
    expect(loadDeckPrefs(storage, day1).dailyNewKeys).toEqual(['a|NOM']);
    expect(loadDeckPrefs(storage, day2).dailyNewKeys).toEqual([]);
  });
});

describe('Personal knowledge map trace-store', () => {
  it('distinguishes core, discovered, and revisit without downgrading core words', async () => {
    const { createTraceStore, TRACE_KEY } = await import('../learning/trace-store.mjs');
    const storage = makeStorage();
    let clock = Date.parse('2026-12-20T09:00:00Z');
    const store = createTraceStore({ storage, now: () => new Date(clock) });

    const t1 = store.markCore('avoir|VER', 'learn');
    expect(t1.state).toBe('core');
    expect(t1.revisitCount).toBe(0);

    // Consecutive markCore on same key does not inflate revisitCount
    clock += 1000;
    const t1Again = store.markCore('avoir|VER', 'learn');
    expect(t1Again.revisitCount).toBe(0);

    // Discovered word
    clock += 5000;
    const t2 = store.markDiscovered('aller|VER', 'explore');
    expect(t2.state).toBe('discovered');
    expect(t2.revisitCount).toBe(0);

    // Returning to core word via explore does not downgrade core -> discovered, increments revisitCount
    clock += 5000;
    const t1Re = store.markDiscovered('avoir|VER', 'explore');
    expect(t1Re.state).toBe('core');
    expect(t1Re.revisitCount).toBe(1);

    // Explicit reencounter revisit
    clock += 5000;
    const t1Re2 = store.markRevisit('avoir|VER', 'reencounter');
    expect(t1Re2.revisitCount).toBe(2);

    expect(store.stats()).toEqual({ total: 2, core: 1, discovered: 1, revisited: 1 });
    expect(JSON.parse(storage.getItem(TRACE_KEY)).version).toBe(1);
  });

  it('respects recordLookup setting and keeps clearTraces isolated from study-store and personal notes', async () => {
    const { createTraceStore } = await import('../learning/trace-store.mjs');
    const storage = makeStorage();
    const study = createStudyStore(storage);
    study.update('avoir|VER', { mastery: 'learning', favorite: true });
    storage.setItem('wordcloud.personal.v2', JSON.stringify({
      nodes: [],
      edges: [],
      notes: { 'avoir|VER': '重要助动词' },
    }));

    const traces = createTraceStore({ storage });
    // recordLookup defaults to false
    expect(traces.markDiscovered('prendre|VER', 'lookup')).toBeNull();
    traces.updateSettings({ recordLookup: true });
    expect(traces.markDiscovered('prendre|VER', 'lookup')?.state).toBe('discovered');

    traces.markCore('avoir|VER', 'learn');
    expect(traces.stats().total).toBe(2);

    traces.clearTraces();
    expect(traces.stats()).toEqual({ total: 0, core: 0, discovered: 0, revisited: 0 });
    // Study store FSRS record and personal note remain untouched
    expect(study.get('avoir|VER')?.mastery).toBe('learning');
    expect(JSON.parse(storage.getItem('wordcloud.personal.v2')).notes['avoir|VER']).toBe('重要助动词');
  });
});

describe('Verified bug fixes: ignored mastery, loadDecks retry, maskWordInSentence, local date, and mergeBackup cap', () => {
  it('excludes ignored words (even with card and favorite: true) from available, stats.due, stats.learning, chooseNext, and sync', async () => {
    const prevDoc = globalThis.document;
    const prevLocal = globalThis.localStorage;
    const prevSession = globalThis.sessionStorage;

    const makeEl = (tag) => ({
      tagName: tag.toUpperCase(),
      children: [],
      className: '',
      textContent: '',
      value: '',
      type: '',
      checked: false,
      disabled: false,
      open: false,
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        contains(c) { return this._set.has(c); },
      },
      setAttribute() {},
      addEventListener() {},
      querySelector(sel) {
        if (sel === '[data-study-body]') return bodyEl;
        if (sel === '[data-study-status]') return statusEl;
        if (sel === '[data-study-close]') return closeBtn;
        return null;
      },
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = [...nodes]; },
      focus() {},
      showModal() { this.open = true; },
      close() { this.open = false; },
    });
    const bodyEl = makeEl('div');
    const statusEl = makeEl('p');
    const closeBtn = makeEl('button');
    const dialogEl = makeEl('dialog');

    globalThis.document = {
      createElement: (tag) => makeEl(tag),
      createDocumentFragment: () => makeEl('fragment'),
      querySelector: (sel) => (sel === '#study-dialog' ? dialogEl : null),
    };
    const dueCard = createEmptyCard(new Date('2026-12-01T00:00:00Z'));
    const local = makeStorage({
      'wordcloud.study.v1': JSON.stringify({
        version: 1,
        records: {
          'aller|VER': { favorite: true, mastery: 'ignored', card: dueCard },
          'venir|VER': { favorite: false, mastery: 'learning', card: dueCard },
        },
      }),
    });
    globalThis.localStorage = local;
    globalThis.sessionStorage = makeStorage();

    try {
      const { setupStudy } = await import('../learning/study.mjs');
      const nodes = [
        { id: '1', word: 'aller', pos: 'VER', level: 'A1', freq: 100 },
        { id: '2', word: 'venir', pos: 'VER', level: 'A1', freq: 90 },
      ];
      let latestStats = null;
      const study = setupStudy({
        nodes,
        neighbors: () => [],
        selected: () => nodes[0],
        go: () => {},
        home: () => {},
        redraw: () => {},
        gloss: (n) => n.word,
        answer: async (n) => ({ gloss: n.word, definitions: [], exampleFr: '' }),
        restorePersonal: () => {},
        onChange: (s) => { latestStats = s; },
        getUi: () => getMessages('zh'),
      });

      // Enable map overlay in home view so study.mark(id) exposes sync() mapState
      await study.open();
      const findOverlayBtn = (el) => {
        if (!el || typeof el !== 'object') return null;
        if (el.tagName === 'BUTTON' && el.textContent === getMessages('zh').study.overlayShow) return el;
        for (const ch of el.children || []) {
          const hit = findOverlayBtn(ch);
          if (hit) return hit;
        }
        return null;
      };
      findOverlayBtn(bodyEl)?.onclick?.();

      // sync() should map ignored (even with favorite: true) to 'new', not 'learning'
      expect(study.mark('1')).toBe('new');
      expect(study.mark('2')).toBe('learning');

      // stats() should exclude ignored from due, saved, and learning
      expect(latestStats.ignored).toBe(1);
      expect(latestStats.learning).toBe(1);
      expect(latestStats.due).toBe(1);
      expect(latestStats.saved).toBe(1);

      // Start review from home -> uses chooseNext(available()) -> must pick 'venir', never 'aller'
      const findBtnByText = (el, text) => {
        if (!el || typeof el !== 'object') return null;
        if (el.tagName === 'BUTTON' && el.textContent === text) return el;
        for (const ch of el.children || []) {
          const hit = findBtnByText(ch, text);
          if (hit) return hit;
        }
        return null;
      };
      const startReviewBtn = findBtnByText(bodyEl, getMessages('zh').study.startReview(1));
      expect(startReviewBtn).not.toBeNull();
      startReviewBtn.onclick();
      const heading = bodyEl.children.find((c) => c.className === 'study-term-row')?.children[0];
      expect(heading?.textContent).toBe('venir');
    } finally {
      globalThis.document = prevDoc;
      globalThis.localStorage = prevLocal;
      globalThis.sessionStorage = prevSession;
    }
  });

  it('retries loadDecks() after a failed fetch', async () => {
    const prevDoc = globalThis.document;
    const prevLocal = globalThis.localStorage;
    const prevSession = globalThis.sessionStorage;
    const prevFetch = globalThis.fetch;

    const makeEl = (tag) => ({
      tagName: tag.toUpperCase(),
      children: [],
      className: '',
      textContent: '',
      open: false,
      classList: { add() {}, remove() {}, contains() { return false; } },
      setAttribute() {},
      addEventListener() {},
      querySelector: () => makeEl('div'),
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = [...nodes]; },
      showModal() { this.open = true; },
      close() { this.open = false; },
    });
    globalThis.document = {
      createElement: (tag) => makeEl(tag),
      createDocumentFragment: () => makeEl('fragment'),
      querySelector: () => makeEl('dialog'),
    };
    globalThis.localStorage = makeStorage();
    globalThis.sessionStorage = makeStorage();

    let attempt = 0;
    globalThis.fetch = async (url) => {
      attempt += 1;
      if (attempt <= 2) {
        return { ok: false, status: 503 };
      }
      if (String(url).includes('curated-prototype.json')) {
        return { ok: true, json: async () => ({ items: [{ id: '1', word: 'aller', pos: 'VER', level: 'A1', key: 'aller|VER', senses: [{ zh: '去' }] }] }) };
      }
      return { ok: true, json: async () => ({ decks: [] }) };
    };

    try {
      const { setupStudy } = await import('../learning/study.mjs');
      const study = setupStudy({
        nodes: [{ id: '1', word: 'aller', pos: 'VER', level: 'A1', freq: 100 }],
        neighbors: () => [],
        selected: () => null,
        go: () => {},
        home: () => {},
        redraw: () => {},
        gloss: (n) => n.word,
        answer: async () => ({}),
        restorePersonal: () => {},
        getUi: () => getMessages('zh'),
      });

      const first = await study.loadDecks();
      expect(first).toBeNull();

      const second = await study.loadDecks();
      expect(second).not.toBeNull();
      expect(second.decks.some((d) => d.id === 'curated-15')).toBe(true);
    } finally {
      globalThis.document = prevDoc;
      globalThis.localStorage = prevLocal;
      globalThis.sessionStorage = prevSession;
      globalThis.fetch = prevFetch;
    }
  });

  it('masks all occurrences of a word in maskWordInSentence()', async () => {
    const { maskWordInSentence } = await import('../learning/study.mjs');
    expect(maskWordInSentence('Jour après jour, ce jour reste beau.', 'jour')).toBe('_____ après _____, ce _____ reste beau.');
    expect(maskWordInSentence('Bonjour, journée!', 'jour')).toBeNull();
  });

  it('uses local calendar date in localTodayStr (loadDeckPrefs) and todayKey (study-store)', async () => {
    const { loadDeckPrefs, saveDeckPrefs } = await import('../learning/study.mjs');
    const storage = makeStorage();
    const localMorning = new Date(2026, 11, 20, 0, 15, 0);
    const localLateNight = new Date(2026, 11, 20, 23, 45, 0);

    saveDeckPrefs(storage, { activeBookId: 'A1', dailyNewKeys: ['aller|VER'] }, localMorning);
    const loadedSameDay = loadDeckPrefs(storage, localLateNight);
    expect(loadedSameDay.dailyNewDate).toBe('2026-12-20');
    expect(loadedSameDay.dailyNewKeys).toEqual(['aller|VER']);

    const store = createStudyStore(makeStorage());
    expect(store.recordReview(localMorning)).toBe(1);
    expect(store.todayCount(localLateNight)).toBe(1);
  });

  it('rejects mergeBackup when merged personal graph exceeds MAX_PERSONAL_NODES', () => {
    const makeNodes = (prefix, count) => Array.from({ length: count }, (_, i) => ({
      id: `${prefix}-${i}`,
      word: `${prefix}mot${i}`,
      pos: '我的词',
    }));
    const storage = makeStorage({
      'wordcloud.personal.v2': JSON.stringify({
        nodes: makeNodes('a', 3000),
        edges: [],
        notes: {},
      }),
    });
    const store = createStudyStore(storage);
    const incomingBackup = JSON.stringify({
      app: 'wordcloud',
      version: 1,
      study: {},
      personal: {
        nodes: makeNodes('b', 2001),
        edges: [],
        notes: {},
      },
    });
    expect(() => store.mergeBackup(incomingBackup)).toThrow('personal graph too large');
    expect(JSON.parse(storage.getItem('wordcloud.personal.v2')).nodes.length).toBe(3000);
  });

  it('preserves current daily word position (e.g. word 4) when re-entering daily learning after closing panel', async () => {
    const { saveDeckPrefs, setupStudy } = await import('../learning/study.mjs');
    const words = ['avoir', 'etre', 'aller', 'faire', 'dire'].map((w, i) => ({
      id: `n${i + 1}`,
      word: w,
      pos: 'VER',
      level: 'A1',
      status: 'eligible',
    }));
    const curatedPayload = {
      items: words.map((n) => ({ id: n.id, key: `${n.word}|${n.pos}`, word: n.word, pos: n.pos, level: n.level, senses: [{ zh: n.word }] })),
    };
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (String(url).includes('curated-prototype.json')) {
        return { ok: true, json: async () => curatedPayload };
      }
      if (String(url).includes('prototype-decks.json')) {
        return { ok: true, json: async () => ({ decks: [] }) };
      }
      throw new Error(`unexpected fetch: ${url}`);
    };
    try {
      const storage = makeStorage();
      saveDeckPrefs(storage, { activeBookId: 'curated-15', dailyNewLimit: 5, onboarded: true });
      const origLS = globalThis.localStorage;
      const origDoc = globalThis.document;
      const makeEl = () => ({
        className: '', textContent: '', disabled: false, open: false,
        classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
        setAttribute() {}, addEventListener() {}, append() {}, replaceChildren() {}, querySelector: () => makeEl(),
        showModal() { this.open = true; }, close() { this.open = false; },
      });
      const dialogEl = makeEl();
      globalThis.localStorage = storage;
      globalThis.document = {
        querySelector: (sel) => (sel === '#study-dialog' ? dialogEl : null),
        createElement: () => makeEl(),
        createDocumentFragment: () => makeEl(),
      };
      const visited = [];
      try {
        const baseOpts = {
          nodes: words,
          neighbors: () => [],
          selected: () => null,
          go: (id) => { visited.push(String(id)); },
          home: () => {},
          redraw: () => {},
          gloss: (n) => n.word,
          answer: async (n) => ({ gloss: n.word, definitions: [], exampleFr: '' }),
          restorePersonal: () => {},
          getUi: () => getMessages('zh'),
        };
        const study = setupStudy(baseOpts);
        await study.openDailyList();
        expect(visited.at(-1)).toBe('n1');
        expect(study.getDailySessionState().targetId).toBe('n1');
        // Simulate navigating to word 4, closing panel (focus cleared), and re-opening daily session
        storage.setItem('wordcloud.dailySession.v1', JSON.stringify({
          active: true,
          targetKey: 'faire|VER',
          targetId: 'n4',
          exploringId: null,
          exploringSource: null,
          harvestOpen: false,
        }));
        const study2 = setupStudy(baseOpts);
        study2.onFocusNodeChange(null);
        await study2.openDailyList();
        expect(visited.at(-1)).toBe('n4');
        expect(study2.getDailySessionState().targetId).toBe('n4');
      } finally {
        globalThis.localStorage = origLS;
        globalThis.document = origDoc;
      }
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
