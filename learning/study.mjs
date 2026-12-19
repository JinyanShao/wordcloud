import {createStudyStore, studyKey} from './study-store.mjs';
import {clearGistConfig, loadGistConfig, pullGistSync, pushGistSync, saveGistConfig} from './gist-sync.mjs';
import {getMessages} from './i18n.mjs?v=learning-21';

export const STUDY_PREFS_KEY = 'wordcloud.studyPrefs.v1';
const GIST_SESSION_TOKEN_KEY = 'wordcloud.gistSessionToken.v1';
const GIST_SESSION_ONLY_KEY = 'wordcloud.gistSessionOnly.v1';

export function loadStudyPrefs(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STUDY_PREFS_KEY);
    if (!raw) return { autoAdvance: false };
    const parsed = JSON.parse(raw);
    return { autoAdvance: Boolean(parsed?.autoAdvance) };
  } catch (_) {
    return { autoAdvance: false };
  }
}

export function saveStudyPrefs(storage = globalThis.localStorage, prefs = {}) {
  const clean = { autoAdvance: Boolean(prefs?.autoAdvance) };
  try {
    storage?.setItem(STUDY_PREFS_KEY, JSON.stringify(clean));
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
  home,
  redraw,
  gloss,
  answer,
  restorePersonal,
  speak,
  getNote,
  getPersonalSummary,
  onChange,
  getUi,
}) {
  const ui = () => getUi?.() || getMessages('zh');
  const st = () => ui().study;
  const formatDate = (d) => new Intl.DateTimeFormat(ui().locale || 'zh-Hans', {dateStyle:'short',timeStyle:'short'}).format(new Date(d));
  const posText = (pos) => ui().pos?.[pos] || pos;

  const store = createStudyStore(localStorage,{officialIds:new Set(nodes.map(node=>node.id))});
  let byKey = new Map();
  let quality = new Map();
  let knownLowerWords = new Set();
  const dialog = document.querySelector('#study-dialog');
  const body = dialog.querySelector('[data-study-body]');
  const status = dialog.querySelector('[data-study-status]');
  const closeBtn = dialog.querySelector('[data-study-close]');
  let overlay = false;
  let mapState = new Map();
  let active = null;
  let mode = 'home';
  let schedulerModule;
  let archived = false;
  let studyPrefs = loadStudyPrefs(localStorage);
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
    quality = new Map();
    knownLowerWords = new Set();
    for (const node of nextNodes) {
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

  function showHome() {
    mode = 'home';
    active = null;
    const t = st();
    const list = available();
    const s = stats();
    const personalInfo = getPersonalSummary ? getPersonalSummary() : { nodes: [], notes: [] };
    const map = button(overlay ? t.overlayHide : t.overlayShow,()=>{
      overlay = !overlay;
      dialog.close();
      home();
      redraw();
      onChange?.(stats());
    });
    map.setAttribute('aria-pressed',String(overlay));
    const start = button(t.startReview(s.due),()=>openReview(chooseNext()),'primary-button');
    start.disabled = !s.due;
    const tabs = document.createElement('div');
    tabs.className = 'study-actions';
    tabs.append(start,map,button(t.backupBtn,showBackup));
    const prefsRow = document.createElement('div');
    prefsRow.className = 'study-prefs';
    prefsRow.append(createAutoAdvanceToggle(t));

    const summary = metricStrip([
      t.summaryDue(s.due),
      t.summaryLearning(s.learning),
      t.summaryKnown(s.known),
      t.summaryToday(s.today),
    ], 'study-summary study-metric-strip');

    const cefrSummary = metricStrip([
      t.cefrPrefix.trim(),
      ...Object.entries(s.cefr).map(([lv, v]) => `${lv} ${v.touched}/${v.total}`),
    ], 'candidate-note study-metric-strip');

    const children = [summary, cefrSummary, tabs, prefsRow];
    if (overlay) children.push(paragraph(t.overlayNote,'candidate-note'));

    const savedHeading = document.createElement('h3');
    savedHeading.textContent = t.savedHeading(list.length);
    children.push(savedHeading);

    if (list.length > 8) {
      const searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.className = 'study-filter';
      searchInput.placeholder = t.filterPh;
      searchInput.value = filterText;
      searchInput.oninput = () => {
        filterText = searchInput.value.trim().toLocaleLowerCase('fr');
        renderFiltered();
      };
      children.push(searchInput);
    } else {
      filterText = '';
    }

    const listSlot = document.createElement('div');
    const renderFiltered = () => {
      const filtered = filterText
        ? list.filter(([key]) => byKey.get(key).word.toLocaleLowerCase('fr').includes(filterText))
        : list;
      const shown = filtered.slice(0, 24).map(([key,r])=>[byKey.get(key),
        [r.favorite?t.tagFav:'',t.mastery[r.mastery],due(r)?t.tagDue:formatDate(r.card.due)].filter(Boolean).join(' · ')]);
      const frag = document.createDocumentFragment();
      frag.append(wordList(shown, filterText ? t.emptyFiltered : t.emptySaved));
      if (filtered.length > 24) {
        const rest = document.createElement('details');
        rest.className = 'study-more';
        const summaryEl = document.createElement('summary');
        summaryEl.textContent = t.restCount(filtered.length - 24);
        rest.append(summaryEl,wordList(filtered.slice(24).map(([key,r])=>[byKey.get(key),due(r)?t.tagDue:formatDate(r.card.due)]),''));
        frag.append(rest);
      }
      listSlot.replaceChildren(frag);
    };
    renderFiltered();
    children.push(listSlot);

    if (personalInfo.nodes.length || personalInfo.notes.length) {
      const personalHeading = document.createElement('h3');
      personalHeading.textContent = t.personalHeading(personalInfo.nodes.length + personalInfo.notes.length);
      const personalItems = [
        ...personalInfo.nodes.map(n => [n, [t.tagCustom, gloss(n), n.note].filter(Boolean).join(' · ')]),
        ...personalInfo.notes.filter(({node}) => !node.personal).map(({node, note}) => [node, t.notePrefix(note)]),
      ].slice(0, 12);
      children.push(personalHeading, wordList(personalItems, ''));
    }

    const gaps = document.createElement('h3');
    gaps.textContent = t.exploreHeading;
    children.push(gaps, wordList(recommendations(), t.exploreEmpty));
    body.replaceChildren(...children);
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
    if (!dialog.open) dialog.showModal();
    if (!node || !studyKey(node)) {
      showHome();
      return;
    }
    const session = {key:studyKey(node),node,revealed:false,rateButtons:[],practiceMode};
    active = session;
    mode = 'review';
    const topRow = document.createElement('div');
    topRow.className = 'study-actions';
    const backBtn = button(t.backHome,showHome);
    const mapBtn = button(t.viewInMap,()=>goWord(node));
    const modeBtn = button(practiceMode === 'cloze' ? t.modeRecall : t.modeCloze, () => {
      openReview(node, practiceMode === 'cloze' ? 'recall' : 'cloze');
    });
    topRow.append(backBtn, mapBtn, modeBtn, createAutoAdvanceToggle(t));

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

        if (details.gloss || tNow.noGloss || details.gender) {
          if (details.gloss && details.glossLabel) box.append(paragraph(details.glossLabel, 'candidate-note'));
          const genderLabel = details.gender && u.gender?.[details.gender] ? `${u.gender[details.gender]} · ` : '';
          const meaning = paragraph(`${genderLabel}${details.gloss || tNow.noGloss || ''}`, 'study-gloss');
          box.append(meaning);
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

    body.replaceChildren(topRow,headerRow,speakFeedback,promptSlot,reveal);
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
      doneActions.append(button(t.backStudy,()=>{status.textContent='';showHome();}));
      body.replaceChildren(
        paragraph(session.node.word,'study-term'),
        next ? paragraph(t.moreDue,'candidate-note') : paragraph(t.allDone,'candidate-note'),
        doneActions
      );
      doneActions.firstElementChild?.focus();
      active = null;
    } catch (_) {
      status.textContent = st().saveReviewErr;
      for (const el of actions.children) el.disabled = false;
    }
  }

  function showBackup() {
    mode = 'backup';
    const t = st();
    status.textContent = '';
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
        if (file.files[0] !== selectedFile || mode !== 'backup') return;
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
        status.textContent = tNow.backupMerged(res);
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
        status.textContent = tNow.backupRestored;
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

    body.replaceChildren(
      button(t.backStudy,showHome),
      paragraph(t.backupIntro),
      picker,
      actions,
      gistBox
    );
  }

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
      if (!dialog.open) return;
      if (mode === 'backup') showBackup();
      else if (mode === 'review' && active?.node) openReview(active.node, active.practiceMode);
      else showHome();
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
    open() { status.textContent=''; showHome(); dialog.showModal(); },
    openReview,
    mark(id) { return overlay ? mapState.get(id) : undefined; },
  };
}
