import {createStudyStore, studyKey} from './study-store.mjs';
import {clearGistConfig, loadGistConfig, pullGistSync, pushGistSync, saveGistConfig} from './gist-sync.mjs';
import {getMessages} from './i18n.mjs?v=learning-21';

export const STUDY_PREFS_KEY = 'wordcloud.studyPrefs.v1';
export const DECK_PREFS_KEY = 'wordcloud.decks.proto.v1';
export const DAILY_LIST_KEY = 'wordcloud.dailyList.v1';
const DAILY_SESSION_KEY = 'wordcloud.dailySession.v1';
const DECK_BOOK_IDS = ['curated-15', 'A1', 'A2', 'B1', 'B2', 'C1-C2'];
const GIST_SESSION_TOKEN_KEY = 'wordcloud.gistSessionToken.v1';
const GIST_SESSION_ONLY_KEY = 'wordcloud.gistSessionOnly.v1';
const DAILY_LIMIT_OPTIONS = [5, 10, 15];

function localTodayStr(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function loadStudyPrefs(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STUDY_PREFS_KEY);
    if (!raw) return { autoAdvance: true };
    const parsed = JSON.parse(raw);
    return { autoAdvance: parsed?.autoAdvance === undefined ? true : Boolean(parsed.autoAdvance) };
  } catch (_) {
    return { autoAdvance: true };
  }
}

export function saveStudyPrefs(storage = globalThis.localStorage, prefs = {}) {
  const clean = { autoAdvance: prefs?.autoAdvance === undefined ? true : Boolean(prefs.autoAdvance) };
  try {
    storage?.setItem(STUDY_PREFS_KEY, JSON.stringify(clean));
  } catch (_) {
    // Ignore storage quota / private-mode errors
  }
  return clean;
}

export function loadDeckPrefs(storage = globalThis.localStorage, date = new Date()) {
  const today = localTodayStr(date);
  const fallback = { activeBookId: 'A1', dailyNewLimit: 10, dailyNewDate: today, dailyNewKeys: [], onboarded: false };
  try {
    const raw = storage?.getItem(DECK_PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const activeBookId = typeof parsed?.activeBookId === 'string' && parsed.activeBookId ? parsed.activeBookId : 'A1';
    const limitNum = Number(parsed?.dailyNewLimit);
    const dailyNewLimit = DAILY_LIMIT_OPTIONS.includes(limitNum) ? limitNum : 10;
    const sameDay = parsed?.dailyNewDate === today;
    const dailyNewKeys = sameDay && Array.isArray(parsed?.dailyNewKeys)
      ? [...new Set(parsed.dailyNewKeys.filter((k) => typeof k === 'string' && k))]
      : [];
    const onboarded = Boolean(parsed?.onboarded);
    return { activeBookId, dailyNewLimit, dailyNewDate: today, dailyNewKeys, onboarded };
  } catch (_) {
    return fallback;
  }
}

export function saveDeckPrefs(storage = globalThis.localStorage, prefs = {}, date = new Date()) {
  const today = localTodayStr(date);
  const limitNum = Number(prefs?.dailyNewLimit);
  const clean = {
    activeBookId: typeof prefs?.activeBookId === 'string' && prefs.activeBookId ? prefs.activeBookId : 'A1',
    dailyNewLimit: DAILY_LIMIT_OPTIONS.includes(limitNum) ? limitNum : 10,
    dailyNewDate: prefs?.dailyNewDate === today ? today : today,
    dailyNewKeys: Array.isArray(prefs?.dailyNewKeys)
      ? [...new Set(prefs.dailyNewKeys.filter((k) => typeof k === 'string' && k))]
      : [],
    onboarded: Boolean(prefs?.onboarded),
  };
  try {
    storage?.setItem(DECK_PREFS_KEY, JSON.stringify(clean));
  } catch (_) {
    // Ignore storage quota / private-mode errors
  }
  return clean;
}

function readSessionItem(key, storage = globalThis.sessionStorage) {
  try {
    return storage?.getItem(key) || '';
  } catch (_) {
    return '';
  }
}

function writeSessionItem(key, value, storage = globalThis.sessionStorage) {
  try {
    if (value) storage?.setItem(key, value);
    else storage?.removeItem(key);
  } catch (_) {
    // Ignore sessionStorage errors
  }
}

function removeSessionItem(key, storage = globalThis.sessionStorage) {
  try {
    storage?.removeItem(key);
  } catch (_) {
    // Ignore sessionStorage errors
  }
}

const button = (text,action,className = 'word-action') => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = className;
  el.textContent = text;
  el.onclick = action;
  return el;
};
const paragraph = (text,className) => {
  const el = document.createElement('p');
  el.className = className || '';
  el.textContent = text;
  return el;
};

const DIACRITIC_MINIMAL_WORDS = new Set([
  'a', 'à', 'ou', 'où', 'la', 'là', 'du', 'dû', 'des', 'dès', 'mais', 'maïs',
  'sur', 'sûr', 'mur', 'mûr', 'tache', 'tâche', 'jeune', 'jeûne',
  'pécheur', 'pêcheur', 'cote', 'côte', 'côté', 'pate', 'pâte', 'pâté',
  'cru', 'crû', 'foret', 'forêt', 'boite', 'boîte', 'haler', 'hâler',
  'matin', 'mâtin', 'pres', 'près', 'pret', 'prêt', 'roder', 'rôder',
  'male', 'mâle', 'pale', 'pâle', 'chomer', 'chômer',
]);

function normalizeLigatures(text) {
  return String(text || '')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE')
    .replace(/[’ʼ]/g, "'");
}

function normalizeFold(text) {
  return normalizeLigatures(text)
    .trim()
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function stripLearnerPrefix(raw, targetWord, pos) {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  const lower = cleaned.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
  const targetLower = String(targetWord || '').trim().toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
  if (!cleaned || lower === targetLower) return cleaned;
  if (pos === 'NOM') {
    for (const p of ['le ', 'la ', 'les ', 'un ', 'une ', 'des ', 'du ', "l'"]) {
      if (lower.startsWith(p) && !targetLower.startsWith(p)) {
        return cleaned.slice(p.length).trim();
      }
    }
  } else if (pos === 'VER') {
    for (const p of ['se ', "s'"]) {
      if (lower.startsWith(p) && !targetLower.startsWith(p)) {
        return cleaned.slice(p.length).trim();
      }
    }
  }
  return cleaned;
}

export function evaluateClozeInput(rawTyped, node, knownLowerWords = null) {
  const target = String(node?.word || '').trim();
  const raw = String(rawTyped || '').trim();
  if (!raw) return { kind: 'empty', typed: '', target };
  const stripped = stripLearnerPrefix(raw, target, node?.pos);
  const typedLower = stripped.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
  const targetLower = target.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
  if (typedLower === targetLower) {
    return { kind: 'exact', typed: stripped, target };
  }
  if (normalizeLigatures(typedLower) === normalizeLigatures(targetLower)) {
    return { kind: 'ligature', typed: stripped, target };
  }
  if (normalizeFold(stripped) === normalizeFold(target)) {
    const isOtherRealWord = DIACRITIC_MINIMAL_WORDS.has(typedLower)
      || (knownLowerWords instanceof Set && knownLowerWords.has(typedLower));
    return {
      kind: isOtherRealWord ? 'accent_collision' : 'accent',
      typed: stripped,
      target,
    };
  }
  return { kind: 'wrong', typed: raw, target };
}

function escapeRegExp(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskWordInSentence(sentence, word) {
  if (!sentence || !word) return null;
  const escaped = escapeRegExp(word);
  const re = new RegExp(`(?<![A-Za-zÀ-ÖØ-öø-ÿŒœÆæ])${escaped}(?![A-Za-zÀ-ÖØ-öø-ÿŒœÆæ])`, 'i');
  if (!re.test(sentence)) return null;
  return sentence.replace(re, '_____');
}

function formatInterval(dueDate, now, iv) {
  const mins = Math.max(1, Math.round((new Date(dueDate) - now) / 60000));
  if (mins < 60) return iv.min(mins);
  const hours = Math.round(mins / 60);
  if (hours < 24) return iv.hour(hours);
  const days = Math.round(hours / 24);
  if (days < 30) return iv.day(days);
  const months = Math.round(days / 30);
  if (months < 12) return iv.month(months);
  return iv.year(Math.round(days / 365));
}

export function setupStudy({
  nodes,
  neighbors,
  selected,
  go,
  setStudyPanelOpen,
  getStudyCues,
  home,
  redraw,
  gloss,
  answer,
  restorePersonal,
  speak,
  getNote,
  getPersonalSummary,
  traceStore,
  onViewLitMap,
  onDailyNavChange,
  onChange,
  getUi,
}) {
  const ui = () => getUi?.() || getMessages('zh');
  const st = () => ui().study;
  const formatDate = (d) => new Intl.DateTimeFormat(ui().locale || 'zh-Hans', {dateStyle:'short',timeStyle:'short'}).format(new Date(d));
  const posText = (pos) => ui().pos?.[pos] || pos;

  const store = createStudyStore(localStorage,{officialIds:new Set(nodes.map(node=>node.id))});
  let byKey = new Map();
  let byId = new Map();
  let quality = new Map();
  let knownLowerWords = new Set();
  const dialog = document.querySelector('#study-dialog');
  const body = dialog.querySelector('[data-study-body]');
  const status = dialog.querySelector('[data-study-status]');
  const closeBtn = dialog.querySelector('[data-study-close]');
  const hudEl = document.querySelector('#study-hud');
  const promptEl = document.querySelector('#study-review-prompt');
  const dockEl = document.querySelector('#panel-study-dock');
  const dailyNavEl = document.querySelector('#panel-daily-nav');
  const dailyListEl = document.querySelector('#daily-list-card');
  const dailyOpenBtn = document.querySelector('#daily-list-open');
  const dailyBadgeEl = document.querySelector('#daily-list-badge');
  const hasCanvasUi = Boolean(hudEl || promptEl || dockEl);
  let dailyListState = { open: false, collapsed: false, selectedKey: null, exhausted: false };
  let dailySession = null;

  function persistDailySession() {
    try {
      if (!dailySession?.active) {
        globalThis.localStorage?.removeItem(DAILY_SESSION_KEY);
        return;
      }
      globalThis.localStorage?.setItem(DAILY_SESSION_KEY, JSON.stringify({
        active: true,
        targetKey: dailySession.targetKey || null,
        targetId: dailySession.targetId || null,
        exploringId: dailySession.exploringNode ? String(dailySession.exploringNode.id) : null,
        exploringSource: dailySession.exploringSource || null,
        harvestOpen: Boolean(dailySession.harvestOpen),
      }));
    } catch (_) {}
  }

  function clearDailySession() {
    dailySession = null;
    try { globalThis.localStorage?.removeItem(DAILY_SESSION_KEY); } catch (_) {}
  }
  let activeSession = null;
  let curatedByKey = new Map();
  let suppressFocusHook = false;
  let overlay = false;
  let mapState = new Map();
  let active = null;
  let mode = 'home';
  let activeTab = 'today';
  let lexiqueFilter = 'all';
  let schedulerModule;
  let archived = false;
  let studyPrefs = loadStudyPrefs(localStorage);
  let deckPrefs = loadDeckPrefs(localStorage);
  let decksData = null;
  let decksPromise = null;
  let decksLoadError = false;
  let sessionGistToken = readSessionItem(GIST_SESSION_TOKEN_KEY);
  let gistSessionOnly = readSessionItem(GIST_SESSION_ONLY_KEY) === '1'
    || (Boolean(sessionGistToken) && !loadGistConfig(localStorage).token);

  function createAutoAdvanceToggle(t) {
    const label = document.createElement('label');
    label.className = 'study-pref-toggle';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = Boolean(studyPrefs.autoAdvance);
    input.onchange = () => {
      studyPrefs = saveStudyPrefs(localStorage, { ...studyPrefs, autoAdvance: input.checked });
    };
    const span = document.createElement('span');
    span.textContent = t.autoAdvanceLabel;
    label.append(input, span);
    return label;
  }
  let filterText = '';

  function syncNodes(nextNodes = nodes) {
    byKey = new Map();
    byId = new Map();
    quality = new Map();
    knownLowerWords = new Set();
    for (const node of nextNodes) {
      if (node?.id != null) byId.set(String(node.id), node);
      if (node?.word && !node.personal && node.status !== 'sample') {
        knownLowerWords.add(node.word.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'"));
      }
      const key = studyKey(node);
      if (!key) continue;
      byKey.set(key, node);
      quality.set(key, Number(Boolean(node.gloss)) + Number(neighbors(node.id).length > 0));
    }
  }
  syncNodes(nodes);

  function refreshDeckPrefs() {
    deckPrefs = loadDeckPrefs(localStorage);
    return deckPrefs;
  }

  function updateDeckPrefs(patch) {
    deckPrefs = saveDeckPrefs(localStorage, { ...refreshDeckPrefs(), ...patch });
    return deckPrefs;
  }

  function loadDecks() {
    if (decksData) return Promise.resolve(decksData);
    if (decksLoadError) return Promise.resolve(null);
    if (decksPromise) return decksPromise;
    if (typeof globalThis.fetch !== 'function') {
      decksLoadError = true;
      return Promise.resolve(null);
    }
    decksLoadError = false;
    decksPromise = Promise.allSettled([
      globalThis.fetch('./learning/decks/curated-prototype.json').then((r) => (r.ok ? r.json() : null)),
      globalThis.fetch('./learning/decks/prototype-decks.json').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([curatedRes, protoRes]) => {
        const curatedJson = curatedRes.status === 'fulfilled' ? curatedRes.value : null;
        const protoJson = protoRes.status === 'fulfilled' ? protoRes.value : null;
        const decks = [];
        curatedByKey = new Map();
        if (curatedJson && Array.isArray(curatedJson.items) && curatedJson.items.length) {
          const words = curatedJson.items.map((item) => {
            if (item.key) curatedByKey.set(item.key, item);
            return {
              id: item.id,
              word: item.word,
              pos: item.pos,
              level: item.level,
              gloss: item.senses?.[0]?.zh || '',
              curated: item,
            };
          });
          decks.push({
            id: 'curated-15',
            title: '15 词精选体验',
            titleFr: 'Sélection 15 mots',
            levels: ['A1', 'A2', 'B1'],
            units: [{
              unitId: 'curated-15-U01',
              order: 1,
              title: '15 词精选体验',
              titleFr: 'Sélection 15 mots',
              words,
            }],
          });
        }
        if (protoJson && Array.isArray(protoJson.decks)) {
          decks.push(...protoJson.decks);
        }
        if (!decks.length) throw new Error('decks unavailable');
        decksData = { ...(protoJson || {}), decks };
        if (typeof document !== 'undefined' && dialog.open) {
          if (mode === 'onboarding') showOnboarding();
          else if (mode === 'settings') showSettings();
        }
        if (typeof document !== 'undefined') renderDailyList();
        return decksData;
      })
      .catch(() => {
        decksLoadError = true;
        decksPromise = null;
        if (typeof document !== 'undefined' && dialog.open) {
          if (mode === 'onboarding') showOnboarding();
          else if (mode === 'settings') showSettings();
        }
        if (typeof document !== 'undefined') renderDailyList();
        return null;
      });
    return decksPromise;
  }

  function formatUnitTitle(deck, unit) {
    if (!unit) return '';
    if (getUi().lang === 'fr') {
      if (unit.titleFr) return unit.titleFr;
      const prefix = deck?.id || (Array.isArray(deck?.levels) ? deck.levels.join('–') : '');
      return `${prefix ? `${prefix} · ` : ''}Unité ${unit.order || 1}`;
    }
    return unit.title || '';
  }

  function getActiveDeck() {
    if (!decksData?.decks?.length) return null;
    const id = refreshDeckPrefs().activeBookId;
    return decksData.decks.find((d) => d.id === id) || decksData.decks[0];
  }

  function resolveEntryNode(entry) {
    if (!entry) return null;
    const key = entry.word && entry.pos ? `${entry.word}|${entry.pos}` : '';
    return (key && byKey.get(key)) || byId.get(String(entry.id)) || {
      id: entry.id,
      word: entry.word,
      pos: entry.pos,
      level: entry.level,
      gloss: entry.gloss || '',
      freq: entry.frequency || 0,
    };
  }

  function isEntryMarked(entry) {
    const node = resolveEntryNode(entry);
    const key = studyKey(node);
    if (!key) return false;
    const rec = store.get(key);
    return Boolean(rec && (rec.favorite || rec.mastery === 'learning' || rec.mastery === 'known' || rec.mastery === 'ignored'));
  }

  function deckUnitProgress(unit) {
    const words = Array.isArray(unit?.words) ? unit.words : [];
    let done = 0;
    for (const entry of words) {
      if (isEntryMarked(entry)) done += 1;
    }
    return { done, total: words.length };
  }

  function deckProgress(deck) {
    const units = Array.isArray(deck?.units) ? deck.units : [];
    let done = 0;
    let total = 0;
    for (const unit of units) {
      const p = deckUnitProgress(unit);
      done += p.done;
      total += p.total;
    }
    return { done, total };
  }

  function findNextUnmarked(deck) {
    if (!deck?.units?.length) return null;
    for (let uIdx = 0; uIdx < deck.units.length; uIdx += 1) {
      const unit = deck.units[uIdx];
      const words = Array.isArray(unit.words) ? unit.words : [];
      for (let wIdx = 0; wIdx < words.length; wIdx += 1) {
        const entry = words[wIdx];
        if (!isEntryMarked(entry)) {
          const node = resolveEntryNode(entry);
          if (node && studyKey(node)) {
            return {
              deck,
              unit,
              unitIndex: uIdx,
              wordIndex: wIdx,
              totalInUnit: words.length,
              entry,
              node,
            };
          }
        }
      }
    }
    return null;
  }

  function clearReturnContext() {}

  function exploreInMap(targetNode) {
    if (!targetNode) return;
    dialog.close();
    go(targetNode.id);
  }

  function entries() { return Array.from(store.entries()); }
  function record(key) { return store.get(key) || {favorite:false,mastery:'new',card:null}; }
  const due = item => !item.card || new Date(item.card.due) <= new Date();

  function available() {
    return entries().filter(([key,entry])=>byKey.has(key) && (entry.favorite || entry.mastery === 'learning' || entry.card))
      .sort((a,b)=>(new Date(a[1].card?.due || 0))-(new Date(b[1].card?.due || 0)));
  }

  function stats() {
    const list = available();
    const all = entries();
    const cefr = { A1: { total: 0, touched: 0 }, A2: { total: 0, touched: 0 }, B1: { total: 0, touched: 0 }, B2: { total: 0, touched: 0 } };
    for (const node of byKey.values()) {
      if (node.personal || !Object.hasOwn(cefr, node.level)) continue;
      cefr[node.level].total += 1;
      const rec = store.get(studyKey(node));
      if (rec && (rec.favorite || rec.mastery !== 'new' || rec.card)) cefr[node.level].touched += 1;
    }
    return {
      due: list.filter(([,r])=>due(r)).length,
      learning: all.filter(([,r])=>r.mastery === 'learning' || (r.favorite && r.mastery !== 'known')).length,
      known: all.filter(([,r])=>r.mastery === 'known').length,
      ignored: all.filter(([,r])=>r.mastery === 'ignored').length,
      saved: list.length,
      today: store.todayCount(),
      cefr,
      overlay,
    };
  }

  function sync() {
    mapState = new Map();
    for (const [key,rec] of entries()) {
      const node = byKey.get(key);
      if (node) mapState.set(node.id,rec.mastery === 'known' ? 'known' : rec.favorite || rec.mastery === 'learning' ? 'learning' : 'new');
    }
    onChange?.(stats());
    redraw();
    renderDailyList();
  }

  function panelActions(node,container) {
    const key = studyKey(node);
    if (!key) { container.replaceChildren(); return; }
    if (!byKey.has(key)) byKey.set(key, node);
    const feedback = paragraph('', 'candidate-note study-feedback');
    feedback.setAttribute('role','status');
    const render = () => {
      const t = st();
      const current = record(key);
      const star = button(current.favorite ? t.favOn : t.favOff, () => set({favorite:!current.favorite}));
      star.setAttribute('aria-pressed',String(current.favorite));
      const select = document.createElement('select');
      select.className = 'word-action';
      select.setAttribute('aria-label', t.masteryAria);
      for (const [value,label] of Object.entries(t.mastery)) select.add(new Option(label,value));
      select.value = current.mastery;
      select.onchange = () => set({mastery:select.value});
      const review = button(t.recallBtn, () => openReview(node));
      container.replaceChildren(star,select,review,feedback);
    };
    const set = patch => {
      try {
        store.update(key,patch);
        feedback.textContent = '';
        sync();
      } catch (_) { feedback.textContent = st().saveErr; }
      render();
    };
    render();
  }

  function chooseNext() {
    const item = available().find(([key,entry])=>key !== active?.key && due(entry));
    return item ? byKey.get(item[0]) : null;
  }

  function goWord(node) { dialog.close(); go(node.id); }
  function wordList(items,empty) {
    const list = document.createElement('div');
    list.className = 'study-list';
    for (const [node,description] of items) {
      const el = button(`${node.word} · ${posText(node.pos)}`,()=>goWord(node),'relation-item study-row');
      el.lang = 'fr';
      if (description) {
        const sub = document.createElement('small');
        sub.textContent = description;
        el.append(sub);
      }
      list.append(el);
    }
    return list.childElementCount ? list : paragraph(empty,'candidate-note');
  }

  function recommendations() {
    const t = st();
    const hit = new Set();
    const anchors = [selected(), ...entries().filter(([,x])=>x.mastery === 'known' || x.favorite)
      .slice(0,35).map(([key])=>byKey.get(key))].filter(Boolean);
    for (const node of anchors) for (const id of neighbors(node.id)) hit.add(String(id));
    return Array.from(byKey.values()).filter(node=>{
      if (node.personal) return false;
      const entry = record(studyKey(node));
      return !entry.favorite && entry.mastery === 'new' && !entry.card && (quality.get(studyKey(node)) || 0) > 0;
    }).sort((a,b)=>Number(hit.has(b.id))-Number(hit.has(a.id)) ||
      (((quality.get(studyKey(b)) || 0) + Math.log1p(b.freq || 0)) - ((quality.get(studyKey(a)) || 0) + Math.log1p(a.freq || 0))) ||
      a.word.localeCompare(b.word,'fr')).slice(0,8).map(node=>[node,
        [hit.has(node.id) ? t.recFromFamily : t.recByFreq, gloss(node) || node.level].filter(Boolean).join(' · ')]);
  }

  function metricStrip(parts, className) {
    const wrap = document.createElement('div');
    wrap.className = className;
    for (const part of parts) {
      const chip = document.createElement('span');
      chip.className = 'study-metric-chip';
      chip.textContent = part;
      wrap.append(chip);
    }
    return wrap;
  }

  function createProgressCard(labelText, detailText, pct, isReview = false, fullWidth = false) {
    const card = document.createElement('div');
    card.className = `study-progress-card${fullWidth ? ' is-full' : ''}`;
    const label = document.createElement('div');
    label.className = 'study-progress-label';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = labelText;
    const detailSpan = document.createElement('small');
    detailSpan.textContent = detailText;
    label.append(titleSpan, detailSpan);
    const bar = document.createElement('div');
    bar.className = 'study-progress-bar';
    const fill = document.createElement('div');
    fill.className = `study-progress-fill${isReview ? ' is-review' : ''}`;
    const clamped = Math.max(0, Math.min(100, Math.round(pct || 0)));
    if (fill.style) fill.style.width = `${clamped}%`;
    bar.append(fill);
    card.append(label, bar);
    return card;
  }

  function renderFooter(t) {
    const prefs = refreshDeckPrefs();
    const footer = document.createElement('div');
    footer.className = 'study-footer';
    const info = document.createElement('span');
    info.className = 'candidate-note';
    info.textContent = t.footerSummary(prefs.activeBookId, prefs.dailyNewLimit);
    const settingsLink = button(t.footerSettingsBtn, () => showSettings(), 'study-link-btn');
    footer.append(info, settingsLink);
    return footer;
  }

  function showOnboarding() {
    mode = 'onboarding';
    active = null;
    const t = st();
    if (!decksData) loadDecks();
    const prefs = refreshDeckPrefs();
    let chosenBook = prefs.onboarded ? prefs.activeBookId : 'curated-15';
    let chosenLimit = prefs.onboarded ? prefs.dailyNewLimit : 15;

    const lead = paragraph(t.dailyList?.setupDesc || t.onboardLead, 'study-onboard-lead');
    const deckGrid = document.createElement('div');
    deckGrid.className = 'study-onboard-decks';

    const renderDeckChoices = () => {
      if (!decksData) {
        deckGrid.replaceChildren(paragraph(decksLoadError ? t.decksUnavailable : t.decksLoading, 'candidate-note'));
        return;
      }
      const cards = decksData.decks.map((deck) => {
        const prog = deckProgress(deck);
        const cardBtn = document.createElement('button');
        cardBtn.type = 'button';
        cardBtn.className = `study-onboard-deck${chosenBook === deck.id ? ' is-active' : ''}`;
        cardBtn.setAttribute('aria-pressed', String(chosenBook === deck.id));
        const nameEl = document.createElement('strong');
        nameEl.textContent = ui().lang === 'fr' ? (deck.titleFr || deck.title) : deck.title;
        const countEl = document.createElement('span');
        countEl.textContent = `${deck.id} · ${t.deckWordsCount(prog.total)}`;
        cardBtn.append(nameEl, countEl);
        cardBtn.onclick = () => {
          chosenBook = deck.id;
          renderDeckChoices();
        };
        return cardBtn;
      });
      deckGrid.replaceChildren(...cards);
    };
    renderDeckChoices();

    const limitRow = document.createElement('div');
    limitRow.className = 'study-limit-row';
    const limitLabel = document.createElement('span');
    limitLabel.className = 'candidate-note';
    limitLabel.textContent = t.dailyLimitLabel;
    const limitGroup = document.createElement('div');
    limitGroup.className = 'study-limit-group';
    const renderLimitChoices = () => {
      const btns = DAILY_LIMIT_OPTIONS.map((count) => {
        const btn = button(String(count), () => {
          chosenLimit = count;
          renderLimitChoices();
        }, `study-limit-btn${chosenLimit === count ? ' is-active' : ''}`);
        btn.setAttribute('aria-pressed', String(chosenLimit === count));
        return btn;
      });
      limitGroup.replaceChildren(...btns);
    };
    renderLimitChoices();
    limitRow.append(limitLabel, limitGroup);

    const startBtn = button(t.dailyList?.startBtn || t.onboardStartBtn, () => {
      updateDeckPrefs({ activeBookId: chosenBook, dailyNewLimit: chosenLimit, onboarded: true });
      if (hasCanvasUi && dialog.open) dialog.close();
      startDailySession();
    }, 'primary-button');
    const actions = document.createElement('div');
    actions.className = 'study-actions';
    actions.append(startBtn);

    body.replaceChildren(lead, deckGrid, limitRow, actions, renderFooter(t));
    startBtn.focus();
  }

  function showTodayDone() {
    mode = 'home';
    active = null;
    const t = st();
    const s = stats();
    const prefs = refreshDeckPrefs();
    const actions = document.createElement('div');
    actions.className = 'study-actions';
    actions.append(
      button(t.todayLearnMore, () => openLearn(null, { ignoreDailyLimit: true }), 'primary-button'),
    );
    body.replaceChildren(
      paragraph(t.todayAllDoneTitle, 'study-term'),
      paragraph(t.todayAllDoneDesc(prefs.dailyNewKeys.length, s.today), 'candidate-note'),
      actions,
      renderFooter(t),
    );
    actions.firstElementChild?.focus();
  }

  function buildLexiqueSection(t, s) {
    const allEntries = entries().filter(([key]) => byKey.has(key));
    const personalInfo = getPersonalSummary ? getPersonalSummary() : { nodes: [], notes: [] };

    const heading = document.createElement('h3');
    heading.textContent = t.settingsLexiqueHeading;

    const summary = metricStrip([
      t.summaryDue(s.due),
      t.summaryLearning(s.learning),
      t.summaryKnown(s.known),
      t.summaryIgnored(s.ignored),
      t.summaryToday(s.today),
    ], 'study-summary study-metric-strip');

    const filterPills = document.createElement('div');
    filterPills.className = 'study-filter-pills';
    for (const [fid, flabel] of Object.entries(t.lexiqueFilters)) {
      const pill = button(flabel, () => {
        lexiqueFilter = fid;
        showSettings();
      }, `study-filter-pill${lexiqueFilter === fid ? ' is-active' : ''}`);
      pill.setAttribute('aria-pressed', String(lexiqueFilter === fid));
      filterPills.append(pill);
    }

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'study-filter';
    searchInput.placeholder = t.filterPh;
    searchInput.value = filterText;

    const listSlot = document.createElement('div');
    const renderFiltered = () => {
      if (lexiqueFilter === 'personal') {
        const pItems = [
          ...personalInfo.nodes.map((n) => [n, [t.tagCustom, gloss(n), n.note].filter(Boolean).join(' · ')]),
          ...personalInfo.notes.filter(({ node }) => !node.personal).map(({ node, note }) => [node, t.notePrefix(note)]),
        ].filter(([n, desc]) => !filterText
          || n.word.toLocaleLowerCase('fr').includes(filterText)
          || String(desc || '').toLocaleLowerCase('fr').includes(filterText));
        listSlot.replaceChildren(wordList(pItems.slice(0, 30), filterText ? t.emptyFiltered : t.emptySaved));
        return;
      }

      const matching = allEntries.filter(([key, r]) => {
        if (lexiqueFilter === 'learning') return r.mastery === 'learning' || (r.favorite && r.mastery !== 'known' && r.mastery !== 'ignored');
        if (lexiqueFilter === 'known') return r.mastery === 'known';
        if (lexiqueFilter === 'ignored') return r.mastery === 'ignored';
        return r.favorite || r.mastery !== 'new' || r.card;
      }).sort((a, b) => (new Date(a[1].card?.due || 0)) - (new Date(b[1].card?.due || 0)));

      const filtered = filterText
        ? matching.filter(([key]) => {
          const n = byKey.get(key);
          const g = gloss(n) || '';
          return n.word.toLocaleLowerCase('fr').includes(filterText) || g.toLocaleLowerCase('fr').includes(filterText);
        })
        : matching;

      const shown = filtered.slice(0, 24).map(([key, r]) => [byKey.get(key),
        [
          r.favorite ? t.tagFav : '',
          t.mastery[r.mastery],
          r.mastery === 'ignored' ? '' : (r.card ? (due(r) ? t.tagDue : formatDate(r.card.due)) : ''),
        ].filter(Boolean).join(' · ')]);

      const frag = document.createDocumentFragment();
      frag.append(wordList(shown, filterText ? t.emptyFiltered : t.emptySaved));
      if (lexiqueFilter === 'all') {
        const pItems = [
          ...personalInfo.nodes.map((n) => [n, [t.tagCustom, gloss(n), n.note].filter(Boolean).join(' · ')]),
          ...personalInfo.notes.filter(({ node }) => !node.personal).map(({ node, note }) => [node, t.notePrefix(note)]),
        ].filter(([n, desc]) => !filterText
          || n.word.toLocaleLowerCase('fr').includes(filterText)
          || String(desc || '').toLocaleLowerCase('fr').includes(filterText));
        if (pItems.length) {
          const pHead = document.createElement('h3');
          pHead.textContent = t.personalHeading(pItems.length);
          frag.append(pHead, wordList(pItems.slice(0, 12), ''));
        }
      }
      if (filtered.length > 24) {
        const rest = document.createElement('details');
        rest.className = 'study-more';
        const summaryEl = document.createElement('summary');
        summaryEl.textContent = t.restCount(filtered.length - 24);
        rest.append(summaryEl, wordList(filtered.slice(24).map(([key, r]) => [byKey.get(key), t.mastery[r.mastery]]), ''));
        frag.append(rest);
      }
      listSlot.replaceChildren(frag);
    };

    searchInput.oninput = () => {
      filterText = searchInput.value.trim().toLocaleLowerCase('fr');
      renderFiltered();
    };
    renderFiltered();

    const gaps = document.createElement('h3');
    gaps.textContent = t.exploreHeading;

    const section = document.createElement('section');
    section.className = 'study-settings-section';
    section.append(heading, summary, filterPills, searchInput, listSlot, gaps, wordList(recommendations(), t.exploreEmpty));
    return section;
  }

  function showSettings(options = {}) {
    mode = 'settings';
    active = null;
    if (options.statusText !== undefined) status.textContent = options.statusText;
    const t = st();
    const s = stats();
    const prefs = refreshDeckPrefs();
    if (!decksData) loadDecks();

    const topBar = document.createElement('div');
    topBar.className = 'study-actions';
    topBar.append(button(t.settingsBackBtn, () => {
      if (hasCanvasUi && activeSession) {
        if (dialog.open) dialog.close();
        renderActiveStudySession();
      } else {
        open();
      }
    }, 'primary-button'));
    if (s.due > 0) {
      topBar.append(button(t.startReview(s.due), () => openReview(chooseNext())));
    }

    const deckSection = document.createElement('section');
    deckSection.className = 'study-settings-section';
    const deckHead = document.createElement('h3');
    deckHead.textContent = t.settingsDeckHeading;
    deckSection.append(deckHead);

    const limitRow = document.createElement('div');
    limitRow.className = 'study-limit-row';
    const limitLabel = document.createElement('span');
    limitLabel.className = 'candidate-note';
    limitLabel.textContent = t.dailyLimitLabel;
    const limitGroup = document.createElement('div');
    limitGroup.className = 'study-limit-group';
    for (const count of DAILY_LIMIT_OPTIONS) {
      const btn = button(String(count), () => {
        updateDeckPrefs({ dailyNewLimit: count });
        showSettings();
      }, `study-limit-btn${prefs.dailyNewLimit === count ? ' is-active' : ''}`);
      btn.setAttribute('aria-pressed', String(prefs.dailyNewLimit === count));
      limitGroup.append(btn);
    }
    limitRow.append(limitLabel, limitGroup);
    deckSection.append(limitRow);

    if (!decksData) {
      deckSection.append(paragraph(decksLoadError ? t.decksUnavailable : t.decksLoading, 'candidate-note'));
    } else {
      const grid = document.createElement('div');
      grid.className = 'study-onboard-decks';
      for (const deck of decksData.decks) {
        const isCurrent = deck.id === prefs.activeBookId;
        const prog = deckProgress(deck);
        const cardBtn = document.createElement('button');
        cardBtn.type = 'button';
        cardBtn.className = `study-onboard-deck${isCurrent ? ' is-active' : ''}`;
        cardBtn.setAttribute('aria-pressed', String(isCurrent));
        const titleEl = document.createElement('strong');
        titleEl.textContent = ui().lang === 'fr' ? (deck.titleFr || deck.title) : deck.title;
        const metaEl = document.createElement('span');
        metaEl.textContent = `${deck.id} · ${t.deckProgress(prog.done, prog.total)}`;
        const pct = prog.total > 0 ? Math.round((prog.done / prog.total) * 100) : 0;
        const bar = document.createElement('div');
        bar.className = 'study-progress-bar';
        const fill = document.createElement('div');
        fill.className = 'study-progress-fill';
        if (fill.style) fill.style.width = `${pct}%`;
        bar.append(fill);
        cardBtn.append(titleEl, metaEl, bar);
        cardBtn.onclick = () => {
          updateDeckPrefs({ activeBookId: deck.id, onboarded: true });
          showSettings();
          renderDailyList();
        };
        grid.append(cardBtn);
      }
      deckSection.append(grid);
    }

    const prefsSection = document.createElement('section');
    prefsSection.className = 'study-settings-section';
    const prefsHead = document.createElement('h3');
    prefsHead.textContent = t.settingsPrefsHeading;
    const mapBtn = button(overlay ? t.overlayHide : t.overlayShow, () => {
      overlay = !overlay;
      dialog.close();
      home();
      redraw();
      onChange?.(stats());
    });
    mapBtn.setAttribute('aria-pressed', String(overlay));
    const prefActions = document.createElement('div');
    prefActions.className = 'study-actions';
    prefActions.append(mapBtn, createAutoAdvanceToggle(t));
    prefsSection.append(prefsHead, prefActions);
    if (overlay) prefsSection.append(paragraph(t.overlayNote, 'candidate-note'));

    const lexiqueSection = buildLexiqueSection(t, s);

    const backupDetails = document.createElement('details');
    backupDetails.className = 'study-backup-details';
    if (options.backupOpen) backupDetails.open = true;
    const backupSummary = document.createElement('summary');
    backupSummary.textContent = t.settingsBackupSummary;
    backupDetails.append(backupSummary, ...buildBackupElements(t));

    body.replaceChildren(topBar, deckSection, prefsSection, lexiqueSection, backupDetails);
  }

  function showHome(options = {}) {
    mode = 'home';
    active = null;
    if (options.statusText !== undefined) status.textContent = options.statusText;
    const t = st();
    const s = stats();

    const actions = document.createElement('div');
    actions.className = 'study-actions';
    if (s.due > 0) {
      actions.append(button(t.startReview(s.due), () => openReview(chooseNext()), 'primary-button'));
    }
    const mapBtn = button(overlay ? t.overlayHide : t.overlayShow, () => {
      overlay = !overlay;
      dialog.close();
      home();
      redraw();
      onChange?.(stats());
    });
    mapBtn.setAttribute('aria-pressed', String(overlay));
    actions.append(mapBtn);

    const lead = s.due > 0 ? null : paragraph(t.classicNoDue, 'candidate-note');
    const lexiqueSection = buildLexiqueSection(t, s);

    const backupDetails = document.createElement('details');
    backupDetails.className = 'study-backup-details';
    if (options.backupOpen) backupDetails.open = true;
    const backupSummary = document.createElement('summary');
    backupSummary.textContent = t.settingsBackupSummary;
    backupDetails.append(backupSummary, ...buildBackupElements(t));

    const footer = document.createElement('div');
    footer.className = 'study-footer';
    const info = document.createElement('span');
    info.className = 'candidate-note';
    info.textContent = t.footerClassic(s.due, s.known);
    const settingsLink = button(t.footerSettingsBtn, () => showSettings(), 'study-link-btn');
    footer.append(info, settingsLink);

    const nodesToRender = [actions];
    if (lead) nodesToRender.push(lead);
    if (overlay) nodesToRender.push(paragraph(t.overlayNote, 'candidate-note'));
    nodesToRender.push(lexiqueSection, backupDetails, footer);
    body.replaceChildren(...nodesToRender);
  }

  function loadDailyBatch(storage = globalThis.localStorage, date = new Date()) {
    const today = localTodayStr(date);
    try {
      const raw = storage?.getItem(DAILY_LIST_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.date !== today) return null;
      const bookId = typeof parsed?.bookId === 'string' && parsed.bookId ? parsed.bookId : 'A1';
      const keys = Array.isArray(parsed?.keys)
        ? [...new Set(parsed.keys.filter((k) => typeof k === 'string' && k))]
        : [];
      return { date: today, bookId, keys };
    } catch (_) {
      return null;
    }
  }

  function saveDailyBatch(storage = globalThis.localStorage, batch = {}, date = new Date()) {
    const today = localTodayStr(date);
    const clean = {
      date: today,
      bookId: typeof batch?.bookId === 'string' && batch.bookId ? batch.bookId : 'A1',
      keys: Array.isArray(batch?.keys)
        ? [...new Set(batch.keys.filter((k) => typeof k === 'string' && k))]
        : [],
    };
    try {
      storage?.setItem(DAILY_LIST_KEY, JSON.stringify(clean));
    } catch (_) {
      // Ignore storage quota / private-mode errors
    }
    return clean;
  }

  function isKeyDone(key) {
    if (!key) return false;
    if (traceStore?.getTrace?.(key)?.state === 'core') return true;
    if (refreshDeckPrefs().activeBookId === 'curated-15') return false;
    const mastery = store.get(key)?.mastery;
    return mastery === 'known' || mastery === 'ignored';
  }

  function buildDailyBatchEntries() {
    const prefs = refreshDeckPrefs();
    const deck = getActiveDeck();
    if (!deck) {
      return {
        prefs,
        deck: null,
        items: [],
        done: 0,
        total: prefs.dailyNewLimit,
        bookProgress: { done: 0, total: 0 },
        deckEntries: [],
      };
    }
    const deckEntries = [];
    const entryByKey = new Map();
    for (const unit of deck.units || []) {
      for (const w of unit.words || []) {
        const node = resolveEntryNode(w);
        const key = node ? studyKey(node) : null;
        if (!key) continue;
        const item = { entry: w, node, key, unit };
        deckEntries.push(item);
        if (!entryByKey.has(key)) entryByKey.set(key, item);
      }
    }

    let batch = loadDailyBatch(localStorage);
    if (!batch || batch.bookId !== prefs.activeBookId) {
      const keys = deckEntries
        .filter((it) => !isKeyDone(it.key))
        .slice(0, prefs.dailyNewLimit)
        .map((it) => it.key);
      batch = saveDailyBatch(localStorage, { bookId: prefs.activeBookId, keys });
      dailyListState.exhausted = false;
    } else if (batch.keys.length < prefs.dailyNewLimit) {
      const existing = new Set(batch.keys);
      const extra = deckEntries
        .filter((it) => !isKeyDone(it.key) && !existing.has(it.key))
        .slice(0, prefs.dailyNewLimit - batch.keys.length)
        .map((it) => it.key);
      if (extra.length) {
        batch = saveDailyBatch(localStorage, { bookId: prefs.activeBookId, keys: [...batch.keys, ...extra] });
      }
    } else if (batch.keys.length > prefs.dailyNewLimit) {
      batch = saveDailyBatch(localStorage, {
        bookId: prefs.activeBookId,
        keys: batch.keys.slice(0, prefs.dailyNewLimit),
      });
    }

    const items = batch.keys
      .map((key) => entryByKey.get(key))
      .filter(Boolean)
      .map((it) => ({ ...it, done: isKeyDone(it.key) }));

    const done = items.filter((it) => it.done).length;
    return {
      prefs,
      deck,
      items,
      done,
      total: items.length,
      bookProgress: deckProgress(deck),
      deckEntries,
    };
  }

  function updateDailyBadge(done, total) {
    if (dailyBadgeEl) {
      dailyBadgeEl.textContent = `${done}/${total}`;
    }
    if (dailyOpenBtn) {
      dailyOpenBtn.setAttribute('aria-expanded', String(dailyListState.open));
    }
  }

  function resolveSelectedDailyItem(items) {
    if (!items.length) return null;
    if (dailyListState.selectedKey) {
      const bySelectedKey = items.find((it) => it.key === dailyListState.selectedKey);
      if (bySelectedKey) return bySelectedKey;
    }
    const currentFocused = selected?.();
    if (currentFocused) {
      const fk = studyKey(currentFocused);
      const byFocus = items.find((it) => it.key === fk);
      if (byFocus) return byFocus;
    }
    return items.find((it) => !it.done) || items[0];
  }

  function renderDailyNav() {
    if (!dailyNavEl) return;
    if (!dailySession?.active || activeSession) {
      dailyNavEl.classList.add('hidden');
      dailyNavEl.replaceChildren();
      return;
    }
    const t = st().dailyList;
    const { items } = buildDailyBatchEntries();
    if (!items.length) {
      dailyNavEl.classList.add('hidden');
      dailyNavEl.replaceChildren();
      return;
    }
    const idx = Math.max(0, items.findIndex((it) => it.key === dailySession.targetKey));
    const currentItem = items[idx] || items[0];
    const total = items.length;
    const stepText = t.stepOf ? t.stepOf(idx + 1, total) : `${idx + 1}/${total}`;

    const mainRow = document.createElement('div');
    mainRow.className = 'panel-daily-nav-row';

    const stepBadge = document.createElement('span');
    stepBadge.className = 'panel-daily-step';
    stepBadge.textContent = stepText;

    const controls = document.createElement('div');
    controls.className = 'panel-daily-actions';

    const prevBtn = button(t.prevBtn || '← 上一个', goPrevDailyWord, 'word-action panel-daily-btn');
    const nextBtn = button(t.nextBtn || '下一个 →', goNextDailyWord, 'word-action panel-daily-btn');
    const markBtn = button(
      currentItem.done ? (t.alreadyLearned || t.alreadyDone) : (t.markLearned || t.markDone),
      markCurrentDailyWordDone,
      `primary-button panel-daily-done-btn${currentItem.done ? ' is-done' : ''}`,
    );
    controls.append(prevBtn, nextBtn, markBtn);
    mainRow.append(stepBadge, controls);

    const nodesToShow = [mainRow];
    if (dailySession.exploringNode && String(dailySession.exploringNode.id) !== String(currentItem.node.id)) {
      const returnBtn = document.createElement('button');
      returnBtn.type = 'button';
      returnBtn.className = 'panel-daily-return-bar';
      const isLookup = dailySession.exploringSource === 'lookup';
      returnBtn.textContent = isLookup
        ? (t.returnToWordLookup
          ? t.returnToWordLookup(dailySession.exploringNode.word, currentItem.node.word, idx + 1, total)
          : `正在查词「${dailySession.exploringNode.word}」 · 返回今日学习「${currentItem.node.word}」(${idx + 1}/${total}) →`)
        : (t.returnToWord
          ? t.returnToWord(currentItem.node.word, idx + 1, total)
          : `正在查看关联词 · 返回「${currentItem.node.word}」(${idx + 1}/${total}) →`);
      returnBtn.onclick = () => {
        dailySession.exploringNode = null;
        dailySession.exploringSource = null;
        dailySession.harvestOpen = false;
        persistDailySession();
        go(currentItem.node.id);
        renderDailyNav();
      };
      nodesToShow.push(returnBtn);
    }

    dailyNavEl.replaceChildren(...nodesToShow);
    dailyNavEl.classList.remove('hidden');
  }

  function setDailyTarget(item) {
    if (!item) return;
    dailyListState.selectedKey = item.key;
    dailySession = {
      active: true,
      targetKey: item.key,
      targetId: String(item.node.id),
      exploringNode: null,
      exploringSource: null,
      harvestOpen: false,
    };
    persistDailySession();
    go(item.node.id);
    renderDailyList();
    renderDailyNav();
  }

  function markCurrentDailyWordDone() {
    const { items } = buildDailyBatchEntries();
    const target = (dailySession?.targetKey && items.find((it) => it.key === dailySession.targetKey))
      || resolveSelectedDailyItem(items);
    if (!target) return;
    traceStore?.markCore?.(target.key, 'learn');
    const latest = refreshDeckPrefs();
    if (!latest.dailyNewKeys.includes(target.key)) {
      updateDeckPrefs({ dailyNewKeys: [...latest.dailyNewKeys, target.key] });
    }
    sync();
    const updated = buildDailyBatchEntries();
    const idx = updated.items.findIndex((it) => it.key === target.key);
    const after = updated.items.slice(idx + 1).find((it) => !it.done);
    const before = updated.items.slice(0, Math.max(0, idx)).find((it) => !it.done);
    const nextUnmarked = after || before || null;
    if (nextUnmarked) {
      setDailyTarget(nextUnmarked);
    } else {
      if (dailySession) {
        dailySession.harvestOpen = true;
        dailySession.exploringNode = null;
        dailySession.exploringSource = null;
        persistDailySession();
      }
      renderDailyList();
      renderDailyNav();
      onDailyNavChange?.({ harvestOpen: true });
    }
  }

  function goPrevDailyWord() {
    const { items } = buildDailyBatchEntries();
    if (!items.length) return;
    const current = (dailySession?.targetKey && items.find((it) => it.key === dailySession.targetKey))
      || resolveSelectedDailyItem(items);
    const idx = current ? items.findIndex((it) => it.key === current.key) : 0;
    const prevItem = items[(idx - 1 + items.length) % items.length];
    if (!prevItem) return;
    setDailyTarget(prevItem);
  }

  function goNextDailyWord() {
    const { items } = buildDailyBatchEntries();
    if (!items.length) return;
    const current = (dailySession?.targetKey && items.find((it) => it.key === dailySession.targetKey))
      || resolveSelectedDailyItem(items);
    const idx = current ? items.findIndex((it) => it.key === current.key) : -1;
    const nextItem = items[(idx + 1) % items.length];
    if (!nextItem) return;
    setDailyTarget(nextItem);
  }

  function loadNextDailyBatch() {
    const { prefs, items, deckEntries } = buildDailyBatchEntries();
    const currentKeys = new Set(items.map((it) => it.key));
    const nextBatch = deckEntries
      .filter((it) => !isKeyDone(it.key) && !currentKeys.has(it.key))
      .slice(0, prefs.dailyNewLimit);
    if (!nextBatch.length) {
      dailyListState.exhausted = true;
      renderDailyList();
      return;
    }
    dailyListState.exhausted = false;
    saveDailyBatch(localStorage, {
      bookId: prefs.activeBookId,
      keys: nextBatch.map((it) => it.key),
    });
    dailyListState.selectedKey = nextBatch[0].key;
    go(nextBatch[0].node.id);
    renderDailyList();
  }

  function renderDailyList() {
    const t = st().dailyList;
    const prefs = refreshDeckPrefs();
    if (!decksData) {
      const cached = loadDailyBatch(localStorage);
      const cachedTotal = cached?.keys?.length || prefs.dailyNewLimit;
      const cachedDone = cached ? cached.keys.filter((k) => isKeyDone(k)).length : 0;
      updateDailyBadge(cachedDone, cachedTotal);
    }
    if (!dailyListEl) return;
    if (!dailyListState.open) {
      dailyListEl.classList.add('hidden');
      dailyListEl.classList.remove('is-collapsed');
      return;
    }
    dailyListEl.classList.remove('hidden');

    const data = decksData ? buildDailyBatchEntries() : null;
    const done = data ? data.done : 0;
    const total = data ? data.total : prefs.dailyNewLimit;
    if (data) updateDailyBadge(done, total);

    if (dailyListState.collapsed) {
      dailyListEl.classList.add('is-collapsed');
      const pillBtn = document.createElement('button');
      pillBtn.type = 'button';
      pillBtn.className = 'daily-list-pill-btn';
      pillBtn.setAttribute('aria-label', t.expandAria);
      const pillText = t.pillLabel ? t.pillLabel(done, total) : `${t.title} · ${done}/${total}`;
      pillBtn.textContent = `${pillText}  ${t.listBtn || '▾'}`;
      pillBtn.onclick = () => {
        dailyListState.collapsed = false;
        renderDailyList();
      };
      const closePill = button('×', () => {
        dailyListState.open = false;
        dailyListState.collapsed = false;
        dailySession = null;
        renderDailyList();
        renderDailyNav();
        updateDailyBadge(done, total);
      }, 'daily-list-icon-btn');
      closePill.setAttribute('aria-label', t.closeAria);
      dailyListEl.replaceChildren(pillBtn, closePill);
      return;
    }

    dailyListEl.classList.remove('is-collapsed');

    const header = document.createElement('div');
    header.className = 'daily-list-head';
    const titleEl = document.createElement('strong');
    titleEl.className = 'daily-list-title';
    titleEl.textContent = `${t.title} · ${done}/${total}`;
    const headActions = document.createElement('div');
    headActions.className = 'daily-list-head-actions';
    const collapseBtn = button('−', () => {
      dailyListState.collapsed = true;
      renderDailyList();
    }, 'daily-list-icon-btn');
    collapseBtn.title = t.collapseBtn;
    collapseBtn.setAttribute('aria-label', t.collapseAria);
    const closeBtnCard = button('×', () => {
      dailyListState.open = false;
      renderDailyList();
      updateDailyBadge(done, total);
    }, 'daily-list-icon-btn');
    closeBtnCard.setAttribute('aria-label', t.closeAria);
    headActions.append(collapseBtn, closeBtnCard);
    header.append(titleEl, headActions);

    const settingsRow = document.createElement('div');
    settingsRow.className = 'daily-list-controls';

    const bookSelect = document.createElement('select');
    bookSelect.className = 'daily-list-select';
    bookSelect.setAttribute('aria-label', t.bookAria);
    for (const id of DECK_BOOK_IDS) {
      const label = id === 'curated-15' ? (t.curatedBookLabel || '15 词精选体验') : (id === 'C1-C2' ? 'C1–C2' : id);
      bookSelect.add(new Option(label, id));
    }
    bookSelect.value = prefs.activeBookId;
    bookSelect.onchange = () => {
      updateDeckPrefs({ activeBookId: bookSelect.value });
      dailyListState.selectedKey = null;
      dailyListState.exhausted = false;
      renderDailyList();
    };

    const limitSelect = document.createElement('select');
    limitSelect.className = 'daily-list-select';
    limitSelect.setAttribute('aria-label', t.limitAria);
    for (const count of DAILY_LIMIT_OPTIONS) {
      limitSelect.add(new Option(String(count), String(count)));
    }
    limitSelect.value = String(prefs.dailyNewLimit);
    limitSelect.onchange = () => {
      updateDeckPrefs({ dailyNewLimit: Number(limitSelect.value) });
      renderDailyList();
    };

    const progNote = document.createElement('span');
    progNote.className = 'daily-list-progress';
    progNote.textContent = data
      ? t.bookProgress(prefs.activeBookId === 'C1-C2' ? 'C1–C2' : prefs.activeBookId, data.bookProgress.done, data.bookProgress.total)
      : '';

    settingsRow.append(bookSelect, limitSelect, progNote);

    if (!decksData) {
      const msg = paragraph(decksLoadError ? t.unavailable : t.loading, 'candidate-note daily-list-empty');
      dailyListEl.replaceChildren(header, settingsRow, msg);
      return;
    }

    const items = data.items;
    const selectedItem = resolveSelectedDailyItem(items);
    if (selectedItem && !dailyListState.selectedKey) {
      dailyListState.selectedKey = selectedItem.key;
    }

    const listEl = document.createElement('ol');
    listEl.className = 'daily-list-items';
    const isZh = ui().lang === 'zh';
    items.forEach((item, index) => {
      const li = document.createElement('li');
      const isSelected = selectedItem?.key === item.key;
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = `daily-list-item${isSelected ? ' is-active' : ''}${item.done ? ' is-done' : ''}`;
      itemBtn.dataset.dailyKey = item.key;

      const numSpan = document.createElement('span');
      numSpan.className = 'daily-list-num';
      numSpan.textContent = `${index + 1}.`;

      const wordSpan = document.createElement('span');
      wordSpan.className = 'daily-list-word';
      wordSpan.lang = 'fr';
      wordSpan.textContent = item.node.word;

      const glossSpan = document.createElement('span');
      glossSpan.className = 'daily-list-gloss';
      glossSpan.textContent = isZh
        ? (item.entry.gloss || gloss(item.node) || posText(item.entry.pos))
        : posText(item.entry.pos);

      const checkSpan = document.createElement('span');
      checkSpan.className = 'daily-list-check';
      checkSpan.setAttribute('aria-hidden', 'true');
      checkSpan.textContent = item.done ? '✓' : '';

      itemBtn.append(numSpan, wordSpan, glossSpan, checkSpan);
      itemBtn.onclick = () => {
        dailyListState.collapsed = true;
        setDailyTarget(item);
      };
      li.append(itemBtn);
      listEl.append(li);
    });

    const parts = [header, settingsRow];
    if (items.length) {
      parts.push(listEl);
    }

    const allDone = items.length > 0 && done === items.length;
    if (allDone || !items.length) {
      const doneBox = document.createElement('div');
      doneBox.className = 'daily-list-done';
      if (dailyListState.exhausted || !items.length) {
        doneBox.append(paragraph(t.deckExhausted, 'candidate-note'));
      } else {
        const doneTitle = document.createElement('strong');
        doneTitle.textContent = t.allDoneTitle;
        const doneDesc = document.createElement('p');
        doneDesc.className = 'candidate-note';
        doneDesc.textContent = t.allDoneDesc(items.length);
        const anotherBtn = button(t.anotherBatch, loadNextDailyBatch, 'primary-button daily-list-another-btn');
        doneBox.append(doneTitle, doneDesc, anotherBtn);
      }
      parts.push(doneBox);
    }

    if (items.length) {
      const footer = document.createElement('div');
      footer.className = 'daily-list-footer';
      const markBtn = button(
        selectedItem?.done ? t.alreadyDone : t.markDone,
        markCurrentDailyWordDone,
        `primary-button daily-list-mark-btn${selectedItem?.done ? ' is-done' : ''}`,
      );
      const nextBtn = button(t.nextBtn, goNextDailyWord, 'daily-list-next-btn');
      footer.append(markBtn, nextBtn);
      parts.push(footer);
    }

    dailyListEl.replaceChildren(...parts);
  }

  async function startDailySession() {
    const prefs = refreshDeckPrefs();
    if (!prefs.onboarded) {
      clearReturnContext();
      status.textContent = '';
      if (!dialog.open) dialog.showModal();
      showOnboarding();
      return;
    }
    if (!decksData) {
      await loadDecks();
    }
    const { items } = buildDailyBatchEntries();
    const firstTarget = items.find((it) => !it.done) || items[0] || null;
    dailyListState.open = true;
    dailyListState.collapsed = true;
    if (firstTarget) {
      setDailyTarget(firstTarget);
    } else {
      renderDailyList();
    }
  }

  async function openDailyList() {
    return startDailySession();
  }

  function toggleDailyList() {
    if (dailySession?.active && dailyListState.open) {
      dailyListState.collapsed = !dailyListState.collapsed;
      renderDailyList();
      return;
    }
    return startDailySession();
  }

  function syncStudyViewportClass() {
    if (typeof document === 'undefined') return;
    document.querySelector('#viewport')?.classList.toggle('study-active', Boolean(activeSession));
  }

  function endCanvasStudy({ goHome = false } = {}) {
    activeSession = null;
    hudEl?.classList.add('hidden');
    hudEl?.replaceChildren();
    promptEl?.classList.add('hidden');
    promptEl?.replaceChildren();
    dockEl?.classList.add('hidden');
    dockEl?.replaceChildren();
    syncStudyViewportClass();
    if (goHome) home();
    else redraw();
  }

  function enterStudyFocus(session, focusOpts = {}) {
    activeSession = session;
    syncStudyViewportClass();
    const desiredPanel = Boolean(session.panelOpen);
    suppressFocusHook = true;
    try {
      go(session.node.id, { showPanel: desiredPanel, resetTrail: true, ...focusOpts });
    } finally {
      suppressFocusHook = false;
    }
    renderActiveStudySession();
    redraw();
  }

  function markLearnAndAdvance(session, patch, actionLabel) {
    const t = st();
    try {
      store.update(session.key, patch);
      const latest = refreshDeckPrefs();
      const nextKeys = latest.dailyNewKeys.includes(session.key)
        ? latest.dailyNewKeys
        : [...latest.dailyNewKeys, session.key];
      updateDeckPrefs({ dailyNewKeys: nextKeys });
      sync();
      const justHitGoal = nextKeys.length >= latest.dailyNewLimit && !session.ignoreDailyLimit;
      openLearn(null, {
        ignoreDailyLimit: !justHitGoal && session.ignoreDailyLimit,
        statusMessage: t.learnSavedStatus(session.node.word, actionLabel),
      });
    } catch (_) {
      if (activeSession === session) {
        session.statusMessage = t.saveErr;
        renderActiveStudySession();
      }
    }
  }

  function formatClozeVerdictText(verdict, word, tNow) {
    if (!verdict) return '';
    if (verdict.kind === 'empty') return tNow.checkEmpty(word);
    if (verdict.kind === 'exact') return tNow.checkExact(word);
    if (verdict.kind === 'ligature') return (tNow.checkLigature || tNow.checkExact)(verdict.typed, word);
    if (verdict.kind === 'accent_collision') return (tNow.checkAccentCollision || tNow.checkAccent)(verdict.typed, word);
    if (verdict.kind === 'accent') return tNow.checkAccent(verdict.typed, word);
    return tNow.checkWrong(verdict.typed, word);
  }

  async function revealCanvasReview(session, clozeValue = '') {
    if (activeSession !== session || session.revealed || session.revealing) return;
    session.revealing = true;
    const tNow = st();
    session.statusMessage = tNow.loadingSenses;
    renderActiveStudySession();
    try {
      const [details, fsrsApi] = await Promise.all([
        session.details ? Promise.resolve(session.details) : answer(session.node),
        loadScheduler().catch(() => null),
      ]);
      if (activeSession !== session) return;
      session.details = details;
      session.revealed = true;
      session.revealing = false;
      session.statusMessage = '';
      if (session.practiceMode === 'cloze') {
        session.verdict = evaluateClozeInput(clozeValue, session.node, knownLowerWords);
      }
      const now = new Date();
      const saved = record(session.key);
      if (fsrsApi) {
        try {
          const f = fsrsApi.fsrs({ enable_fuzz: false });
          session.previews = f.repeat(saved.card || fsrsApi.createEmptyCard(now), now);
        } catch (_) {
          session.previews = null;
        }
      }
      session.panelOpen = true;
      suppressFocusHook = true;
      try {
        go(session.node.id, { showPanel: true, preserveCenter: true, addTrail: false });
      } finally {
        suppressFocusHook = false;
      }
      renderActiveStudySession();
      redraw();
    } catch (_) {
      if (activeSession !== session) return;
      session.revealing = false;
      session.statusMessage = st().sensesFail;
      renderActiveStudySession();
    }
  }

  async function gradeCanvasSession(session, rating) {
    if (activeSession !== session || session.grading) return;
    session.grading = true;
    renderActiveStudySession();
    try {
      const { createEmptyCard, fsrs } = await loadScheduler();
      if (activeSession !== session) return;
      const t = st();
      const now = new Date();
      const saved = record(session.key);
      const card = fsrs({ enable_fuzz: false }).next(saved.card || createEmptyCard(now), now, rating).card;
      const nextMastery = rating === 1
        ? 'learning'
        : (rating === 4 && (saved.card?.reps || 0) >= 2)
          ? 'known'
          : (saved.mastery === 'new' ? 'learning' : saved.mastery);
      store.update(session.key, { card, mastery: nextMastery });
      store.recordReview(now);
      sync();
      const next = chooseNext();
      if (studyPrefs.autoAdvance && next) {
        openReview(next, session.practiceMode, {
          statusMessage: t.savedPrevNext(session.node.word, formatDate(card.due)),
        });
        return;
      }
      endCanvasStudy();
      if (!dialog.open) dialog.showModal();
      const s = stats();
      const prefs = refreshDeckPrefs();
      status.textContent = next
        ? t.savedPrevNext(session.node.word, formatDate(card.due))
        : t.savedNext(formatDate(card.due));
      const doneActions = document.createElement('div');
      doneActions.className = 'study-actions';
      if (next) {
        doneActions.append(button(t.nextDue, () => openReview(next, session.practiceMode), 'primary-button'));
        body.replaceChildren(
          paragraph(t.moreDue, 'candidate-note'),
          doneActions,
          renderFooter(t),
        );
      } else {
        doneActions.append(button(t.todayLearnMore, () => openLearn(null, { ignoreDailyLimit: true }), 'primary-button'));
        body.replaceChildren(
          paragraph(t.todayAllDoneTitle, 'study-term'),
          paragraph(t.todayAllDoneDesc(prefs.dailyNewKeys.length, s.today), 'candidate-note'),
          doneActions,
          renderFooter(t),
        );
      }
      doneActions.firstElementChild?.focus();
    } catch (_) {
      if (activeSession !== session) return;
      session.grading = false;
      session.statusMessage = st().saveReviewErr;
      renderActiveStudySession();
    }
  }

  function renderHud(session, t) {
    if (!hudEl) return;
    hudEl.classList.remove('hidden');

    const row = document.createElement('div');
    row.className = 'study-hud-row';

    if (session.exploringNode) {
      const notice = document.createElement('span');
      notice.className = 'study-hud-explore-note';
      notice.textContent = t.exploringNotice(session.exploringNode.word);
      const returnBtn = button(t.returnToStudyWord(session.node.word), () => {
        session.exploringNode = null;
        enterStudyFocus(session);
      }, 'primary-button study-hud-return-btn');
      row.append(notice, returnBtn);
      hudEl.replaceChildren(row);
      return;
    }

    const exitBtn = button(t.exitStudy, () => endCanvasStudy({ goHome: true }), 'study-hud-exit-btn');

    const progWrap = document.createElement('div');
    progWrap.className = 'study-hud-progress-wrap';
    const prog = document.createElement('span');
    prog.className = 'study-hud-progress';
    const dueCount = stats().due;
    let pct = 0;
    if (session.type === 'learn') {
      prog.textContent = session.progressText;
      pct = session.progressTotal > 0 ? Math.min(100, Math.round((session.progressCur / session.progressTotal) * 100)) : 0;
    } else {
      prog.textContent = t.reviewRemaining(dueCount);
      const total = Math.max(dueCount, session.reviewTotal || dueCount || 1);
      pct = Math.min(100, Math.max(8, Math.round(((total - dueCount + 1) / total) * 100)));
    }
    const bar = document.createElement('div');
    bar.className = 'study-hud-bar';
    const fill = document.createElement('div');
    fill.className = 'study-hud-bar-fill';
    if (fill.style) fill.style.width = `${pct}%`;
    bar.append(fill);
    progWrap.append(prog, bar);

    const settingsBtn = button('⚙', () => {
      if (!dialog.open) dialog.showModal();
      showSettings();
    }, 'study-hud-icon-btn');
    settingsBtn.setAttribute('aria-label', t.settingsAria);
    settingsBtn.title = t.settingsAria;

    row.append(exitBtn, progWrap, settingsBtn);
    hudEl.replaceChildren(row);
  }

  function renderDock(session, t) {
    if (!dockEl) return;
    if (!session || (!session.panelOpen && !session.exploringNode)) {
      dockEl.classList.add('hidden');
      dockEl.replaceChildren();
      return;
    }
    dockEl.classList.remove('hidden');

    if (session.exploringNode) {
      const returnBtn = button(t.dockRoaming(session.node.word), () => {
        session.exploringNode = null;
        enterStudyFocus(session);
      }, 'primary-button study-dock-roam-btn');
      dockEl.replaceChildren(returnBtn);
      return;
    }

    const nodesToShow = [];
    if (session.statusMessage) {
      nodesToShow.push(paragraph(session.statusMessage, 'candidate-note study-dock-status'));
    }

    if (session.type === 'learn') {
      const row = document.createElement('div');
      row.className = 'study-dock-learn-row';
      const btnKnown = button(t.learnBtnKnown, () => markLearnAndAdvance(session, { mastery: 'known', favorite: false }, t.learnBtnKnown), 'word-action');
      const btnLearn = button(t.learnBtnLearn, () => markLearnAndAdvance(session, { mastery: 'learning', favorite: true }, t.learnBtnLearn), 'primary-button');
      const btnIgnore = button(t.learnBtnIgnore, () => markLearnAndAdvance(session, { mastery: 'ignored', favorite: false }, t.learnBtnIgnore), 'study-link-btn study-dock-skip');
      row.append(btnKnown, btnLearn, btnIgnore);
      nodesToShow.push(row);
      dockEl.replaceChildren(...nodesToShow);
      return;
    }

    if (session.type === 'review' && session.revealed) {
      if (session.verdict) {
        nodesToShow.push(paragraph(formatClozeVerdictText(session.verdict, session.node.word, t), 'study-dock-verdict'));
      }
      session.rateButtons = [];
      const ratingsRow = document.createElement('div');
      ratingsRow.className = 'study-dock-ratings';
      const now = new Date();
      for (const [index, label] of t.ratings.entries()) {
        const rating = index + 1;
        const hint = session.previews?.[rating]?.card?.due
          ? ` · ${formatInterval(session.previews[rating].card.due, now, t.interval)}`
          : '';
        const btn = button(`${index + 1}. ${label}${hint}`, () => gradeCanvasSession(session, rating), 'word-action study-dock-rate');
        btn.disabled = Boolean(session.grading);
        session.rateButtons.push(btn);
        ratingsRow.append(btn);
      }
      nodesToShow.push(ratingsRow);
      dockEl.replaceChildren(...nodesToShow);
      return;
    }

    dockEl.classList.add('hidden');
    dockEl.replaceChildren();
  }

  function renderReviewPrompt(session, t, u) {
    if (!promptEl) return;
    if (!session || session.type !== 'review' || session.revealed || session.exploringNode) {
      promptEl.classList.add('hidden');
      promptEl.replaceChildren();
      return;
    }
    promptEl.classList.remove('hidden');

    const speakFeedback = paragraph(session.statusMessage || '', 'candidate-note speech-status study-prompt-status');
    speakFeedback.setAttribute('role', 'status');

    if (session.practiceMode === 'cloze') {
      const hintLine = paragraph(t.clozeHint(gloss(session.node)), 'study-prompt-hint');
      const details = session.details;
      const masked = details?.exampleFr ? maskWordInSentence(details.exampleFr, session.node.word) : null;
      const sentenceLine = paragraph(
        masked || (details?.definitions?.[0] ? t.clozeDefFallback(details.definitions[0]) : t.clozePreparing),
        'candidate-note study-prompt-sentence',
      );
      if (masked) sentenceLine.lang = 'fr';

      const inputRow = document.createElement('div');
      inputRow.className = 'study-prompt-input-row';
      const clozeInput = document.createElement('input');
      clozeInput.type = 'text';
      clozeInput.lang = 'fr';
      clozeInput.autocomplete = 'off';
      clozeInput.spellcheck = false;
      clozeInput.className = 'study-prompt-input';
      clozeInput.placeholder = t.clozePh;

      const revealBtn = button(t.revealCloze, () => revealCanvasReview(session, clozeInput.value), 'primary-button');
      revealBtn.disabled = Boolean(session.revealing);
      clozeInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !revealBtn.disabled) {
          e.preventDefault();
          revealBtn.click();
        }
      });

      const modeBtn = button(t.modeSwitchRecall, () => openReview(session.node, 'recall'), 'study-link-btn');
      inputRow.append(clozeInput, revealBtn, modeBtn);

      const accentBar = document.createElement('div');
      accentBar.className = 'cloze-accents study-prompt-accents';
      for (const ch of ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'ù', 'ô', 'î', 'ï', 'œ']) {
        const keyBtn = document.createElement('button');
        keyBtn.type = 'button';
        keyBtn.className = 'word-action';
        keyBtn.textContent = ch;
        keyBtn.onclick = () => {
          const start = clozeInput.selectionStart ?? clozeInput.value.length;
          const end = clozeInput.selectionEnd ?? start;
          clozeInput.value = `${clozeInput.value.slice(0, start)}${ch}${clozeInput.value.slice(end)}`;
          clozeInput.focus();
          clozeInput.setSelectionRange(start + ch.length, start + ch.length);
        };
        accentBar.append(keyBtn);
      }

      promptEl.replaceChildren(hintLine, sentenceLine, inputRow, accentBar, speakFeedback);
      return;
    }

    const row = document.createElement('div');
    row.className = 'study-prompt-row';
    if (speak) {
      const spkBtn = button(u.speakBtn, () => speak(session.node.word, spkBtn, speakFeedback), 'word-action');
      row.append(spkBtn);
    }
    if (!session.hintShown) {
      const hintBtn = button(t.networkHintBtn, () => {
        session.hintShown = true;
        enterStudyFocus(session, { preserveCenter: true, addTrail: false, resetTrail: false });
      }, 'word-action');
      row.append(hintBtn);
    }
    const revealBtn = button(t.revealRecall, () => revealCanvasReview(session), 'primary-button');
    revealBtn.disabled = Boolean(session.revealing);
    const modeBtn = button(t.modeSwitchCloze, () => openReview(session.node, 'cloze'), 'study-link-btn');
    row.append(revealBtn, modeBtn);
    promptEl.replaceChildren(row, speakFeedback);
  }

  function renderActiveStudySession() {
    if (!hasCanvasUi || !activeSession) {
      hudEl?.classList.add('hidden');
      promptEl?.classList.add('hidden');
      dockEl?.classList.add('hidden');
      syncStudyViewportClass();
      return;
    }
    syncStudyViewportClass();
    const t = st();
    const u = ui();
    renderHud(activeSession, t);
    renderReviewPrompt(activeSession, t, u);
    renderDock(activeSession, t);
  }

  async function openLearn(targetNode = null, options = {}) {
    const t = st();
    const u = ui();
    status.textContent = options?.statusMessage || '';
    if (!hasCanvasUi && !dialog.open) dialog.showModal();
    if (!decksData) {
      if (!hasCanvasUi) body.replaceChildren(paragraph(t.decksLoading, 'candidate-note'));
      await loadDecks();
    }
    const activeDeck = getActiveDeck();
    if (!activeDeck) {
      if (!dialog.open) dialog.showModal();
      showHome();
      return;
    }
    const prefs = refreshDeckPrefs();
    if (!options.ignoreDailyLimit && !targetNode && prefs.dailyNewKeys.length >= prefs.dailyNewLimit) {
      if (hasCanvasUi) endCanvasStudy();
      if (!dialog.open) dialog.showModal();
      mode = 'learn';
      active = null;
      const s = stats();
      const doneActions = document.createElement('div');
      doneActions.className = 'study-actions';
      doneActions.append(button(t.learnContinueMore, () => openLearn(null, { ignoreDailyLimit: true }), s.due > 0 ? 'word-action' : 'primary-button'));
      if (s.due > 0) doneActions.prepend(button(t.learnGoReview(s.due), () => openReview(chooseNext()), 'primary-button'));
      body.replaceChildren(
        paragraph(t.learnDailyDoneTitle, 'study-term'),
        paragraph(t.learnDailyDoneDesc(prefs.dailyNewKeys.length, prefs.dailyNewLimit), 'candidate-note'),
        doneActions,
        renderFooter(t),
      );
      doneActions.firstElementChild?.focus();
      return;
    }

    let target = null;
    if (targetNode) {
      const uIdx = Number.isInteger(options.unitIndex) ? options.unitIndex : 0;
      const unit = activeDeck.units?.[uIdx] || activeDeck.units?.[0];
      const entry = unit?.words?.find((w) => w.id === targetNode.id || (w.word === targetNode.word && w.pos === targetNode.pos)) || null;
      target = {
        deck: activeDeck,
        unit: unit || { title: activeDeck.id, words: [] },
        unitIndex: uIdx,
        wordIndex: Math.max(0, unit?.words?.indexOf(entry) ?? 0),
        totalInUnit: unit?.words?.length || 1,
        entry,
        node: targetNode,
      };
    } else {
      target = findNextUnmarked(activeDeck);
    }

    if (!target) {
      if (hasCanvasUi) endCanvasStudy();
      if (!dialog.open) dialog.showModal();
      mode = 'learn';
      active = null;
      const backRow = document.createElement('div');
      backRow.className = 'study-actions';
      backRow.append(button(t.todayOpenSettings, () => showSettings(), 'primary-button'));
      body.replaceChildren(paragraph(t.learnAllBookDone, 'study-gloss'), backRow, renderFooter(t));
      return;
    }

    const { node, entry, unit, unitIndex, wordIndex, totalInUnit } = target;
    const key = studyKey(node);
    if (!byKey.has(key)) byKey.set(key, node);

    if (hasCanvasUi) {
      if (dialog.open) dialog.close();
      const progressCur = options.ignoreDailyLimit
        ? wordIndex + 1
        : Math.min(prefs.dailyNewLimit, prefs.dailyNewKeys.length + 1);
      const progressTotal = options.ignoreDailyLimit ? totalInUnit : prefs.dailyNewLimit;
      const progressText = t.learnProgress(activeDeck.id, progressCur, progressTotal);
      const canvasSession = {
        type: 'learn',
        key,
        node,
        entry,
        bookId: activeDeck.id,
        unitIndex,
        progressText,
        progressCur,
        progressTotal,
        ignoreDailyLimit: Boolean(options.ignoreDailyLimit),
        statusMessage: options?.statusMessage || '',
        panelOpen: true,
        exploringNode: null,
        details: null,
        rateButtons: [],
      };
      enterStudyFocus(canvasSession);
      answer(node).then((details) => {
        if (activeSession !== canvasSession) return;
        canvasSession.details = details;
      }).catch(() => {});
      return;
    }

    mode = 'learn';
    const session = { key, node, bookId: activeDeck.id, unitIndex, mode: 'learn' };
    active = session;

    const topRow = document.createElement('div');
    topRow.className = 'study-card-top';
    const unitTag = document.createElement('span');
    unitTag.className = 'study-card-progress';
    unitTag.textContent = options.ignoreDailyLimit
      ? t.learnProgress(activeDeck.id, wordIndex + 1, totalInUnit)
      : t.learnProgress(activeDeck.id, Math.min(prefs.dailyNewLimit, prefs.dailyNewKeys.length + 1), prefs.dailyNewLimit);
    const mapBtn = button(t.viewInMapArrow, () => exploreInMap(node, { mode: 'learn', node, bookId: activeDeck.id, unitIndex }));
    topRow.append(unitTag, mapBtn);

    const headerRow = document.createElement('div');
    headerRow.className = 'study-term-row';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'study-learn-head';
    const title = document.createElement('h3');
    title.className = 'study-term';
    title.lang = 'fr';
    title.textContent = node.word;
    const levelBadge = document.createElement('span');
    levelBadge.className = 'study-level-badge';
    levelBadge.textContent = entry?.level || node.level || activeDeck.id;
    titleWrap.append(title, levelBadge);
    headerRow.append(titleWrap);

    const speakFeedback = paragraph('', 'candidate-note speech-status');
    speakFeedback.setAttribute('role', 'status');
    if (speak) {
      const speakBtn = button(u.speakBtn, () => speak(node.word, speakBtn, speakFeedback));
      headerRow.append(speakBtn);
    }

    const metaRow = document.createElement('div');
    metaRow.className = 'study-learn-meta';
    metaRow.textContent = posText(node.pos);

    const answerBox = document.createElement('div');
    answerBox.className = 'study-answer';
    const initialGloss = ui().lang === 'fr' ? (gloss(node) || '') : (entry?.gloss || gloss(node) || '');
    if (initialGloss) {
      answerBox.append(paragraph(initialGloss, 'study-gloss'));
    } else {
      answerBox.append(paragraph(t.loadingSenses, 'candidate-note'));
    }

    const relatedNodes = (neighbors(node.id) || []).filter(Boolean).slice(0, 6);
    const networkDetails = document.createElement('details');
    networkDetails.className = 'study-network-details';
    networkDetails.open = false;
    const networkSummary = document.createElement('summary');
    networkSummary.textContent = t.learnNetworkSummary(relatedNodes.length);
    networkDetails.append(networkSummary);
    if (relatedNodes.length) {
      const networkList = document.createElement('div');
      networkList.className = 'study-network-list';
      for (const rel of relatedNodes) {
        const relLabel = [rel.word, gloss(rel) ? `· ${gloss(rel)}` : ''].filter(Boolean).join(' ');
        const relBtn = button(relLabel, () => exploreInMap(rel, { mode: 'learn', node, bookId: activeDeck.id, unitIndex }), 'word-action');
        relBtn.lang = 'fr';
        networkList.append(relBtn);
      }
      networkDetails.append(networkList);
    } else {
      networkDetails.append(paragraph(t.learnNetworkEmpty, 'candidate-note'));
    }

    const actions = document.createElement('div');
    actions.className = 'study-learn-actions';
    const markAndAdvance = (patch, actionLabel) => {
      try {
        store.update(key, patch);
        const latest = refreshDeckPrefs();
        const nextKeys = latest.dailyNewKeys.includes(key) ? latest.dailyNewKeys : [...latest.dailyNewKeys, key];
        updateDeckPrefs({ dailyNewKeys: nextKeys });
        sync();
        const justHitGoal = nextKeys.length >= latest.dailyNewLimit && !options.ignoreDailyLimit;
        openLearn(null, {
          ignoreDailyLimit: !justHitGoal && options.ignoreDailyLimit,
          statusMessage: t.learnSavedStatus(node.word, actionLabel),
        });
      } catch (_) {
        status.textContent = st().saveErr;
      }
    };

    const btnKnown = button(t.learnBtnKnown, () => markAndAdvance({ mastery: 'known', favorite: false }, t.learnBtnKnown));
    const btnLearn = button(t.learnBtnLearn, () => markAndAdvance({ mastery: 'learning', favorite: true }, t.learnBtnLearn), 'primary-button');
    actions.append(btnKnown, btnLearn);

    const skipRow = document.createElement('div');
    skipRow.className = 'study-skip-row';
    skipRow.append(button(t.learnBtnIgnore, () => markAndAdvance({ mastery: 'ignored', favorite: false }, t.learnBtnIgnore), 'study-link-btn'));

    body.replaceChildren(topRow, headerRow, metaRow, speakFeedback, answerBox, networkDetails, actions, skipRow, renderFooter(t));
    btnLearn.focus();

    answer(node).then((details) => {
      if (active !== session || !answerBox.isConnected) return;
      const metaParts = [posText(node.pos)];
      if (details.ipa) metaParts.push(`/${details.ipa}/`);
      if (details.gender && u.gender?.[details.gender]) metaParts.push(u.gender[details.gender]);
      else if (details.genderLabel) metaParts.push(details.genderLabel);
      metaRow.textContent = metaParts.join(' · ');

      const boxChildren = [];
      const coreGloss = details.gloss || initialGloss;
      if (coreGloss) {
        boxChildren.push(paragraph(coreGloss, 'study-gloss'));
      }
      if (details.definitions?.length) {
        const defs = document.createElement('ul');
        defs.className = 'study-defs';
        for (const text of details.definitions.slice(0, 2)) {
          const li = document.createElement('li');
          li.lang = 'fr';
          li.textContent = text;
          defs.append(li);
        }
        boxChildren.push(defs);
      }
      if (details.exampleFr) {
        const ex = document.createElement('p');
        ex.className = 'learner-example';
        const exLabel = document.createElement('span');
        const exSrc = details.exampleSourceKey === 'learner' ? t.exSourceLearner
          : details.exampleSourceKey === 'wikt' ? t.exSourceWikt
          : details.exampleSource || '';
        exLabel.textContent = t.exLabel(exSrc);
        const exFr = document.createElement('span');
        exFr.lang = 'fr';
        exFr.textContent = details.exampleFr;
        ex.append(exLabel, exFr);
        if (details.exampleZh && ui().lang === 'zh') {
          const exZh = document.createElement('small');
          exZh.textContent = details.exampleZh;
          ex.append(exZh);
        }
        if (speak) {
          const readEx = button(t.readExample, () => speak(details.exampleFr, readEx, speakFeedback));
          readEx.className = 'word-action study-inline-speak';
          ex.append(readEx);
        }
        boxChildren.push(ex);
      }
      if (!boxChildren.length && t.noGloss) {
        boxChildren.push(paragraph(t.noGloss, 'candidate-note'));
      }
      answerBox.replaceChildren(...boxChildren);
    }).catch(() => {});
  }

  async function loadScheduler() {
    if (!schedulerModule) {
      schedulerModule = import('./vendor/ts-fsrs.mjs').catch(error=>{
        schedulerModule=undefined;
        throw error;
      });
    }
    return schedulerModule;
  }

  function openReview(node, practiceMode = 'recall', options = {}) {
    const t = st();
    const u = ui();
    status.textContent = options?.statusMessage || '';
    if (!node || !studyKey(node)) {
      if (hasCanvasUi) endCanvasStudy();
      if (!dialog.open) dialog.showModal();
      showHome();
      return;
    }
    if (hasCanvasUi) {
      if (dialog.open) dialog.close();
      const dueNow = stats().due;
      const canvasSession = {
        type: 'review',
        key: studyKey(node),
        node,
        practiceMode,
        revealed: false,
        revealing: false,
        grading: false,
        hintShown: false,
        panelOpen: false,
        exploringNode: null,
        details: null,
        verdict: null,
        previews: null,
        reviewTotal: activeSession?.type === 'review' ? Math.max(dueNow, activeSession.reviewTotal || dueNow) : dueNow,
        statusMessage: options?.statusMessage || '',
        rateButtons: [],
      };
      enterStudyFocus(canvasSession);
      if (practiceMode === 'cloze') {
        answer(node).then((details) => {
          if (activeSession !== canvasSession) return;
          canvasSession.details = details;
          if (!canvasSession.revealed && !canvasSession.exploringNode) {
            renderActiveStudySession();
          }
        }).catch(() => {});
      }
      return;
    }
    if (!dialog.open) dialog.showModal();
    const session = {key:studyKey(node),node,revealed:false,rateButtons:[],practiceMode};
    active = session;
    mode = 'review';
    const topRow = document.createElement('div');
    topRow.className = 'study-card-top';
    const dueTag = document.createElement('span');
    dueTag.className = 'study-card-progress';
    dueTag.textContent = t.reviewRemaining(stats().due);
    const topActions = document.createElement('div');
    topActions.className = 'study-card-top-actions';
    const mapBtn = button(t.viewInMapArrow, () => exploreInMap(node, { mode: 'review', node, practiceMode, revealed: session.revealed }));
    const modeBtn = button(practiceMode === 'cloze' ? t.modeRecall : t.modeCloze, () => {
      openReview(node, practiceMode === 'cloze' ? 'recall' : 'cloze');
    });
    topActions.append(mapBtn, modeBtn);
    topRow.append(dueTag, topActions);

    const headerRow = document.createElement('div');
    headerRow.className = 'study-term-row';
    const title = document.createElement('h3');
    title.className = 'study-term';
    title.lang = practiceMode === 'cloze' ? u.htmlLang : 'fr';
    title.textContent = practiceMode === 'cloze' ? t.clozeTitle : node.word;
    headerRow.append(title);
    const speakFeedback = paragraph('','candidate-note speech-status');
    speakFeedback.setAttribute('role','status');
    if (speak && practiceMode !== 'cloze') {
      const speakBtn = button(u.speakBtn, ()=>speak(node.word, speakBtn, speakFeedback));
      headerRow.append(speakBtn);
    }

    const promptSlot = document.createElement('div');
    const prompt = paragraph(
      practiceMode === 'cloze'
        ? t.clozePrompt(posText(node.pos))
        : t.recallPrompt(posText(node.pos), Boolean(node.personal)),
      'candidate-note'
    );
    promptSlot.append(prompt);

    let clozeInput = null;
    if (practiceMode === 'cloze') {
      const hintLine = paragraph(t.clozeHint(gloss(node)), 'study-gloss');
      const sentenceLine = paragraph(t.clozePreparing, 'candidate-note');
      clozeInput = document.createElement('input');
      clozeInput.type = 'text';
      clozeInput.lang = 'fr';
      clozeInput.autocomplete = 'off';
      clozeInput.spellcheck = false;
      clozeInput.className = 'study-filter';
      clozeInput.placeholder = t.clozePh;
      const accentBar = document.createElement('div');
      accentBar.className = 'cloze-accents';
      for (const ch of ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'ù', 'ô', 'î', 'ï', 'œ']) {
        const keyBtn = document.createElement('button');
        keyBtn.type = 'button';
        keyBtn.className = 'cloze-accent-btn';
        keyBtn.textContent = ch;
        keyBtn.setAttribute('aria-label', ch);
        keyBtn.onclick = () => {
          if (clozeInput.disabled) return;
          const start = clozeInput.selectionStart ?? clozeInput.value.length;
          const end = clozeInput.selectionEnd ?? clozeInput.value.length;
          clozeInput.value = `${clozeInput.value.slice(0, start)}${ch}${clozeInput.value.slice(end)}`;
          clozeInput.focus();
          clozeInput.setSelectionRange(start + ch.length, start + ch.length);
        };
        accentBar.append(keyBtn);
      }
      promptSlot.append(hintLine, sentenceLine, clozeInput, accentBar);
      answer(node).then((details) => {
        if (active !== session || !sentenceLine.isConnected) return;
        const masked = details.exampleFr ? maskWordInSentence(details.exampleFr, node.word) : null;
        if (masked) {
          sentenceLine.lang = 'fr';
          sentenceLine.textContent = masked;
          if (!gloss(node) && details.definitions?.[0]) {
            const defHint = paragraph(t.clozeDefFallback(details.definitions[0]), 'candidate-note');
            defHint.lang = 'fr';
            sentenceLine.after(defHint);
          }
        } else {
          sentenceLine.textContent = details.definitions?.[0] ? t.clozeDefFallback(details.definitions[0]) : t.clozeNoSentence;
        }
      }).catch(() => {});
    }

    const reveal = button(practiceMode === 'cloze' ? t.revealCloze : t.revealRecall, async ()=>{
      const tNow = st();
      reveal.disabled = true;
      status.textContent = tNow.loadingSenses;
      try {
        const [details, fsrsApi] = await Promise.all([
          answer(node),
          loadScheduler().catch(() => null),
        ]);
        if (active !== session || !dialog.open) return;
        session.revealed = true;
        status.textContent = '';
        const box = document.createElement('div');
        box.className = 'study-answer';

        if (practiceMode === 'cloze' && clozeInput) {
          const verdict = evaluateClozeInput(clozeInput.value, node, knownLowerWords);
          const check = document.createElement('p');
          if (verdict.kind === 'empty') {
            check.textContent = tNow.checkEmpty(node.word);
          } else if (verdict.kind === 'exact') {
            check.textContent = tNow.checkExact(node.word);
          } else if (verdict.kind === 'ligature') {
            check.textContent = (tNow.checkLigature || tNow.checkExact)(verdict.typed, node.word);
          } else if (verdict.kind === 'accent_collision') {
            check.textContent = (tNow.checkAccentCollision || tNow.checkAccent)(verdict.typed, node.word);
          } else if (verdict.kind === 'accent') {
            check.textContent = tNow.checkAccent(verdict.typed, node.word);
          } else {
            check.textContent = tNow.checkWrong(verdict.typed, node.word);
          }
          check.className = 'study-gloss';
          box.append(check);
          clozeInput.disabled = true;
        }

        const resolvedGloss = details.gloss || gloss(node) || '';
        if (resolvedGloss || details.gender || (!details.definitions?.length && tNow.noGloss)) {
          if (details.gloss && details.glossLabel) box.append(paragraph(details.glossLabel, 'candidate-note'));
          const genderLabel = details.gender && u.gender?.[details.gender] ? `${u.gender[details.gender]} · ` : '';
          const meaningText = resolvedGloss || (!details.definitions?.length ? (tNow.noGloss || '') : '');
          if (genderLabel || meaningText) {
            box.append(paragraph(`${genderLabel}${meaningText}`, 'study-gloss'));
          }
        }

        if (details.definitions?.length) {
          const definitions = document.createElement('ul');
          definitions.className = 'study-defs';
          for (const text of details.definitions.slice(0, 3)) {
            const li = document.createElement('li');
            li.lang = 'fr';
            li.textContent = text;
            definitions.append(li);
          }
          box.append(definitions);
        }

        if (details.exampleFr) {
          const ex = document.createElement('p');
          ex.className = 'learner-example';
          const exLabel = document.createElement('span');
          const exSrc = details.exampleSourceKey === 'learner' ? tNow.exSourceLearner
            : details.exampleSourceKey === 'wikt' ? tNow.exSourceWikt
            : details.exampleSource || '';
          exLabel.textContent = tNow.exLabel(exSrc);
          const exFr = document.createElement('span');
          exFr.lang = 'fr';
          exFr.textContent = details.exampleFr;
          ex.append(exLabel, exFr);
          if (details.exampleZh && ui().lang === 'zh') {
            const exZh = document.createElement('small');
            exZh.textContent = details.exampleZh;
            ex.append(exZh);
          }
          if (speak) {
            const readEx = button(tNow.readExample, () => speak(details.exampleFr, readEx, speakFeedback));
            readEx.className = 'word-action study-inline-speak';
            ex.append(readEx);
          }
          box.append(ex);
        }

        const noteText = details.note || (getNote ? getNote(node) : '');
        if (noteText) {
          box.append(paragraph(tNow.myNotePrefix(noteText), 'word-note'));
        }

        const now = new Date();
        const saved = record(session.key);
        let previews = null;
        if (fsrsApi) {
          try {
            const f = fsrsApi.fsrs({enable_fuzz:false});
            previews = f.repeat(saved.card || fsrsApi.createEmptyCard(now), now);
          } catch (_) {
            previews = null;
          }
        }

        const actions = document.createElement('div');
        actions.className = 'study-actions study-ratings';
        const ratings = tNow.ratings;
        session.rateButtons = [];
        for (const [index,label] of ratings.entries()) {
          const rating = index + 1;
          const hint = previews?.[rating]?.card?.due ? ` · ${formatInterval(previews[rating].card.due, now, tNow.interval)}` : '';
          const btn = button(`${index + 1}. ${label}${hint}`,()=>grade(session,rating,actions));
          session.rateButtons.push(btn);
          actions.append(btn);
        }
        reveal.replaceWith(box,actions);
        actions.firstElementChild.focus();
      } catch (_) {
        if (active !== session) return;
        status.textContent = st().sensesFail;
        reveal.disabled = false;
      }
    }, 'primary-button');

    if (clozeInput) {
      clozeInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !reveal.disabled) {
          event.preventDefault();
          reveal.click();
        }
      });
    }

    body.replaceChildren(topRow,headerRow,speakFeedback,promptSlot,reveal,renderFooter(t));
    (clozeInput || reveal).focus();
  }

  async function grade(session,rating,actions) {
    if (active !== session) return;
    for (const el of actions.children) el.disabled = true;
    try {
      const {createEmptyCard,fsrs} = await loadScheduler();
      if (active !== session || !dialog.open) return;
      const t = st();
      const now = new Date();
      const saved = record(session.key);
      const card = fsrs({enable_fuzz:false}).next(saved.card || createEmptyCard(now),now,rating).card;
      const nextMastery = rating === 1
        ? 'learning'
        : (rating === 4 && (saved.card?.reps || 0) >= 2)
          ? 'known'
          : (saved.mastery === 'new' ? 'learning' : saved.mastery);
      store.update(session.key,{card,mastery:nextMastery});
      store.recordReview(now);
      sync();
      const next = chooseNext();
      if (studyPrefs.autoAdvance && next) {
        openReview(next, session.practiceMode, {
          statusMessage: t.savedPrevNext(session.node.word, formatDate(card.due)),
        });
        return;
      }
      status.textContent = t.savedNext(formatDate(card.due));
      const doneActions = document.createElement('div');
      doneActions.className = 'study-actions';
      if (next) {
        const nextBtn = button(t.nextDue,()=>openReview(next, session.practiceMode),'primary-button');
        doneActions.append(nextBtn);
      }
      doneActions.append(button(t.todayOpenSettings, () => { status.textContent = ''; showSettings(); }));
      body.replaceChildren(
        paragraph(session.node.word,'study-term'),
        next ? paragraph(t.moreDue,'candidate-note') : paragraph(t.allDone,'candidate-note'),
        doneActions,
        renderFooter(t),
      );
      doneActions.firstElementChild?.focus();
      active = null;
    } catch (_) {
      status.textContent = st().saveReviewErr;
      for (const el of actions.children) el.disabled = false;
    }
  }

  function buildBackupElements(t) {
    const file = document.createElement('input');
    file.type='file'; file.accept='.json,application/json';
    file.className = 'sr-only-file';
    file.setAttribute('aria-label', t.backupAria);
    const picker = document.createElement('label');
    picker.className = 'backup-file-picker';
    const pickerBtn = document.createElement('span');
    pickerBtn.className = 'word-action backup-file-trigger';
    pickerBtn.textContent = t.backupPickBtn;
    const pickerName = document.createElement('span');
    pickerName.className = 'candidate-note backup-file-name';
    pickerName.textContent = t.backupNoFile;
    picker.append(file, pickerBtn, pickerName);
    const mergeBtn = button(t.backupMergeBtn,()=>{});
    const restore = button(t.backupRestoreBtn,()=>{});
    mergeBtn.disabled = true;
    restore.disabled = true;
    let pendingJson = '';
    file.onchange = async ()=>{
      const tNow = st();
      mergeBtn.disabled = true;
      restore.disabled = true;
      const selectedFile = file.files[0];
      if (!selectedFile) {
        pickerName.textContent = tNow.backupNoFile;
        return;
      }
      pickerName.textContent = tNow.backupPicked(selectedFile.name);
      try {
        if (selectedFile.size > 8_000_000) throw new Error('size');
        const json = await selectedFile.text();
        if (file.files[0] !== selectedFile || (mode !== 'backup' && mode !== 'settings' && mode !== 'home')) return;
        const preview = store.prepareBackup(json);
        pendingJson = json;
        status.textContent = tNow.backupValid(preview.records.size, preview.personal.nodes.length, preview.personal.edges.length);
        mergeBtn.disabled = false;
        restore.disabled = false;
      } catch (_) { status.textContent = tNow.backupInvalid; }
    };
    mergeBtn.onclick = ()=>{
      const tNow = st();
      if (!pendingJson) return;
      try {
        const res = store.mergeBackup(pendingJson);
        restorePersonal();
        sync();
        mergeBtn.disabled = true;
        restore.disabled = true;
        file.value = '';
        pickerName.textContent = tNow.backupNoFile;
        const msg = tNow.backupMerged(res);
        if (mode === 'settings') showSettings({ backupOpen: true, statusText: msg });
        else if (mode === 'home') showHome({ backupOpen: true, statusText: msg });
        else status.textContent = msg;
      } catch (_) { status.textContent = tNow.backupMergeErr; }
    };
    restore.onclick = ()=>{
      const tNow = st();
      if (!pendingJson) return;
      if (!archived) {
        status.textContent = tNow.backupNeedExport;
        return;
      }
      try {
        store.restoreBackup(pendingJson);
        restorePersonal();
        sync();
        mergeBtn.disabled = true;
        restore.disabled = true;
        file.value = '';
        pickerName.textContent = tNow.backupNoFile;
        archived = false;
        const msg = tNow.backupRestored;
        if (mode === 'settings') showSettings({ backupOpen: true, statusText: msg });
        else if (mode === 'home') showHome({ backupOpen: true, statusText: msg });
        else status.textContent = msg;
      } catch (_) { status.textContent = tNow.backupRestoreErr; }
    };
    const download = button(t.backupExportBtn,()=>{
      const tNow = st();
      try {
        const href=URL.createObjectURL(new Blob([store.exportBackup()],{type:'application/json'}));
        const anchor=document.createElement('a');
        anchor.href=href; anchor.download='wordcloud-backup-'+new Date().toISOString().slice(0,10)+'.json';
        anchor.click();
        setTimeout(()=>URL.revokeObjectURL(href),3000);
        archived = true;
        status.textContent = tNow.backupExported;
      } catch (_) { status.textContent = tNow.backupExportErr; }
    }, 'primary-button');
    const actions = document.createElement('div');
    actions.className = 'study-actions';
    actions.append(download, mergeBtn, restore);

    const gistCfg = loadGistConfig(localStorage);
    const gistBox = document.createElement('section');
    gistBox.className = 'backup-gist-box';
    const gistTitle = document.createElement('h3');
    gistTitle.textContent = t.gistHeading;
    const gistIntro = paragraph(t.gistIntro, 'candidate-note');

    const fields = document.createElement('div');
    fields.className = 'backup-gist-fields';

    const tokenLabel = document.createElement('label');
    tokenLabel.className = 'backup-gist-field';
    const tokenSpan = document.createElement('span');
    tokenSpan.textContent = t.gistTokenLabel;
    const tokenInput = document.createElement('input');
    tokenInput.type = 'password';
    tokenInput.autocomplete = 'off';
    tokenInput.spellcheck = false;
    tokenInput.placeholder = t.gistTokenPh;
    tokenInput.value = gistSessionOnly ? (sessionGistToken || gistCfg.token) : (gistCfg.token || sessionGistToken);
    tokenLabel.append(tokenSpan, tokenInput);

    const idLabel = document.createElement('label');
    idLabel.className = 'backup-gist-field';
    const idSpan = document.createElement('span');
    idSpan.textContent = t.gistIdLabel;
    const idInput = document.createElement('input');
    idInput.type = 'text';
    idInput.autocomplete = 'off';
    idInput.spellcheck = false;
    idInput.placeholder = t.gistIdPh;
    idInput.value = gistCfg.gistId;
    idLabel.append(idSpan, idInput);

    fields.append(tokenLabel, idLabel);

    const sessionOnlyLabel = document.createElement('label');
    sessionOnlyLabel.className = 'backup-gist-session-toggle';
    const sessionOnlyCheckbox = document.createElement('input');
    sessionOnlyCheckbox.type = 'checkbox';
    sessionOnlyCheckbox.checked = gistSessionOnly;
    const sessionOnlySpan = document.createElement('span');
    sessionOnlySpan.textContent = t.gistSessionOnlyLabel;
    sessionOnlyLabel.append(sessionOnlyCheckbox, sessionOnlySpan);
    const sessionOnlyNote = paragraph(t.gistSessionNote, 'candidate-note');

    sessionOnlyCheckbox.onchange = () => {
      gistSessionOnly = sessionOnlyCheckbox.checked;
      writeSessionItem(GIST_SESSION_ONLY_KEY, gistSessionOnly ? '1' : '');
      const currentToken = tokenInput.value.trim();
      if (gistSessionOnly) {
        sessionGistToken = currentToken;
        writeSessionItem(GIST_SESSION_TOKEN_KEY, currentToken);
        const latestCfg = loadGistConfig(localStorage);
        saveGistConfig(localStorage, { ...latestCfg, token: '', persistToken: false });
      } else {
        sessionGistToken = '';
        removeSessionItem(GIST_SESSION_TOKEN_KEY);
      }
    };

    const persistGistConfig = (token, gistIdValue, syncedAt) => {
      const persistToken = !sessionOnlyCheckbox.checked;
      if (persistToken) {
        sessionGistToken = '';
        removeSessionItem(GIST_SESSION_TOKEN_KEY);
      } else {
        sessionGistToken = token;
        writeSessionItem(GIST_SESSION_TOKEN_KEY, token);
        writeSessionItem(GIST_SESSION_ONLY_KEY, '1');
      }
      saveGistConfig(localStorage, { token, gistId: gistIdValue, lastSyncedAt: syncedAt, persistToken });
    };

    const lastSyncedEl = paragraph(
      gistCfg.lastSyncedAt ? t.gistLastSynced(formatDate(gistCfg.lastSyncedAt)) : '',
      'candidate-note',
    );
    if (!gistCfg.lastSyncedAt) lastSyncedEl.classList.add('hidden');

    const gistSyncBtn = button(t.gistSyncBtn, () => {}, 'primary-button');
    const gistPullBtn = button(t.gistPullBtn, () => {});
    const gistClearBtn = button(t.gistClearBtn, () => {});
    const gistActions = document.createElement('div');
    gistActions.className = 'study-actions';
    gistActions.append(gistSyncBtn, gistPullBtn, gistClearBtn);

    const setGistBusy = (busy) => {
      gistSyncBtn.disabled = busy;
      gistPullBtn.disabled = busy;
      gistClearBtn.disabled = busy;
    };
    const handleGistError = (err, tNow) => {
      if (err?.status === 401 || err?.status === 403) status.textContent = tNow.gistAuthErr;
      else if (err?.status === 404) status.textContent = tNow.gistNotFoundErr;
      else status.textContent = tNow.gistErr;
    };

    gistSyncBtn.onclick = async () => {
      const tNow = st();
      const token = tokenInput.value.trim();
      const gistId = idInput.value.trim();
      if (!token) { status.textContent = tNow.gistNeedToken; tokenInput.focus(); return; }
      setGistBusy(true);
      status.textContent = tNow.gistSyncing;
      try {
        const res = await pushGistSync({ token, gistId, store });
        idInput.value = res.gistId;
        persistGistConfig(token, res.gistId, res.syncedAt);
        lastSyncedEl.textContent = tNow.gistLastSynced(formatDate(res.syncedAt));
        lastSyncedEl.classList.remove('hidden');
        if (res.merged) { restorePersonal(); sync(); }
        status.textContent = res.created ? tNow.gistCreated(res.gistId) : tNow.gistSynced(res.merged);
      } catch (err) {
        handleGistError(err, tNow);
      } finally {
        setGistBusy(false);
      }
    };

    gistPullBtn.onclick = async () => {
      const tNow = st();
      const token = tokenInput.value.trim();
      const gistId = idInput.value.trim();
      if (!token) { status.textContent = tNow.gistNeedToken; tokenInput.focus(); return; }
      if (!gistId) { status.textContent = tNow.gistNeedId; idInput.focus(); return; }
      setGistBusy(true);
      status.textContent = tNow.gistSyncing;
      try {
        const res = await pullGistSync({ token, gistId, store });
        persistGistConfig(token, res.gistId, res.syncedAt);
        lastSyncedEl.textContent = tNow.gistLastSynced(formatDate(res.syncedAt));
        lastSyncedEl.classList.remove('hidden');
        restorePersonal();
        sync();
        status.textContent = tNow.gistPulled(res.merged);
      } catch (err) {
        handleGistError(err, tNow);
      } finally {
        setGistBusy(false);
      }
    };

    gistClearBtn.onclick = () => {
      clearGistConfig(localStorage);
      sessionGistToken = '';
      gistSessionOnly = false;
      removeSessionItem(GIST_SESSION_TOKEN_KEY);
      removeSessionItem(GIST_SESSION_ONLY_KEY);
      sessionOnlyCheckbox.checked = false;
      tokenInput.value = '';
      idInput.value = '';
      lastSyncedEl.textContent = '';
      lastSyncedEl.classList.add('hidden');
      status.textContent = st().gistCleared;
    };

    gistBox.append(gistTitle, gistIntro, fields, sessionOnlyLabel, sessionOnlyNote, lastSyncedEl, gistActions);

    return [
      paragraph(t.backupIntro),
      picker,
      actions,
      gistBox,
    ];
  }

  function showBackup() {
    mode = 'backup';
    const t = st();
    status.textContent = '';
    body.replaceChildren(
      button(t.settingsBackBtn, () => showSettings()),
      ...buildBackupElements(t),
    );
  }

  document.addEventListener?.('keydown', (event) => {
    if (dialog.open || !activeSession || activeSession.type !== 'review' || activeSession.exploringNode) return;
    if (event.target?.tagName === 'INPUT' || event.target?.tagName === 'TEXTAREA' || event.target?.tagName === 'SELECT') return;
    if (!activeSession.revealed && activeSession.practiceMode === 'recall' && event.key === ' ') {
      if (event.target?.tagName === 'BUTTON') return;
      event.preventDefault();
      revealCanvasReview(activeSession);
      return;
    }
    if (activeSession.revealed && ['1', '2', '3', '4'].includes(event.key)) {
      const btn = activeSession.rateButtons?.[Number(event.key) - 1];
      if (btn && !btn.disabled) {
        event.preventDefault();
        btn.click();
      }
    }
  });
  dialog.addEventListener('keydown', (event) => {
    if (mode !== 'review' || !active) return;
    if (event.target?.tagName === 'INPUT' || event.target?.tagName === 'TEXTAREA') return;
    if (active.revealed && ['1','2','3','4'].includes(event.key)) {
      const btn = active.rateButtons[Number(event.key) - 1];
      if (btn && !btn.disabled) {
        event.preventDefault();
        btn.click();
      }
    }
  });
  closeBtn?.addEventListener('click', ()=>dialog.close());
  dialog.addEventListener('click', (event)=>{ if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close',()=>{active=null; mode='home'; archived=false; status.textContent='';});
  sync();
  return {
    panelActions,
    syncNodes,
    stats,
    refreshLanguage() {
      renderDailyList();
      renderDailyNav();
      if (activeSession) renderActiveStudySession();
      if (!dialog.open) return;
      if (mode === 'onboarding') showOnboarding();
      else if (mode === 'settings') showSettings();
      else if (mode === 'backup') showBackup();
      else if (mode === 'learn' && active?.node) openLearn(active.node, { ignoreDailyLimit: true, unitIndex: active.unitIndex });
      else if (mode === 'review' && active?.node) openReview(active.node, active.practiceMode);
      else showHome();
    },
    onFocusNodeChange(focusedNode, options = {}) {
      if (!focusedNode) {
        if (dailySession?.active) {
          clearDailySession();
          dailyListState.open = false;
          dailyListState.collapsed = false;
          renderDailyList();
          renderDailyNav();
        }
      } else {
        if (dailyListState.open) {
          const k = studyKey(focusedNode);
          if (k && dailyListState.selectedKey !== k) {
            const { items } = buildDailyBatchEntries();
            if (items.some((it) => it.key === k)) {
              dailyListState.selectedKey = k;
              renderDailyList();
            }
          }
        }
        if (dailySession?.active) {
          dailySession.harvestOpen = false;
          if (String(focusedNode.id) === dailySession.targetId) {
            dailySession.exploringNode = null;
            dailySession.exploringSource = null;
          } else {
            dailySession.exploringNode = focusedNode;
            dailySession.exploringSource = options?.source === 'lookup' ? 'lookup' : 'explore';
            const k = studyKey(focusedNode);
            if (k && options?.source !== 'lookup' && !options?.preserveCenter) {
              traceStore?.markDiscovered?.(k, 'explore');
            }
          }
          persistDailySession();
          renderDailyNav();
        }
      }
      if (suppressFocusHook || !activeSession) return;
      if (!focusedNode) {
        endCanvasStudy();
        return;
      }
      if (String(focusedNode.id) === String(activeSession.node.id)) {
        activeSession.exploringNode = null;
      } else {
        activeSession.exploringNode = focusedNode;
      }
      renderActiveStudySession();
    },
    queueMarks() {
      if (!hasCanvasUi) return null;
      const prefs = refreshDeckPrefs();
      const doneIds = new Set();
      for (const k of prefs.dailyNewKeys || []) {
        const n = byKey.get(k);
        if (n?.id != null) doneIds.add(String(n.id));
      }
      const pendingIds = new Set();
      const deck = getActiveDeck();
      if (deck?.units?.length) {
        const remainingLimit = Math.max(0, prefs.dailyNewLimit - (prefs.dailyNewKeys?.length || 0));
        for (const u of deck.units) {
          for (const w of u.words || []) {
            if (pendingIds.size >= remainingLimit) break;
            if (!isEntryMarked(w)) {
              const n = resolveEntryNode(w);
              if (n?.id != null) pendingIds.add(String(n.id));
            }
          }
          if (pendingIds.size >= remainingLimit) break;
        }
      }
      const currentId = activeSession?.node?.id != null ? String(activeSession.node.id) : null;
      if (!currentId && !doneIds.size && !pendingIds.size) return null;
      return { currentId, doneIds, pendingIds };
    },
    clearReturnContext,
    getSessionState() {
      if (!activeSession) {
        return { active: false, type: null, targetId: null, practiceMode: null, revealed: false, hintShown: false, roaming: false };
      }
      return {
        active: true,
        type: activeSession.type,
        targetId: activeSession.node?.id != null ? String(activeSession.node.id) : null,
        practiceMode: activeSession.practiceMode || null,
        revealed: Boolean(activeSession.revealed),
        hintShown: Boolean(activeSession.hintShown),
        roaming: Boolean(activeSession.exploringNode),
      };
    },
    getRecord(node) { const k = studyKey(node); return k ? record(k) : null; },
    isTracked(node) {
      const k = studyKey(node);
      if (!k) return false;
      const rec = store.get(k);
      return Boolean(rec && (rec.favorite || rec.mastery !== 'new' || rec.card));
    },
    setQuickFavorite(node, fav) {
      const k = studyKey(node);
      if (!k) return null;
      if (!byKey.has(k)) byKey.set(k, node);
      const next = store.update(k, { favorite: fav, mastery: fav && record(k).mastery === 'new' ? 'learning' : record(k).mastery });
      sync();
      return next;
    },
    async open() {
      clearReturnContext();
      status.textContent = '';
      if (!dialog.open) dialog.showModal();
      showHome();
    },
    getDailySessionState() {
      return {
        active: Boolean(dailySession?.active),
        targetId: dailySession?.targetId || null,
        targetKey: dailySession?.targetKey || null,
        roaming: Boolean(dailySession?.exploringNode),
        harvestOpen: Boolean(dailySession?.harvestOpen),
      };
    },
    getDailyHarvestData() {
      const { items } = buildDailyBatchEntries();
      const traceStats = traceStore?.stats?.() || { core: 0, discovered: 0, revisited: 0, total: 0 };
      const highlights = [];
      for (const it of items) {
        const cur = curatedByKey.get(it.key) || it.entry?.curated;
        if (!cur) continue;
        if (cur.pattern?.zh) {
          highlights.push({ word: cur.word, kind: 'pattern', text: `${cur.pattern.badge || ''} · ${cur.pattern.zh}` });
        } else if (cur.pitfall?.tip) {
          highlights.push({ word: cur.word, kind: 'pitfall', text: cur.pitfall.tip });
        } else if (cur.collocations?.[0]) {
          highlights.push({ word: cur.word, kind: 'collocation', text: `${cur.collocations[0].fr}（${cur.collocations[0].zh}）` });
        }
      }
      return {
        batchCount: items.length,
        coreCount: traceStats.core,
        discoveredCount: traceStats.discovered,
        revisitedCount: traceStats.revisited,
        highlights: highlights.slice(0, 6),
      };
    },
    onTracesCleared() {
      if (dailySession) {
        dailySession.harvestOpen = false;
      }
      const prefs = refreshDeckPrefs();
      if (prefs.activeBookId === 'curated-15') {
        updateDeckPrefs({ dailyNewKeys: [] });
      }
      renderDailyList();
      renderDailyNav();
    },
    async restoreDailySession() {
      try {
        const raw = globalThis.localStorage?.getItem(DAILY_SESSION_KEY);
        if (!raw) return false;
        const saved = JSON.parse(raw);
        if (!saved?.active) return false;
        await loadDecks();
        const { items } = buildDailyBatchEntries();
        const targetItem = (saved.targetKey && items.find((it) => it.key === saved.targetKey))
          || resolveSelectedDailyItem(items);
        if (!targetItem) {
          clearDailySession();
          return false;
        }
        dailyListState.selectedKey = targetItem.key;
        const exploring = saved.exploringId ? byId.get(String(saved.exploringId)) : null;
        dailySession = {
          active: true,
          targetKey: targetItem.key,
          targetId: String(targetItem.node.id),
          exploringNode: exploring && String(exploring.id) !== String(targetItem.node.id) ? exploring : null,
          exploringSource: exploring ? (saved.exploringSource === 'lookup' ? 'lookup' : 'explore') : null,
          harvestOpen: Boolean(saved.harvestOpen),
        };
        persistDailySession();
        const focusId = dailySession.exploringNode ? dailySession.exploringNode.id : targetItem.node.id;
        go(focusId);
        renderDailyList();
        renderDailyNav();
        if (dailySession.harvestOpen) onDailyNavChange?.({ harvestOpen: true });
        return true;
      } catch (_) {
        return false;
      }
    },
    exitDailySession() {
      clearDailySession();
      dailyListState.open = false;
      dailyListState.collapsed = false;
      renderDailyList();
      renderDailyNav();
    },
    openDailyList,
    toggleDailyList,
    openLearn,
    openReview,
    mark(id) { return overlay ? mapState.get(id) : undefined; },
  };
}
