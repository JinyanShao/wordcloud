import {createStudyStore, studyKey} from './study-store.mjs';

const masteryNames = {new:'未标记',learning:'学习中',known:'已掌握'};
const dateFormat = new Intl.DateTimeFormat('zh-Hans',{dateStyle:'short',timeStyle:'short'});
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

function normalizeFold(text) {
  return String(text || '')
    .trim()
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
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

function formatInterval(dueDate, now) {
  const mins = Math.max(1, Math.round((new Date(dueDate) - now) / 60000));
  if (mins < 60) return `${mins}分`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}小时`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}天`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}月`;
  return `${Math.round(days / 365)}年`;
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
}) {
  const store = createStudyStore(localStorage,{officialIds:new Set(nodes.map(node=>node.id))});
  let byKey = new Map();
  let quality = new Map();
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
  let filterText = '';

  function syncNodes(nextNodes = nodes) {
    byKey = new Map();
    quality = new Map();
    for (const node of nextNodes) {
      const key = studyKey(node);
      if (!key) continue;
      byKey.set(key, node);
      quality.set(key, Number(Boolean(gloss(node))) + Number(neighbors(node.id).length > 0));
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
      const current = record(key);
      const star = button(current.favorite ? '★ 已收藏' : '☆ 收藏', () => set({favorite:!current.favorite}));
      star.setAttribute('aria-pressed',String(current.favorite));
      const select = document.createElement('select');
      select.className = 'word-action';
      select.setAttribute('aria-label','掌握状态');
      for (const [value,label] of Object.entries(masteryNames)) select.add(new Option(label,value));
      select.value = current.mastery;
      select.onchange = () => set({mastery:select.value});
      const review = button('主动回忆', () => openReview(node));
      container.replaceChildren(star,select,review,feedback);
    };
    const set = patch => {
      try {
        store.update(key,patch);
        feedback.textContent = '';
        sync();
      } catch (_) { feedback.textContent = '保存失败，请检查浏览器存储。'; }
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
      const el = button(`${node.word} · ${node.pos}`,()=>goWord(node),'relation-item study-row');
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
        [hit.has(node.id) ? '来自已探索的派生词族' : '词频与学习资料优先',gloss(node)].filter(Boolean).join(' · ')]);
  }

  function showHome() {
    mode = 'home';
    active = null;
    const list = available();
    const s = stats();
    const personalInfo = getPersonalSummary ? getPersonalSummary() : { nodes: [], notes: [] };
    const map = button(overlay ? '隐藏学习标记' : '在全图显示学习标记',()=>{
      overlay = !overlay;
      dialog.close();
      home();
      redraw();
      onChange?.(stats());
    });
    map.setAttribute('aria-pressed',String(overlay));
    const start = button(`开始到期复习${s.due ? ` (${s.due})` : ''}`,()=>openReview(chooseNext()),'primary-button');
    start.disabled = !s.due;
    const tabs = document.createElement('div');
    tabs.className = 'study-actions';
    tabs.append(start,map,button('备份与恢复',showBackup));

    const summary = paragraph(
      `${s.due} 项待复习 · ${s.learning} 项学习中 · ${s.known} 项已掌握 · 今日已复习 ${s.today} 词`,
      'study-summary'
    );
    const cefrSummary = paragraph(
      `CEFR 覆盖（主词表参考）：${Object.entries(s.cefr).map(([lv, v]) => `${lv} ${v.touched}/${v.total}`).join(' · ')}`,
      'candidate-note'
    );
    const children = [summary, cefrSummary, tabs];
    if (overlay) children.push(paragraph('全图已开启学习标记：蓝色外圈为学习中/收藏，实心蓝点为已掌握。','candidate-note'));

    const savedHeading = document.createElement('h3');
    savedHeading.textContent = `收藏与复习 · ${list.length}`;
    children.push(savedHeading);

    if (list.length > 8) {
      const searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.className = 'study-filter';
      searchInput.placeholder = '筛选已收藏或学习中的词…';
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
        [r.favorite?'已收藏':'',masteryNames[r.mastery],due(r)?'可复习':dateFormat.format(new Date(r.card.due))].filter(Boolean).join(' · ')]);
      const frag = document.createDocumentFragment();
      frag.append(wordList(shown, filterText ? '没有匹配的词条。' : '从词条侧栏收藏一个词，即可开始复习。'));
      if (filtered.length > 24) {
        const rest = document.createElement('details');
        rest.className = 'study-more';
        const summaryEl = document.createElement('summary');
        summaryEl.textContent = `其余 ${filtered.length - 24} 项`;
        rest.append(summaryEl,wordList(filtered.slice(24).map(([key,r])=>[byKey.get(key),due(r)?'可复习':dateFormat.format(new Date(r.card.due))]),''));
        frag.append(rest);
      }
      listSlot.replaceChildren(frag);
    };
    renderFiltered();
    children.push(listSlot);

    if (personalInfo.nodes.length || personalInfo.notes.length) {
      const personalHeading = document.createElement('h3');
      personalHeading.textContent = `我的知识网与笔记 · ${personalInfo.nodes.length + personalInfo.notes.length}`;
      const personalItems = [
        ...personalInfo.nodes.map(n => [n, ['自建词', n.gloss, n.note].filter(Boolean).join(' · ')]),
        ...personalInfo.notes.filter(({node}) => !node.personal).map(({node, note}) => [node, `笔记：${note}`]),
      ].slice(0, 12);
      children.push(personalHeading, wordList(personalItems, ''));
    }

    const gaps = document.createElement('h3');
    gaps.textContent = '值得探索';
    children.push(gaps, wordList(recommendations(),'当前没有建议。'));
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

  function openReview(node, practiceMode = 'recall') {
    status.textContent = '';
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
    const backBtn = button('我的学习',showHome);
    const mapBtn = button('在词网中查看',()=>goWord(node));
    const modeBtn = button(practiceMode === 'cloze' ? '切换：默想回忆' : '切换：语境拼写', () => {
      openReview(node, practiceMode === 'cloze' ? 'recall' : 'cloze');
    });
    topRow.append(backBtn, mapBtn, modeBtn);

    const headerRow = document.createElement('div');
    headerRow.className = 'study-term-row';
    const title = document.createElement('h3');
    title.className = 'study-term';
    title.lang = 'fr';
    title.textContent = practiceMode === 'cloze' ? '语境拼写练习' : node.word;
    headerRow.append(title);
    const speakFeedback = paragraph('','candidate-note speech-status');
    speakFeedback.setAttribute('role','status');
    if (speak && practiceMode !== 'cloze') {
      const speakBtn = button('▷ 发音', ()=>speak(node.word, speakBtn, speakFeedback));
      headerRow.append(speakBtn);
    }

    const promptSlot = document.createElement('div');
    const prompt = paragraph(
      practiceMode === 'cloze'
        ? `${node.pos} · 根据中文与例句语境拼写出法语词。`
        : `${node.pos}${node.personal ? ' · 我的词' : ''} · 先回忆一个你学过的含义，再核对。（快捷键：1-4 评分）`,
      'candidate-note'
    );
    promptSlot.append(prompt);

    let clozeInput = null;
    if (practiceMode === 'cloze') {
      const hintLine = paragraph(`提示：${gloss(node) || '请拼写对应法语词'}`, 'study-gloss');
      const sentenceLine = paragraph('正在准备例句语境…', 'candidate-note');
      clozeInput = document.createElement('input');
      clozeInput.type = 'text';
      clozeInput.lang = 'fr';
      clozeInput.autocomplete = 'off';
      clozeInput.spellcheck = false;
      clozeInput.className = 'study-filter';
      clozeInput.placeholder = '输入法语词（注意重音符号）…';
      promptSlot.append(hintLine, sentenceLine, clozeInput);
      answer(node).then((details) => {
        if (active !== session || !sentenceLine.isConnected) return;
        const masked = details.exampleFr ? maskWordInSentence(details.exampleFr, node.word) : null;
        if (masked) {
          sentenceLine.lang = 'fr';
          sentenceLine.textContent = masked;
        } else {
          sentenceLine.textContent = details.definitions?.[0] ? `法语释义：${details.definitions[0]}` : '暂无可挖空例句，请直接根据中文提示拼写。';
        }
      }).catch(() => {});
    }

    const reveal = button(practiceMode === 'cloze' ? '核对拼写并显示答案' : '显示答案', async ()=>{
      reveal.disabled = true;
      status.textContent = '正在载入义项…';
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
          const typed = clozeInput.value.trim();
          const check = document.createElement('p');
          if (!typed) {
            check.textContent = `参考拼写：${node.word}`;
          } else if (typed.toLocaleLowerCase('fr') === node.word.toLocaleLowerCase('fr')) {
            check.textContent = `✓ 拼写完全正确：${node.word}`;
          } else if (normalizeFold(typed) === normalizeFold(node.word)) {
            check.textContent = `△ 字母正确，注意重音符号：${typed} → ${node.word}`;
          } else {
            check.textContent = `× 你的输入：${typed} · 正确拼写：${node.word}`;
          }
          check.className = 'study-gloss';
          box.append(check);
          clozeInput.disabled = true;
        }

        const meaning = paragraph(details.gloss || '暂无中文提示', 'study-gloss');
        box.append(meaning);

        if (details.definitions?.length) {
          const definitions = document.createElement('ul');
          definitions.className = 'study-defs';
          for (const text of details.definitions.slice(0, 4)) {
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
          exLabel.textContent = details.exampleSource ? `例句 · ${details.exampleSource}` : '例句';
          const exFr = document.createElement('span');
          exFr.lang = 'fr';
          exFr.textContent = details.exampleFr;
          ex.append(exLabel, exFr);
          if (details.exampleZh) {
            const exZh = document.createElement('small');
            exZh.textContent = details.exampleZh;
            ex.append(exZh);
          }
          if (speak) {
            const readEx = button('▷ 朗读例句', () => speak(details.exampleFr, readEx, speakFeedback));
            readEx.className = 'word-action study-inline-speak';
            ex.append(readEx);
          }
          box.append(ex);
        }

        const noteText = details.note || (getNote ? getNote(node) : '');
        if (noteText) {
          box.append(paragraph(`我的笔记：${noteText}`, 'word-note'));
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
        const ratings = ['忘记','吃力','记得','轻松'];
        session.rateButtons = [];
        for (const [index,label] of ratings.entries()) {
          const rating = index + 1;
          const hint = previews?.[rating]?.card?.due ? ` · ${formatInterval(previews[rating].card.due, now)}` : '';
          const btn = button(`${index + 1}. ${label}${hint}`,()=>grade(session,rating,actions));
          session.rateButtons.push(btn);
          actions.append(btn);
        }
        reveal.replaceWith(box,actions);
        actions.firstElementChild.focus();
      } catch (_) {
        if (active !== session) return;
        status.textContent = '义项暂时不可用，可重试或回到词网。';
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
      status.textContent = `已保存 · 下次 ${dateFormat.format(card.due)}`;
      const doneActions = document.createElement('div');
      doneActions.className = 'study-actions';
      if (next) {
        const nextBtn = button('下一个到期词',()=>openReview(next, session.practiceMode),'primary-button');
        doneActions.append(nextBtn);
      }
      doneActions.append(button('返回我的学习',()=>{status.textContent='';showHome();}));
      body.replaceChildren(
        paragraph(session.node.word,'study-term'),
        next ? paragraph(`还有到期词等待复习。`,'candidate-note') : paragraph('当前到期复习已全部完成。','candidate-note'),
        doneActions
      );
      doneActions.firstElementChild?.focus();
      active = null;
    } catch (_) {
      status.textContent = '复习未保存，请重试。';
      for (const el of actions.children) el.disabled = false;
    }
  }

  function showBackup() {
    mode = 'backup';
    status.textContent = '';
    const file = document.createElement('input');
    file.type='file'; file.accept='.json,application/json';
    file.className = 'sr-only-file';
    file.setAttribute('aria-label','选择 Wordcloud 备份');
    const picker = document.createElement('label');
    picker.className = 'backup-file-picker';
    const pickerBtn = document.createElement('span');
    pickerBtn.className = 'word-action backup-file-trigger';
    pickerBtn.textContent = '选择备份文件（.json）';
    const pickerName = document.createElement('span');
    pickerName.className = 'candidate-note backup-file-name';
    pickerName.textContent = '尚未选择文件（选择后自动启用“合并导入”与“恢复此备份”）';
    picker.append(file, pickerBtn, pickerName);
    const mergeBtn = button('合并导入（保留双端进度）',()=>{});
    const restore = button('恢复此备份',()=>{});
    mergeBtn.disabled = true;
    restore.disabled = true;
    let pendingJson = '';
    file.onchange = async ()=>{
      mergeBtn.disabled = true;
      restore.disabled = true;
      const selectedFile = file.files[0];
      if (!selectedFile) {
        pickerName.textContent = '尚未选择文件（选择后自动启用“合并导入”与“恢复此备份”）';
        return;
      }
      pickerName.textContent = `已选择：${selectedFile.name}`;
      try {
        if (selectedFile.size > 8_000_000) throw new Error('size');
        const json = await selectedFile.text();
        if (file.files[0] !== selectedFile || mode !== 'backup') return;
        const preview = store.prepareBackup(json);
        pendingJson = json;
        status.textContent = `备份校验通过：${preview.records.size} 条学习记录、${preview.personal.nodes.length} 个自建词、${preview.personal.edges.length} 条个人连接。可“合并导入”或先导出当前数据再“覆盖恢复”。`;
        mergeBtn.disabled = false;
        restore.disabled = false;
      } catch (_) { status.textContent = '备份无法读取或版本不兼容。'; }
    };
    mergeBtn.onclick = ()=>{
      if (!pendingJson) return;
      try {
        const res = store.mergeBackup(pendingJson);
        restorePersonal();
        sync();
        mergeBtn.disabled = true;
        restore.disabled = true;
        file.value = '';
        pickerName.textContent = '尚未选择文件（选择后自动启用“合并导入”与“恢复此备份”）';
        status.textContent = `已合并：新增 ${res.addedStudy} / 更新 ${res.updatedStudy} 条复习记录，新增 ${res.addedPersonalNodes} 个自建词、${res.addedPersonalEdges} 条连接、${res.addedNotes} 条笔记。`;
      } catch (_) { status.textContent = '合并失败，原有数据已保留。'; }
    };
    restore.onclick = ()=>{
      if (!pendingJson) return;
      if (!archived) {
        status.textContent = '为防误覆盖，请先点击“导出备份”保存当前数据，再确认恢复。';
        return;
      }
      try {
        store.restoreBackup(pendingJson);
        restorePersonal();
        sync();
        mergeBtn.disabled = true;
        restore.disabled = true;
        file.value = '';
        pickerName.textContent = '尚未选择文件（选择后自动启用“合并导入”与“恢复此备份”）';
        archived = false;
        status.textContent = '已恢复备份。';
      } catch (_) { status.textContent = '恢复失败，原有数据已保留。'; }
    };
    const download = button('导出备份',()=>{
      try {
        const href=URL.createObjectURL(new Blob([store.exportBackup()],{type:'application/json'}));
        const anchor=document.createElement('a');
        anchor.href=href; anchor.download='wordcloud-backup-'+new Date().toISOString().slice(0,10)+'.json';
        anchor.click();
        setTimeout(()=>URL.revokeObjectURL(href),3000);
        archived = true;
        status.textContent = '已导出当前备份文件，现在可以安全恢复或妥善保存。';
      } catch (_) { status.textContent = '导出失败，请检查浏览器存储。'; }
    }, 'primary-button');
    const actions = document.createElement('div');
    actions.className = 'study-actions';
    actions.append(download, mergeBtn, restore);
    body.replaceChildren(
      button('返回我的学习',showHome),
      paragraph('所有收藏、FSRS 复习进度、个人词、连接与笔记均保存在当前浏览器本地存储。跨设备建议使用“导出备份 + 合并导入”；“恢复此备份”则会完全替换当前数据。'),
      picker,
      actions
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
