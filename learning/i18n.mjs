/**
 * Complete bilingual UI & learning dictionary:
 * - zh: 中法双语 (Chinese UI + French words/definitions + Chinese glosses/tips)
 * - fr: 纯法语版 (100% French UI + French definitions/examples/nuances, ZERO Chinese characters)
 */

const STORAGE_KEY = 'wordcloud.ui.lang';
export const SUPPORTED_LANGS = ['zh', 'fr'];

const FORM_TAG_MAP = {
  zh: {
    '变位': '变位', '命令式': '命令式', '复数': '复数', '将来时': '将来时',
    '未完成过去': '未完成过去', '条件式': '条件式', '现在时': '现在时',
    '虚拟式': '虚拟式', '词形': '词形', '过去分词': '过去分词',
    '阳性': '阳性', '阳性复数': '阳性复数', '阴性': '阴性',
    '阴性单数': '阴性单数', '阴性复数': '阴性复数',
  },
  fr: {
    '变位': 'conj.', '命令式': 'impér.', '复数': 'pl.', '将来时': 'futur',
    '未完成过去': 'imparf.', '条件式': 'cond.', '现在时': 'prés.',
    '虚拟式': 'subj.', '词形': 'forme', '过去分词': 'part. passé',
    '阳性': 'masc.', '阳性复数': 'm. pl.', '阴性': 'fém.',
    '阴性单数': 'f. sg.', '阴性复数': 'f. pl.',
  },
};

export function translateFormTag(tag, lang = 'zh') {
  const dict = FORM_TAG_MAP[lang] || FORM_TAG_MAP.zh;
  return dict[tag] || (lang === 'zh' ? tag : '');
}

const MORPH_HINTS = {
  zh: {
    '-ion': '-tion/-ion · 变名词', '-tion': '-tion · 变名词', '-ation': '-ation · 变名词',
    '-ment': { NOM: '-ment · 变名词', ADV: '-ment · 变副词', default: '-ment · 变词' },
    '-eur': { NOM: '-eur · 做事的人/工具', ADJ: '-eur · ……特征', default: '-eur · 人/工具' },
    '-ité': '-ité · 性质变名词', '-té': '-té · 性质变名词', '-esse': '-esse · 性质变名词',
    '-age': '-age · 过程/结果名词', '-ance': '-ance · 状态名词', '-ence': '-ence · 状态名词',
    '-ure': '-ure · 动作/结果名词', '-erie': '-erie · 场所/行业',
    '-able': '-able · 可被……的', '-ible': '-ible · 可被……的',
    '-eux': '-eux · 充满……的', '-if': '-if · 倾向/相关',
    '-ique': '-ique · ……相关的', '-al': '-al · ……相关的', '-el': '-el · ……相关的', '-aire': '-aire · ……相关的',
    '-iser': '-iser · 变成动作', '-ifier': '-ifier · 使成为……',
    '-ier': '-ier · 从业者/容器', '-iste': '-iste · 从业者/派别', '-ien': '-ien · 专家/居民', '-ain': '-ain · ……人/形容词',
    '-et': '-et · 小……', '-ette': '-ette · 小……',
    're-': 're- · 再一次', 'dé1-': 'dé- · 反向/撤销', 'dé2-': 'dé- · 去除/加强', 'dé-': 'dé- · 反向/撤销',
    'in-': 'in- · 否定相反', 'im-': 'im- · 否定相反', 'en-': 'en- · 使其进入', 'a-': 'a- · 朝向/变为',
    'é-': 'é- · 使……出来', 'pré-': 'pré- · 预先', 'sur-': 'sur- · 超出/过度', 'trans-': 'trans- · 跨过/转变',
  },
  fr: {
    '-ion': '-ion · action → nom', '-tion': '-tion · action → nom', '-ation': '-ation · action → nom',
    '-ment': { NOM: '-ment · action → nom', ADV: '-ment · manière (adv.)', default: '-ment · dérivé' },
    '-eur': { NOM: '-eur · agent / outil', ADJ: '-eur · qualité', default: '-eur · agent / outil' },
    '-ité': '-ité · qualité → nom', '-té': '-té · qualité → nom', '-esse': '-esse · qualité → nom',
    '-age': '-age · action / résultat', '-ance': '-ance · nom d’état', '-ence': '-ence · nom d’état',
    '-ure': '-ure · nom d’action / résultat', '-erie': '-erie · lieu / domaine',
    '-able': '-able · faisable', '-ible': '-ible · faisable',
    '-eux': '-eux · plein de', '-if': '-if · qui tend à',
    '-ique': '-ique · relatif à', '-al': '-al · relatif à', '-el': '-el · relatif à', '-aire': '-aire · relatif à',
    '-iser': '-iser · rendre / agir', '-ifier': '-ifier · rendre …',
    '-ier': '-ier · métier / objet', '-iste': '-iste · spécialiste', '-ien': '-ien · spécialiste', '-ain': '-ain · origine / adj.',
    '-et': '-et · diminutif', '-ette': '-ette · diminutif',
    're-': 're- · répéter', 'dé1-': 'dé- · inverser', 'dé2-': 'dé- · enlever / intensifier', 'dé-': 'dé- · inverser',
    'in-': 'in- · contraire', 'im-': 'im- · contraire', 'en-': 'en- · mettre dans', 'a-': 'a- · devenir / vers',
    'é-': 'é- · faire sortir', 'pré-': 'pré- · avant', 'sur-': 'sur- · au-dessus', 'trans-': 'trans- · à travers',
  },
};

function resolveMorphHint(token, lang, toPos) {
  const table = MORPH_HINTS[lang] || MORPH_HINTS.zh;
  const entry = table[token];
  if (!entry) return '';
  if (typeof entry === 'string') return entry;
  return entry[toPos] || entry.default || '';
}

export function translateMorphLabel(label, subtype, lang = 'zh', toPos = '') {
  const raw = String(label || '').trim();
  if (subtype === 'conversion' || raw === '词性转换' || raw === '分词') {
    if (lang === 'zh') return raw === '分词' ? '分词形容词化' : '直接词性转换';
    return raw === '分词' ? 'Participe' : 'Conversion directe';
  }
  const prefMatch = raw.match(/^前缀\s*·\s*(.+)$/) || raw.match(/^(.+?)\s*前缀$/);
  if (prefMatch) {
    const tok = prefMatch[1].trim();
    const norm = tok.endsWith('-') ? tok : `${tok}-`;
    const hint = resolveMorphHint(norm, lang, toPos);
    if (hint) return hint;
    return lang === 'zh' ? `${norm} · 前缀构词` : `Préfixe · ${norm.replace(/1-|2-/, '-')}`;
  }
  const sufMatch = raw.match(/^后缀\s*·\s*(.+)$/) || raw.match(/^(.+?)\s*后缀$/);
  if (sufMatch) {
    const tok = sufMatch[1].trim();
    const norm = tok.startsWith('-') ? tok : `-${tok}`;
    const hint = resolveMorphHint(norm, lang, toPos);
    if (hint) return hint;
    return lang === 'zh' ? `${norm} · 后缀派生` : `Suffixe · ${norm}`;
  }
  const famMatch = raw.match(/^异形词族(?:\s*·\s*(.+))?$/);
  if (famMatch) {
    const tail = famMatch[1] ? famMatch[1].trim() : '';
    if (lang === 'zh') return tail ? `同根音变 · ${tail}` : '同根音变 · 留意词形';
    return tail ? `Racine commune · ${tail}` : 'Racine commune';
  }
  if (lang === 'zh') return raw || '同族构词';
  if (subtype === 'prefixation') return 'Préfixation';
  if (subtype === 'suffixation') return 'Suffixation';
  if (subtype === 'semantic_derivation') return 'Racine commune';
  if (!/[\u4e00-\u9fff]/.test(raw) && raw) return raw;
  return 'Dérivation';
}

const MORPH_CHIP_HINTS = {
  zh: {
    '-ion': '-ion 名', '-tion': '-tion 名', '-ation': '-tion 名',
    '-ment': { NOM: '-ment 名', ADV: '-ment 副', default: '-ment' },
    '-eur': { NOM: '-eur 人', ADJ: '-eur 形', default: '-eur' },
    '-ité': '-ité 质', '-té': '-té 质', '-esse': '-esse 质',
    '-age': '-age 名', '-ance': '-ance 名', '-ence': '-ence 名',
    '-ure': '-ure 名', '-erie': '-erie 地',
    '-able': '-able 形', '-ible': '-ible 形',
    '-eux': '-eux 形', '-if': '-if 形',
    '-ique': '-ique 形', '-al': '-al 形', '-el': '-el 形', '-aire': '-aire 形',
    '-iser': '-iser 动', '-ifier': '-ifier 动',
    '-ier': '-ier 人', '-iste': '-iste 人', '-ien': '-ien 人', '-ain': '-ain 人',
    '-et': '-et 小', '-ette': '-ette 小',
    're-': 're- 再', 'dé1-': 'dé- 反', 'dé2-': 'dé- 去', 'dé-': 'dé- 反',
    'in-': 'in- 否', 'im-': 'im- 否', 'en-': 'en- 入', 'a-': 'a- 动',
    'é-': 'é- 出', 'pré-': 'pré- 预', 'sur-': 'sur- 超', 'trans-': 'trans- 转',
  },
  fr: {
    '-ion': '-ion', '-tion': '-tion', '-ation': '-ation',
    '-ment': { NOM: '-ment (n.)', ADV: '-ment (adv.)', default: '-ment' },
    '-eur': { NOM: '-eur (n.)', ADJ: '-eur (adj.)', default: '-eur' },
    '-ité': '-ité', '-té': '-té', '-esse': '-esse',
    '-age': '-age', '-ance': '-ance', '-ence': '-ence',
    '-ure': '-ure', '-erie': '-erie',
    '-able': '-able', '-ible': '-ible',
    '-eux': '-eux', '-if': '-if',
    '-ique': '-ique', '-al': '-al', '-el': '-el', '-aire': '-aire',
    '-iser': '-iser', '-ifier': '-ifier',
    '-ier': '-ier', '-iste': '-iste', '-ien': '-ien', '-ain': '-ain',
    '-et': '-et', '-ette': '-ette',
    're-': 're-', 'dé1-': 'dé-', 'dé2-': 'dé-', 'dé-': 'dé-',
    'in-': 'in-', 'im-': 'im-', 'en-': 'en-', 'a-': 'a-',
    'é-': 'é-', 'pré-': 'pré-', 'sur-': 'sur-', 'trans-': 'trans-',
  },
};

function resolveMorphChip(token, lang, toPos) {
  const table = MORPH_CHIP_HINTS[lang] || MORPH_CHIP_HINTS.zh;
  const entry = table[token];
  if (!entry) return '';
  if (typeof entry === 'string') return entry;
  return entry[toPos] || entry.default || '';
}

export function translateMorphChip(label, subtype, lang = 'zh', toPos = '') {
  const raw = String(label || '').trim();
  if (subtype === 'conversion' || raw === '词性转换' || raw === '分词') {
    if (lang === 'zh') return raw === '分词' ? '分词' : '转类';
    return raw === '分词' ? 'Part.' : 'Conv.';
  }
  const prefMatch = raw.match(/^前缀\s*·\s*(.+)$/) || raw.match(/^(.+?)\s*前缀$/);
  if (prefMatch) {
    const tok = prefMatch[1].trim();
    const norm = tok.endsWith('-') ? tok : `${tok}-`;
    const chip = resolveMorphChip(norm, lang, toPos);
    if (chip) return chip;
    return norm.replace(/1-|2-/, '-');
  }
  const sufMatch = raw.match(/^后缀\s*·\s*(.+)$/) || raw.match(/^(.+?)\s*后缀$/);
  if (sufMatch) {
    const tok = sufMatch[1].trim();
    const norm = tok.startsWith('-') ? tok : `-${tok}`;
    const chip = resolveMorphChip(norm, lang, toPos);
    if (chip) return chip;
    return norm;
  }
  const famMatch = raw.match(/^异形词族(?:\s*·\s*(.+))?$/);
  if (famMatch) {
    const tail = famMatch[1] ? famMatch[1].trim() : '';
    if (tail) return tail;
    return lang === 'zh' ? '同根' : 'Racine';
  }
  if (lang === 'zh') return raw || '派生';
  if (subtype === 'prefixation') return 'Préf.';
  if (subtype === 'suffixation') return 'Suff.';
  if (subtype === 'semantic_derivation') return 'Racine';
  if (!/[\u4e00-\u9fff]/.test(raw) && raw) return raw;
  return 'Dériv.';
}

export function hasCjk(text) {
  return /[\u4e00-\u9fff]/.test(String(text || ''));
}

const STRINGS = {
  zh: {
    lang: 'zh',
    htmlLang: 'zh-CN',
    locale: 'zh-Hans',
    title: 'wordcloud · 法语词网',
    langPill: '中文',
    langTitle: '切换界面语言：中文 / Français',
    brandSub: '法语词网',
    brandAria: 'wordcloud 法语词网，返回全图',
    searchPlaceholder: '搜索法语词或中文 (/)',
    searchAria: '搜索法语词',
    navReader: '阅读',
    navPatterns: '规律',
    navStudy: '学习',
    patternsCloseAria: '关闭构词规律',
    panelFormsToggle: (n) => `查看常见词形变化（${n}）`,
    alignmentLabels: {
      transparent: '可按规律直推',
      shifted: '⚠ 词义偏移 · 留意区别',
      opaque: '⚠ 不可直猜 · 独立记',
    },
    navResetHome: '全图',
    navResetBack: '返回全图',
    navResetMobile: '全图',
    stageAria: '可缩放的法语词汇关系图',
    focusBarAria: '探索路径',
    focusBackTitle: '返回全图',
    zoomGroupAria: '缩放词网',
    zoomInAria: '放大词网',
    zoomInTitle: '放大',
    zoomOutAria: '缩小词网',
    zoomOutTitle: '缩小',
    mapFilterAria: '仅看我的学习网',
    mapFilterLabel: '网',
    mapFilterGroupAria: '按等级或内容筛选词网',
    mapFilters: {
      all: '全部',
      'level:A1': 'A1',
      'level:A2': 'A2',
      'level:B1': 'B1',
      curated: '精选辨析',
    },
    filterLabels: {
      'level:A1': 'A1 核心',
      'level:A2': 'A2 进阶',
      'level:B1': 'B1 拓展',
      curated: '精选辨析与精编词',
    },
    statsFiltered: (label, c) => `${label} · ${c.toLocaleString()} 词`,
    addOpenAria: '添加自己的词',
    panelCloseAria: '关闭详情',
    panelExpandLabel: '展开详情',
    panelCollapseLabel: '收起看图',
    panelHalfLabel: '恢复半屏',
    studyCloseAria: '关闭学习面板',
    readerCloseAria: '关闭阅读辅助',
    noticeCloseAria: '关闭来源说明',
    addMaskAria: '关闭',
    mapIntro: '示例词族',
    familyStart: 'lent',
    curatedEntries: {
      406: 'aller',
      11753: 'savoir / connaître',
      7199: 'jour',
      13871: 'écrire',
    },
    legendToggle: '图的语言',
    legendRadial: '中心常用 · 外围进阶',
    legendRadialSub: '半径由等级与频率决定',
    legendLayout: '词群线索',
    legendLayoutSub: '只影响角度，不等于正式关系',
    legendOfficial: '来源确认 / 证据检查',
    legendPersonal: '我的词与关系',
    legendStudy: '学习中（蓝圈）· 已掌握（蓝点）',
    legendStudySub: '可在“我的学习”切换显示',
    legendNoticeBtn: '完整来源与许可',
    focusLegendAria: '关系颜色图例',
    focusLegendNote: '细虚线＝自动候选 · 橙虚线＝我的关系',
    relShort: { syn: '近义', fam: '派生', compare: '对比', drift: '漂移', trap: '易混', ant: '反义', cause: '因果' },
    relNames: { syn: '近义', compare: '对比', fam: '派生', drift: '语义漂移', trap: '易混', ant: '反义', cause: '因果' },
    signals: [[1, '释义接近'], [2, '来源确认的派生'], [4, '拼写相似'], [8, '读音相似'], [16, '项目审校关系'], [32, '连通骨架'], [64, 'Lexique 词形候选']],
    pos: { NOM: '名词', VER: '动词', ADJ: '形容词', ADV: '副词', PRE: '介词', CON: '连词', PRO: '代词', ART: '冠词', AUX: '助动词', ONO: '感叹词', '': '词' },
    gender: { m: '阳性 · m.', f: '阴性 · f.', e: '阴阳性同形 · m./f.' },
    formDesc: { verb: '动词变位', f: '阴性', m: '阳性', p: '复数', s: '单数', fallback: '语法词形' },
    statsGlobal: (e, s, l) => `${e.toLocaleString()} 主词 · ${s.toLocaleString()} 支撑词 · ${l.toLocaleString()} 词群线索`,
    statsMine: (c) => `我的学习网 · ${c} 个词`,
    statsFocused: (word, count, official, auto) => `${count} 个相关词 · ${official} 条正式关系 · ${auto} 自动线索`,
    statsFamily: 'lent 词族 · 点击词语，沿着变化探索',
    emptyCanvasTitle: '暂无可展示的可信关系',
    emptyCanvasSub: '自动近邻仍在清理，不作为正式关系显示',
    edgePersonalDefault: '我的联想',
    edgeStructural: '构词线索',
    edgeStructuralChip: '构词线索',
    edgeForm: '形音相近',
    edgeFormChip: '形近',
    edgeReviewedFallback: '项目审校',
    addEyebrow: '我的词网',
    addTitle: '添加一个词',
    addWordLabel: '法语词',
    addWordPh: '例如 approfondir',
    addGlossLabel: '中文提示',
    addGlossPh: '用你自己的话',
    addTargetLabel: '连接到',
    addTargetPh: '输入一个已有词（可选）',
    addReasonLabel: '我为什么连接它们',
    addReasonPh: '例如：总是一起想起',
    addCancel: '取消',
    addSubmit: '加入我的词网',
    addErrDuplicate: '这个词已经在图里了；你可以直接搜索并打开它。',
    addErrTarget: '没有找到要连接的词，请输入完整词形。',
    studyEyebrow: '记忆与复习 · FSRS',
    studyTitle: '我的学习',
    readerEyebrow: '真实文本联动 · Lexique 4',
    readerTitle: '阅读辅助',
    readerPlaceholder: '粘贴一段法语课文、新闻或句子，点击解析后即可逐词查义、听发音、加入词网复习…',
    readerAnalyze: '解析文本',
    readerSpeakAll: '▷ 朗读全段',
    noticeEyebrow: '归属声明与许可边界',
    noticeTitle: '数据来源与许可',
    noticeIntro: '本软件自有代码采用 MIT 许可证；第三方语言学数据与语料摘录仍受各自上游许可约束，不转授为 MIT。',
    noticeItems: [
      { name: 'FLELex / Beacco（CC BY-NC-SA 4.0）', desc: 'François, Gala, Watrin & Fairon (2014)；Pintard & François (2020)，CENTAL / UCLouvain。提供 CEFR 分级与径向位置，限非商业用途。' },
      { name: 'Lexique 4.00（CC BY-SA 4.0）', desc: 'New, Pallier, Schalchli, Bourgin & Gimenes (2026)。提供词形检索索引、IPA 音标、名词性别与语料词频。' },
      { name: 'Démonette 2.0（CC BY-SA 4.0）', desc: 'Namer et al. (2023), Lexique 33, DOI: 10.54563/lexique.1242。提供来源确认派生词族。' },
      { name: 'DBnary / Wiktionnaire（CC BY-SA 3.0+）', desc: 'Wiktionnaire 贡献者；GETALP / DBnary 2026-09-01 提取快照。提供法语义项、例句与明示同反义边。' },
      { name: 'CFDICT（CC BY-SA 3.0）', desc: 'CFDICT 贡献者（chine.in）。提供基础中文词义提示。' },
      { name: 'RL-fr & BEL-RL-fr v3.2（CC BY 4.0）', desc: 'ATILF / CNRS（DOI: 10.82270/lexical-system-fr/v3.2 与 10.82270/examples-ls-fr/v3.2）。短语料摘录（最长 12 词），原引文作品保留各自独立版权。' },
      { name: 'ts-fsrs（MIT）', desc: 'open-spaced-repetition，本地 FSRS 间隔重复算法库。' },
    ],
    noticeFooter: '个人学习记录、自建词与笔记均保存在当前浏览器本地存储；跨设备迁移请通过“我的学习 → 备份与恢复”导出 JSON 文件。',
    speakBtn: '▷ 发音',
    speakBtnAria: '听法语发音',
    speakExampleAria: '朗读例句',
    readSentenceBtn: '拆解',
    readSentenceAria: '在阅读器中拆解此句',
    speakClickTitle: '点击听发音',
    speakLoadErr: '发音模块加载失败，请刷新页面重试。',
    panelCoreGloss: '核心学习释义',
    panelCoreGlossReviewed: '核心学习释义 · 已审核',
    panelCuratedGloss: '常用核心释义 · 已校对',
    panelRawGloss: '中文提示 · 可能不完整',
    panelSecondaryGloss: '词典扩展提示（CFDICT）：',
    panelNotesTitle: '我的笔记',
    panelNotesPlaceholder: '记录记忆法、易混提醒或课堂语境…',
    panelSaveNote: '保存笔记',
    panelNoteSaved: '笔记已保存',
    panelNoteCleared: '笔记已清除',
    panelDeleteWord: '删除我的词',
    panelDeleteConfirm: '确认删除此词',
    panelDeleteHint: '再次点击将删除该自建词及其连接',
    panelSensesTitle: '法语义项',
    panelSensesLoading: '正在载入法语义项…',
    panelSensesError: '法语义项暂时无法载入。',
    panelRetry: '重试',
    panelSensesEmpty: '暂缺法语义项；构词关系不能代替词义解释。',
    panelSensesMore: (n) => `查看其余 ${n} 个义项`,
    panelSenseExamples: (n) => `Wiktionnaire 例句 · ${n}`,
    panelSenseSource: 'Wiktionnaire 来源 ↗',
    panelLearnerMatch: '学习提示对应此义项',
    panelContextBtn: (n) => `语境 · ${n}`,
    panelContextRewrite: '教学改写（AI 辅助）',
    panelContextCorpus: '真实语料摘录',
    panelContextSourceFallback: '书目信息见 BEL-RL-fr',
    panelReviewedRel: '项目审校关系',
    panelSourcedRel: '来源确认关系',
    panelMyRel: '我的关系',
    panelMyRelEmpty: '暂无个人连接，可以把这个词连到另一个你学过的词。',
    panelLinkBtn: '+ 连接其他词',
    panelLinkTargetPh: '输入要连接的词，例如 jour',
    panelLinkReasonPh: '连接原因（可选，例如：常见搭配 / 易混）',
    panelLinkTags: [['近义联想', '近义'], ['反义对比', '反义'], ['易混提醒', '易混'], ['常见搭配', '搭配']],
    panelLinkAdd: '添加连接',
    panelLinkRemoveAria: (w) => `移除连接 ${w}`,
    panelLinkErrMissing: '没有找到目标词，请从提示列表选择或输入完整词形。',
    panelLinkErrSelf: '不能连接到词条自身。',
    panelLinkErrDup: '这两个词之间已有你的个人连接。',
    panelFormClues: '形音线索 · 自动候选',
    panelFormCluesNote: '只显示同时形似且音近的少量词，虚线不代表已确认的易混关系。',
    panelStructClues: '构词线索 · 待核准',
    panelStructCluesNote: '来自 Lexique 形态结构，只在图中以蓝色虚线显示，不等同于审校后的教学关系。',
    panelAutoDetails: '查看自动候选',
    panelAutoDetailsNote: '这些词只保留为自动候选，不进入中心发散图，也不影响大词网位置。',
    panelFormsPrefix: '常见词形：',
    panelFromForm: '来自词形检索：',
    familyHeading: (n) => `一起认识 · ${n} 个词`,
    familyStudyAll: (n) => `☆ 整串收进学习 (${n})`,
    familyStudyAllDone: '★ 本族已收',
    familyStudyBatchDone: (n) => `已将本族 ${n} 个词加入学习`,
    panelMoreToolsFold: (notesCount, cluesCount) => {
      const bits = [];
      if (notesCount) bits.push(`我的记录 ${notesCount}`);
      if (cluesCount) bits.push(`自动线索 ${cluesCount}`);
      return bits.length ? `笔记、个人连接与线索（${bits.join(' · ')}）` : '记笔记、建连接与自动线索';
    },
    familyIndirect: '经其他成员相连 · 同词族',
    familyUndirected: '关联形式 · 来源未指定方向',
    familyNote: '当前收录的部分词族；间接成员不表示彼此直接派生。',
    familyPatternsHeading: '同结构的其他词族',
    familyPatternSummary: (cap, count) => `观察到同结构：${cap} · ${count} 对`,
    familyPatternOpen: '打开这个词族',
    familyPatternNote: '这是多个来源确认词族中观察到的相同结构，不表示可机械套用的规则。',
    familySource: '构词来源：Démonette 2 · CC BY-SA 4.0 ↗',
    badgePersonal: '我的词',
    badgeEligible: (lvl) => `${lvl} 主词表`,
    badgeSupport: '官方关系支撑词',
    searchFamilyHint: '学习 lent 词族 · 词形、例句与构词规律',
    searchLookingForms: '正在查找词形…',
    searchFormsUnavailable: '词形索引暂不可用；可继续搜索原形。',
    searchAmbiguous: '有多个原形或词性。请选择一项。',
    searchNotFound: '没有找到；你可以用右下角的 + 添加它。',
    sampleFamily: {
      level: '词族',
      words: {
        lent: ['形容词 · 阳性', '描述人或事物是慢的。', 'Le bus est lent.', '公交车很慢。'],
        lente: ['形容词 · 阴性', 'lent 加 -e 变为 lente，配合阴性名词；这是同一个形容词的变化。', 'La voiture est lente.', '这辆车很慢。'],
        lentement: ['副词', '在阴性形式 lente 后加 -ment，描述动作进行得怎样。', 'Le bus avance lentement.', '公交车缓慢地前进。'],
        lenteur: ['名词 · 阴性（la lenteur）', 'lent 加 -eur，把“慢”作为一种性质来谈论。这里的 -eur 不表示做事的人。', 'La lenteur du bus me surprend.', '公交车的缓慢让我惊讶。'],
      },
      edges: [['lent', 'lente', '阴性 +e'], ['lente', 'lentement', '+ment · 副词'], ['lent', 'lenteur', '+eur · 名词']],
      inSentence: '放进句子里',
      sameFamily: '同一个词族',
      patternTitle: '发现相同规律',
      patternDesc: '同样先取形容词阴性形式，再加 -ment。副词的意思还可能延伸为“幸好”。',
      patternExTrans: '幸好，公交车到了。',
      sourceTitle: '说明与来源',
      sourceDesc1: '阴性变化是同一个词的不同形式；副词和名词是派生词。后缀有适用条件，不能任意套用。',
      sourceDesc2: '本词族为教学样例。中文解释为改写，例句为本站编写。构词参照 Wiktionnaire（CC BY-SA）。',
    },
    speech: {
      noVoice: '此设备暂无法语语音。可在系统语音设置中添加法语人声。',
      startTimeout: '发音未能开始，请重试或检查系统音频。',
      endTimeout: '发音未能完成，请重试。',
      playingTts: (label) => `正在播放 · ${label}`,
      errorRetry: '发音失败，请重试或检查系统语音设置。',
      errorBrowser: '发音失败，请检查浏览器的语音设置。',
      preparing: '正在准备法语发音…',
      playingNative: (src) => `正在播放 · 真人母语录音（${src}）`,
    },
    study: {
      mastery: { new: '未标记', learning: '学习中', known: '已掌握' },
      masteryAria: '掌握状态',
      favOn: '★ 已收藏',
      favOff: '☆ 收藏',
      recallBtn: '主动回忆',
      saveErr: '保存失败，请检查浏览器存储。',
      recFromFamily: '来自已探索的派生词族',
      recByFreq: '词频与学习资料优先',
      overlayHide: '隐藏学习标记',
      overlayShow: '在全图显示学习标记',
      startReview: (due) => `开始到期复习${due ? ` (${due})` : ''}`,
      backupBtn: '备份与恢复',
      summaryDue: (n) => `${n} 项待复习`,
      summaryLearning: (n) => `${n} 项学习中`,
      summaryKnown: (n) => `${n} 项已掌握`,
      summaryToday: (n) => `今日已复习 ${n} 词`,
      cefrPrefix: 'CEFR 覆盖（主词表参考）：',
      overlayNote: '全图已开启学习标记：蓝色外圈为学习中/收藏，实心蓝点为已掌握。',
      savedHeading: (n) => `收藏与复习 · ${n}`,
      filterPh: '筛选已收藏或学习中的词…',
      tagFav: '已收藏',
      tagDue: '可复习',
      emptyFiltered: '没有匹配的词条。',
      emptySaved: '从词条侧栏收藏一个词，即可开始复习。',
      restCount: (n) => `其余 ${n} 项`,
      personalHeading: (n) => `我的知识网与笔记 · ${n}`,
      tagCustom: '自建词',
      notePrefix: (t) => `笔记：${t}`,
      exploreHeading: '值得探索',
      exploreEmpty: '当前没有建议。',
      backHome: '我的学习',
      viewInMap: '在词网中查看',
      modeRecall: '切换：默想回忆',
      modeCloze: '切换：语境拼写',
      clozeTitle: '语境拼写练习',
      clozePrompt: (pos) => `${pos} · 根据释义与例句语境拼写出法语词。`,
      recallPrompt: (pos, isPersonal) => `${pos}${isPersonal ? ' · 我的词' : ''} · 先回忆一个你学过的含义，再核对。（快捷键：1-4 评分）`,
      clozeHint: (g) => `提示：${g || '请拼写对应法语词'}`,
      clozePreparing: '正在准备例句语境…',
      clozePh: '输入法语词（注意重音符号）…',
      clozeDefFallback: (d) => `法语释义：${d}`,
      clozeNoSentence: '暂无可挖空例句，请直接根据提示拼写。',
      revealCloze: '核对拼写并显示答案',
      revealRecall: '显示答案',
      loadingSenses: '正在载入义项…',
      checkEmpty: (w) => `参考拼写：${w}`,
      checkExact: (w) => `✓ 拼写完全正确：${w}`,
      checkAccent: (typed, w) => `△ 字母正确，注意重音符号：${typed} → ${w}`,
      checkWrong: (typed, w) => `× 你的输入：${typed} · 正确拼写：${w}`,
      noGloss: '暂无中文提示',
      exSourceLearner: '学习提示',
      exSourceWikt: 'Wiktionnaire 例句',
      exLabel: (src) => (src ? `例句 · ${src}` : '例句'),
      readExample: '▷ 朗读例句',
      myNotePrefix: (t) => `我的笔记：${t}`,
      ratings: ['忘记', '吃力', '记得', '轻松'],
      interval: { min: (n) => `${n}分`, hour: (n) => `${n}小时`, day: (n) => `${n}天`, month: (n) => `${n}月`, year: (n) => `${n}年` },
      sensesFail: '义项暂时不可用，可重试或回到词网。',
      savedNext: (dt) => `已保存 · 下次 ${dt}`,
      nextDue: '下一个到期词',
      backStudy: '返回我的学习',
      moreDue: '还有到期词等待复习。',
      allDone: '当前到期复习已全部完成。',
      saveReviewErr: '复习未保存，请重试。',
      backupIntro: '所有收藏、FSRS 复习进度、个人词、连接与笔记均保存在当前浏览器本地存储。跨设备建议使用“导出备份 + 合并导入”；“恢复此备份”则会完全替换当前数据。',
      backupAria: '选择 Wordcloud 备份',
      backupPickBtn: '选择备份文件（.json）',
      backupNoFile: '尚未选择文件（选择后自动启用“合并导入”与“恢复此备份”）',
      backupPicked: (name) => `已选择：${name}`,
      backupValid: (r, n, e) => `备份校验通过：${r} 条学习记录、${n} 个自建词、${e} 条个人连接。可“合并导入”或先导出当前数据再“覆盖恢复”。`,
      backupInvalid: '备份无法读取或版本不兼容。',
      backupMergeBtn: '合并导入（保留双端进度）',
      backupMerged: (res) => `已合并：新增 ${res.addedStudy} / 更新 ${res.updatedStudy} 条复习记录，新增 ${res.addedPersonalNodes} 个自建词、${res.addedPersonalEdges} 条连接、${res.addedNotes} 条笔记。`,
      backupMergeErr: '合并失败，原有数据已保留。',
      backupRestoreBtn: '恢复此备份',
      backupNeedExport: '为防误覆盖，请先点击“导出备份”保存当前数据，再确认恢复。',
      backupRestored: '已恢复备份。',
      backupRestoreErr: '恢复失败，原有数据已保留。',
      backupExportBtn: '导出备份',
      backupExported: '已导出当前备份文件，现在可以安全恢复或妥善保存。',
      backupExportErr: '导出失败，请检查浏览器存储。',
      gistHeading: 'GitHub Gist 无后端同步',
      gistIntro: '使用个人访问令牌（需 gist 权限）将学习进度同步到私密 Gist；令牌仅保存在当前浏览器本地。留空 Gist ID 将自动新建私密 Gist。',
      gistTokenLabel: 'GitHub Token',
      gistTokenPh: 'ghp_... 或 github_pat_...',
      gistIdLabel: 'Gist ID（第二台设备填入此 ID 即可互通）',
      gistIdPh: '留空则首次同步时自动创建',
      gistSyncBtn: '同步到 Gist（先合并再推送）',
      gistPullBtn: '仅从 Gist 拉取合并',
      gistClearBtn: '清除本地令牌',
      gistLastSynced: (dt) => `上次同步：${dt}`,
      gistNeedToken: '请先输入 GitHub 个人访问令牌。',
      gistNeedId: '拉取前请先填入 Gist ID。',
      gistSyncing: '正在与 GitHub Gist 同步…',
      gistCreated: (id) => `已创建私密 Gist 并上传（ID：${id}），请在其他设备填入此 ID。`,
      gistSynced: (res) => res
        ? `同步完成：已合并 ${res.addedStudy} 新增 / ${res.updatedStudy} 更新，并推送最新进度到 Gist。`
        : '已将最新进度推送到 Gist。',
      gistPulled: (res) => `已从 Gist 拉取合并：新增 ${res.addedStudy} / 更新 ${res.updatedStudy} 条复习记录，新增 ${res.addedPersonalNodes} 个自建词。`,
      gistCleared: '已清除本地保存的 GitHub 令牌与 Gist ID。',
      gistAuthErr: '令牌无效或缺少 gist 权限（401/403）。',
      gistNotFoundErr: '未找到该 Gist 或其中不包含同步文件（404）。',
      gistErr: 'Gist 同步失败，请检查网络或令牌后重试。',
    },
    reader: {
      samples: ['A1 · 日常', 'A2 · 生活', 'B1 · 语境'],
      recent: (n) => `最近 ${n}`,
      elisionTag: '省音标记',
      fnWordTag: '语法功能词（不占主词图节点）',
      speakWord: '▷ 读词',
      speakSentence: '▷ 读句',
      vocabHeading: (n) => `本段实词 · ${n} 个词`,
      favUnmarked: (n) => `☆ 收藏未标记词 (${n})`,
      favAddTitle: '加入学习',
      favRemoveTitle: '取消收藏',
      favSaved: '★ 已收藏',
      favLearn: '☆ 收藏学习',
      openInMap: '在词网中打开',
      formLabel: (raw, det) => `词形：${raw}${det ? `（${det}）` : ''}`,
      noGloss: '暂无中文提示',
      loadingDefs: '正在载入法语义项…',
      emptyInput: '请先输入或粘贴法语文本，或点击上方示例。',
      analyzing: '正在对照 Lexique 4 词形与词网…',
      analyzed: (n) => `已解析 ${n} 个词次，点击任意高亮词即可查义、朗读与收藏。`,
      noMatches: '这段文本中暂未匹配到词网主词条；你仍可点击上方朗读全段。',
    },
    patterns: {
      eyebrow: '构词规律与一词带一串 · Démonette 2',
      title: '法语构词规律',
      highlightBtn: (label) => `在全图高亮「${label}」`,
      pairsCount: (shown, total) => shown < total ? `高频代表词 · ${shown} / ${total} 对` : `高频词对 · ${total} 对`,
      pitfallsCount: (shown, total) => shown < total ? `常见语义偏移 · ${shown} / ${total} 组` : `常见语义偏移 · ${total} 组`,
      showAllBtn: (total) => `展开全部 (${total})`,
      showCompactBtn: '收起只看精选',
      cautionLabel: '留意',
      openWordHint: '进入词族图',
      transparentBadge: '可直推',
      shiftedBadge: '词义偏移',
      opaqueBadge: '不可猜',
      statsFiltered: (label, n) => `规律 · ${label} · ${n.toLocaleString()} 词`,
    },
  },

  fr: {
    lang: 'fr',
    htmlLang: 'fr',
    locale: 'fr-CH',
    title: 'wordcloud · Graphe lexical du français',
    langPill: 'FR',
    langTitle: 'Langue de l’interface : Français / Chinois (ZH)',
    brandSub: 'Graphe lexical',
    brandAria: 'wordcloud Graphe lexical, revenir à la vue globale',
    searchPlaceholder: 'Chercher un mot ou une forme (/)',
    searchAria: 'Rechercher un mot français',
    navReader: 'Lecteur',
    navPatterns: 'Règles',
    navStudy: 'Étude',
    patternsCloseAria: 'Fermer les règles de dérivation',
    panelFormsToggle: (n) => `Formes fléchies (${n})`,
    alignmentLabels: {
      transparent: 'Sens transparent',
      shifted: '⚠ Sens glissé',
      opaque: '⚠ Sens opaque',
    },
    navResetHome: 'Vue globale',
    navResetBack: 'Vue globale',
    navResetMobile: 'Carte',
    stageAria: 'Carte lexicale interactive du français',
    focusBarAria: 'Fil d’exploration',
    focusBackTitle: 'Retour à la vue globale',
    zoomGroupAria: 'Contrôles de zoom',
    zoomInAria: 'Zoomer',
    zoomInTitle: 'Zoomer',
    zoomOutAria: 'Dézoomer',
    zoomOutTitle: 'Dézoomer',
    mapFilterAria: 'Afficher uniquement ma carte d’étude',
    mapFilterLabel: 'Ma',
    mapFilterGroupAria: 'Filtrer la carte par niveau ou contenu',
    mapFilters: {
      all: 'Tout',
      'level:A1': 'A1',
      'level:A2': 'A2',
      'level:B1': 'B1',
      curated: 'Nuances',
    },
    filterLabels: {
      'level:A1': 'Niveau A1',
      'level:A2': 'Niveau A2',
      'level:B1': 'Niveau B1',
      curated: 'Nuances & notes d’usage',
    },
    statsFiltered: (label, c) => `${label} · ${c.toLocaleString('fr-CH')} mots`,
    addOpenAria: 'Ajouter un mot personnel',
    panelCloseAria: 'Fermer la fiche',
    panelExpandLabel: 'Agrandir',
    panelCollapseLabel: 'Voir la carte',
    panelHalfLabel: 'Mi-écran',
    studyCloseAria: 'Fermer Mon apprentissage',
    readerCloseAria: 'Fermer le lecteur',
    noticeCloseAria: 'Fermer Sources et licences',
    addMaskAria: 'Fermer',
    mapIntro: 'Exemples',
    familyStart: 'lent',
    curatedEntries: {
      406: 'aller',
      11753: 'savoir / connaître',
      7199: 'jour',
      13871: 'écrire',
    },
    legendToggle: 'Légende',
    legendRadial: 'Centre fréquent · Périphérie avancée',
    legendRadialSub: 'Rayon basé sur le niveau CEFR et la fréquence',
    legendLayout: 'Indices de regroupement',
    legendLayoutSub: 'Orientent l’angle uniquement, hors relations formelles',
    legendOfficial: 'Relations sourcées / vérifiées',
    legendPersonal: 'Mes mots et liens',
    legendStudy: 'En cours (cercle bleu) · Maîtrisé (point bleu)',
    legendStudySub: 'Activable dans « Mon apprentissage »',
    legendNoticeBtn: 'Sources & Licences',
    focusLegendAria: 'Légende des relations',
    focusLegendNote: 'Tiret fin = candidat auto · Orange = lien perso',
    relShort: { syn: 'Syn.', fam: 'Dériv.', compare: 'Nuance', drift: 'Gliss.', trap: 'Faux ami', ant: 'Ant.', cause: 'Cause' },
    relNames: { syn: 'Synonyme', compare: 'Nuance', fam: 'Dérivation', drift: 'Glissement', trap: 'Confusion', ant: 'Antonyme', cause: 'Cause' },
    signals: [[1, 'Proximité sémantique'], [2, 'Dérivation sourcée'], [4, 'Proximité graphique'], [8, 'Proximité phonétique'], [16, 'Relation vérifiée'], [32, 'Squelette de carte'], [64, 'Piste morphologique Lexique']],
    pos: { NOM: 'Nom', VER: 'Verbe', ADJ: 'Adjectif', ADV: 'Adverbe', PRE: 'Préposition', CON: 'Conjonction', PRO: 'Pronom', ART: 'Article', AUX: 'Auxiliaire', ONO: 'Interjection', '': 'Mot' },
    gender: { m: 'masc.', f: 'fém.', e: 'épicène (m./f.)' },
    formDesc: { verb: 'Forme conjuguée', f: 'fém.', m: 'masc.', p: 'pl.', s: 'sg.', fallback: 'Forme fléchie' },
    statsGlobal: (e, s, l) => `${e.toLocaleString('fr-CH')} mots · ${s.toLocaleString('fr-CH')} pivots · ${l.toLocaleString('fr-CH')} liens de carte`,
    statsMine: (c) => `Ma carte personnelle · ${c} mots`,
    statsFocused: (word, count, official, auto) => `${count} mots liés · ${official} relations formelles · ${auto} pistes auto`,
    statsFamily: 'Famille « lent » · Cliquez sur un mot pour suivre ses dérivations',
    emptyCanvasTitle: 'Aucune relation formelle affichée',
    emptyCanvasSub: 'Les voisins automatiques restent exclus des relations attestées',
    edgePersonalDefault: 'Mon lien',
    edgeStructural: 'Piste morphologique',
    edgeStructuralChip: 'Morpho ?',
    edgeForm: 'Forme proche',
    edgeFormChip: 'Forme ?',
    edgeReviewedFallback: 'Relation annotée',
    addEyebrow: 'Ma carte',
    addTitle: 'Ajouter un mot',
    addWordLabel: 'Mot français',
    addWordPh: 'ex. approfondir',
    addGlossLabel: 'Définition ou note courte',
    addGlossPh: 'Avec vos propres mots',
    addTargetLabel: 'Relier à',
    addTargetPh: 'Saisir un mot existant (facultatif)',
    addReasonLabel: 'Raison du lien',
    addReasonPh: 'ex. souvent associés ensemble',
    addCancel: 'Annuler',
    addSubmit: 'Ajouter à ma carte',
    addErrDuplicate: 'Ce mot existe déjà dans la carte ; recherchez-le directement.',
    addErrTarget: 'Mot cible introuvable ; saisissez la forme complète.',
    studyEyebrow: 'Répétition espacée · FSRS',
    studyTitle: 'Mon apprentissage',
    readerEyebrow: 'Lecture interactive · Lexique 4',
    readerTitle: 'Lecteur de texte',
    readerPlaceholder: 'Collez un texte français (article, cours, phrase) puis cliquez sur Analyser pour explorer chaque mot…',
    readerAnalyze: 'Analyser',
    readerSpeakAll: '▷ Tout lire',
    noticeEyebrow: 'Attribution & Licences',
    noticeTitle: 'Sources & Licences',
    noticeIntro: 'Le code applicatif est sous licence MIT. Les ressources linguistiques tierces conservent leurs licences d’origine (notamment FLELex CC BY-NC-SA 4.0, usage non commercial).',
    noticeItems: [
      { name: 'FLELex / Beacco (CC BY-NC-SA 4.0)', desc: 'François, Gala, Watrin & Fairon (2014) ; Pintard & François (2020), CENTAL / UCLouvain. Niveaux CEFR et position radiale, usage non commercial uniquement.' },
      { name: 'Lexique 4.00 (CC BY-SA 4.0)', desc: 'New, Pallier, Schalchli, Bourgin & Gimenes (2026). Index de formes fléchies, API, genre grammatical et fréquences.' },
      { name: 'Démonette 2.0 (CC BY-SA 4.0)', desc: 'Namer et al. (2023), Lexique 33, DOI : 10.54563/lexique.1242. Familles dérivationnelles attestées.' },
      { name: 'DBnary / Wiktionnaire (CC BY-SA 3.0+)', desc: 'Contributeurs Wiktionnaire ; extraction GETALP / DBnary 2026-09-01. Définitions françaises, exemples et synonymes/antonymes.' },
      { name: 'CFDICT (CC BY-SA 3.0)', desc: 'Contributeurs CFDICT (chine.in). Indices lexicaux bilingues (affichés en mode chinois).' },
      { name: 'RL-fr & BEL-RL-fr v3.2 (CC BY 4.0)', desc: 'ATILF / CNRS (DOI : 10.82270/lexical-system-fr/v3.2 et 10.82270/examples-ls-fr/v3.2). Courts extraits attestés (12 mots max.), droits des œuvres cités réservés.' },
      { name: 'ts-fsrs (MIT)', desc: 'open-spaced-repetition. Algorithme local de répétition espacée FSRS.' },
    ],
    noticeFooter: 'Toute votre progression (FSRS, mots personnels, notes) reste stockée localement dans votre navigateur ; exportez un fichier JSON pour synchroniser vos appareils.',
    speakBtn: '▷ Écouter',
    speakBtnAria: 'Écouter la prononciation française',
    speakExampleAria: 'Écouter cet exemple',
    readSentenceBtn: 'Analyser',
    readSentenceAria: 'Analyser cette phrase dans le lecteur',
    speakClickTitle: 'Cliquer pour écouter',
    speakLoadErr: 'Impossible de charger le module audio. Rechargez la page.',
    panelCoreGloss: 'Note personnelle',
    panelCoreGlossReviewed: 'Note',
    panelCuratedGloss: 'Note',
    panelRawGloss: 'Note',
    panelSecondaryGloss: '',
    panelNotesTitle: 'Mes notes',
    panelNotesPlaceholder: 'Ajouter un moyen mnémotechnique ou un exemple de cours…',
    panelSaveNote: 'Enregistrer',
    panelNoteSaved: 'Note enregistrée',
    panelNoteCleared: 'Note effacée',
    panelDeleteWord: 'Supprimer ce mot',
    panelDeleteConfirm: 'Confirmer la suppression',
    panelDeleteHint: 'Cliquez à nouveau pour supprimer ce mot personnel et ses liens',
    panelSensesTitle: 'Définitions Wiktionnaire',
    panelSensesLoading: 'Chargement des définitions…',
    panelSensesError: 'Définitions temporairement indisponibles.',
    panelRetry: 'Réessayer',
    panelSensesEmpty: 'Aucune définition Wiktionnaire disponible ; la dérivation ne remplace pas le sens.',
    panelSensesMore: (n) => `Voir les ${n} autres définitions`,
    panelSenseExamples: (n) => `Exemples Wiktionnaire · ${n}`,
    panelSenseSource: 'Source Wiktionnaire ↗',
    panelLearnerMatch: 'Sens principal mis en avant',
    panelContextBtn: (n) => `Contexte · ${n}`,
    panelContextRewrite: 'Reformulation pédagogique',
    panelContextCorpus: 'Extrait de corpus attesté',
    panelContextSourceFallback: 'Référence dans BEL-RL-fr',
    panelReviewedRel: 'Relations annotées',
    panelSourcedRel: 'Relations sourcées',
    panelMyRel: 'Mes liens',
    panelMyRelEmpty: 'Aucun lien personnel pour ce mot. Reliez-le à un mot que vous connaissez déjà.',
    panelLinkBtn: '+ Relier un mot',
    panelLinkTargetPh: 'Mot à relier, ex. jour',
    panelLinkReasonPh: 'Raison du lien (facultatif, ex. collocation)',
    panelLinkTags: [['Synonyme', 'Syn.'], ['Antonyme', 'Ant.'], ['Faux ami', 'Confusion'], ['Collocation', 'Colloc.']],
    panelLinkAdd: 'Ajouter le lien',
    panelLinkRemoveAria: (w) => `Supprimer le lien avec ${w}`,
    panelLinkErrMissing: 'Mot cible introuvable ; choisissez-le dans la liste.',
    panelLinkErrSelf: 'Impossible de relier un mot à lui-même.',
    panelLinkErrDup: 'Ce lien personnel existe déjà.',
    panelFormClues: 'Pistes formelles · Candidats auto',
    panelFormCluesNote: 'Mots proches par la forme et le son ; les tirets n’indiquent pas une relation validée.',
    panelStructClues: 'Pistes morphologiques · À vérifier',
    panelStructCluesNote: 'Issues de la morphologie Lexique ; affichées en pointillés bleus uniquement.',
    panelAutoDetails: 'Voir les candidats automatiques',
    panelAutoDetailsNote: 'Conservés à titre indicatif uniquement, hors graphe principal.',
    panelFormsPrefix: 'Formes courantes : ',
    panelFromForm: 'Depuis la forme fléchie : ',
    familyHeading: (n) => `Famille lexicale · ${n} mots`,
    familyStudyAll: (n) => `☆ Tout ajouter (${n})`,
    familyStudyAllDone: '★ Famille enregistrée',
    familyStudyBatchDone: (n) => `${n} mots de la famille ajoutés à l’étude`,
    panelMoreToolsFold: (notesCount, cluesCount) => {
      const bits = [];
      if (notesCount) bits.push(`${notesCount} notes/liens`);
      if (cluesCount) bits.push(`${cluesCount} pistes`);
      return bits.length ? `Notes, liens et pistes (${bits.join(' · ')})` : 'Notes, liens personnels et pistes auto';
    },
    familyIndirect: 'Lien indirect · même famille',
    familyUndirected: 'Formes liées · sens non orienté',
    familyNote: 'Famille partielle issue des données sourcées ; un lien indirect n’implique pas de dérivation directe.',
    familyPatternsHeading: 'Autres familles de même structure',
    familyPatternSummary: (cap, count) => `Structure observée : ${cap} · ${count} paires`,
    familyPatternOpen: 'Ouvrir cette famille',
    familyPatternNote: 'Régularité observée dans plusieurs familles attestées, non une règle automatique.',
    familySource: 'Source morphologique : Démonette 2 · CC BY-SA 4.0 ↗',
    badgePersonal: 'Mot personnel',
    badgeEligible: (lvl) => `Niveau ${lvl}`,
    badgeSupport: 'Mot pivot',
    searchFamilyHint: 'Découvrir la famille « lent » · formes et exemples',
    searchLookingForms: 'Recherche des formes fléchies…',
    searchFormsUnavailable: 'Index des formes indisponible ; la recherche par lemme reste active.',
    searchAmbiguous: 'Plusieurs lemmes ou catégories possibles. Choisissez une entrée.',
    searchNotFound: 'Aucun résultat ; ajoutez ce mot avec le bouton +.',
    sampleFamily: {
      level: 'Famille',
      words: {
        lent: ['Adjectif · masculin', 'Qualifie une personne ou une chose qui se déplace ou agit sans rapidité.', 'Le bus est lent.', ''],
        lente: ['Adjectif · féminin', 'Forme féminine de lent (+e), accordée avec un nom féminin ; c’est le même adjectif.', 'La voiture est lente.', ''],
        lentement: ['Adverbe', 'Formé sur le féminin lente + -ment pour préciser la manière dont l’action se déroule.', 'Le bus avance lentement.', ''],
        lenteur: ['Nom · féminin (la lenteur)', 'Formé de lent + -eur pour nommer la qualité elle-même (et non l’agent).', 'La lenteur du bus me surprend.', ''],
      },
      edges: [['lent', 'lente', 'féminin +e'], ['lente', 'lentement', '+ment · adv.'], ['lent', 'lenteur', '+eur · nom']],
      inSentence: 'En contexte',
      sameFamily: 'Même famille lexicale',
      patternTitle: 'Observer la même régularité',
      patternDesc: 'Même procédé : adjectif au féminin + -ment. L’adverbe peut aussi prendre un sens pragmatique (« par chance »).',
      patternExTrans: '',
      sourceTitle: 'Notes et sources',
      sourceDesc1: 'L’accord au féminin relève de la flexion ; l’adverbe et le nom sont des dérivés. Chaque suffixe a ses conditions d’emploi.',
      sourceDesc2: 'Exemple pédagogique interne inspiré de Wiktionnaire (CC BY-SA).',
    },
    speech: {
      noVoice: 'Aucune voix française disponible sur cet appareil.',
      startTimeout: 'La lecture audio n’a pas démarré. Réessayez.',
      endTimeout: 'La lecture audio a été interrompue. Réessayez.',
      playingTts: (label) => `Lecture · ${label}`,
      errorRetry: 'Erreur audio. Vérifiez les réglages sonores.',
      errorBrowser: 'Erreur de synthèse vocale du navigateur.',
      preparing: 'Préparation de l’audio…',
      playingNative: (src) => `Lecture · Audio natif (${src})`,
    },
    study: {
      mastery: { new: 'Nouveau', learning: 'En cours', known: 'Maîtrisé' },
      masteryAria: 'Niveau de maîtrise',
      favOn: '★ Favori',
      favOff: '☆ Sauvegarder',
      recallBtn: 'Réviser',
      saveErr: 'Échec de l’enregistrement local.',
      recFromFamily: 'Issu d’une famille déjà explorée',
      recByFreq: 'Fréquence et richesse des exemples',
      overlayHide: 'Masquer les repères',
      overlayShow: 'Afficher sur la carte',
      startReview: (due) => `Réviser maintenant${due ? ` (${due})` : ''}`,
      backupBtn: 'Sauvegarde',
      summaryDue: (n) => `${n} à réviser`,
      summaryLearning: (n) => `${n} en cours`,
      summaryKnown: (n) => `${n} maîtrisés`,
      summaryToday: (n) => `${n} révisés aujourd’hui`,
      cefrPrefix: 'Couverture CEFR : ',
      overlayNote: 'Repères activés sur la carte : cercle bleu = en cours/favori, point bleu = maîtrisé.',
      savedHeading: (n) => `Favoris & révisions · ${n}`,
      filterPh: 'Filtrer mes mots…',
      tagFav: 'Favori',
      tagDue: 'À réviser',
      emptyFiltered: 'Aucun mot correspondant.',
      emptySaved: 'Enregistrez un mot depuis sa fiche pour commencer les révisions.',
      restCount: (n) => `${n} autres mots`,
      personalHeading: (n) => `Ma carte personnelle & notes · ${n}`,
      tagCustom: 'Mot perso',
      notePrefix: (t) => `Note : ${t}`,
      exploreHeading: 'À découvrir ensuite',
      exploreEmpty: 'Aucune suggestion pour le moment.',
      backHome: 'Mon apprentissage',
      viewInMap: 'Voir sur la carte',
      modeRecall: 'Mode : rappel libre',
      modeCloze: 'Mode : dictée en contexte',
      clozeTitle: 'Dictée en contexte',
      clozePrompt: (pos) => `${pos} · Retrouvez l’orthographe exacte du mot français à partir du contexte.`,
      recallPrompt: (pos, isPersonal) => `${pos}${isPersonal ? ' · Mot perso' : ''} · Essayez de définir ce mot avant d’afficher la réponse. (Touches 1–4)`,
      clozeHint: (g) => (g ? `Indice : ${g}` : 'Complétez le mot français manquant'),
      clozePreparing: 'Préparation de la phrase…',
      clozePh: 'Saisir le mot français (avec accents)…',
      clozeDefFallback: (d) => `Définition : ${d}`,
      clozeNoSentence: 'Aucun exemple disponible ; retrouvez le mot à partir de sa définition.',
      revealCloze: 'Vérifier et voir la réponse',
      revealRecall: 'Afficher la réponse',
      loadingSenses: 'Chargement des définitions…',
      checkEmpty: (w) => `Réponse attendue : ${w}`,
      checkExact: (w) => `✓ Orthographe exacte : ${w}`,
      checkAccent: (typed, w) => `△ Lettres justes, vérifiez les accents : ${typed} → ${w}`,
      checkWrong: (typed, w) => `× Saisi : ${typed} · Attendu : ${w}`,
      noGloss: '',
      exSourceLearner: 'Exemple',
      exSourceWikt: 'Wiktionnaire',
      exLabel: (src) => (src ? `Exemple · ${src}` : 'Exemple'),
      readExample: '▷ Écouter la phrase',
      myNotePrefix: (t) => `Ma note : ${t}`,
      ratings: ['À revoir', 'Difficile', 'Bien', 'Facile'],
      interval: { min: (n) => `${n} min`, hour: (n) => `${n} h`, day: (n) => `${n} j`, month: (n) => `${n} mois`, year: (n) => `${n} an` },
      sensesFail: 'Définitions indisponibles pour le moment.',
      savedNext: (dt) => `Enregistré · prochaine révision : ${dt}`,
      nextDue: 'Mot suivant',
      backStudy: 'Retour à Mon apprentissage',
      moreDue: 'D’autres mots attendent encore leur révision.',
      allDone: 'Toutes vos révisions du moment sont terminées.',
      saveReviewErr: 'Impossible d’enregistrer la révision.',
      backupIntro: 'Vos favoris, cartes FSRS, mots personnels et notes sont stockés localement. Utilisez « Exporter » puis « Fusionner » entre vos appareils ; « Restaurer » remplace entièrement les données actuelles.',
      backupAria: 'Choisir une sauvegarde Wordcloud',
      backupPickBtn: 'Choisir un fichier (.json)',
      backupNoFile: 'Aucun fichier sélectionné',
      backupPicked: (name) => `Fichier choisi : ${name}`,
      backupValid: (r, n, e) => `Sauvegarde valide : ${r} cartes, ${n} mots personnels, ${e} liens personnels.`,
      backupInvalid: 'Fichier illisible ou format incompatible.',
      backupMergeBtn: 'Fusionner (conserver la progression)',
      backupMerged: (res) => `Fusion réussie : +${res.addedStudy} / ${res.updatedStudy} cartes, +${res.addedPersonalNodes} mots, +${res.addedPersonalEdges} liens, +${res.addedNotes} notes.`,
      backupMergeErr: 'Échec de la fusion ; vos données sont intactes.',
      backupRestoreBtn: 'Restaurer (remplacer)',
      backupNeedExport: 'Exportez d’abord une sauvegarde actuelle avant de tout remplacer.',
      backupRestored: 'Sauvegarde restaurée.',
      backupRestoreErr: 'Échec de la restauration ; vos données sont intactes.',
      backupExportBtn: 'Exporter la sauvegarde',
      backupExported: 'Fichier de sauvegarde exporté.',
      backupExportErr: 'Échec de l’export.',
      gistHeading: 'Synchronisation sans serveur (GitHub Gist)',
      gistIntro: 'Synchronisez votre progression via un jeton personnel GitHub (portée gist), stocké uniquement dans ce navigateur. Laissez l’ID vide pour créer un Gist privé.',
      gistTokenLabel: 'Jeton GitHub',
      gistTokenPh: 'ghp_... ou github_pat_...',
      gistIdLabel: 'ID du Gist (à reporter sur votre autre appareil)',
      gistIdPh: 'Laisser vide pour créer lors du premier envoi',
      gistSyncBtn: 'Synchroniser (fusionner et envoyer)',
      gistPullBtn: 'Récupérer et fusionner',
      gistClearBtn: 'Effacer le jeton local',
      gistLastSynced: (dt) => `Dernière synchronisation : ${dt}`,
      gistNeedToken: 'Veuillez saisir un jeton personnel GitHub.',
      gistNeedId: 'Veuillez saisir l’ID du Gist avant de récupérer.',
      gistSyncing: 'Synchronisation avec GitHub Gist…',
      gistCreated: (id) => `Gist privé créé et envoyé (ID : ${id}). Reportez cet ID sur vos autres appareils.`,
      gistSynced: (res) => res
        ? `Synchronisation réussie : +${res.addedStudy} / ${res.updatedStudy} cartes fusionnées et envoyées.`
        : 'Progression envoyée sur votre Gist.',
      gistPulled: (res) => `Fusion depuis le Gist : +${res.addedStudy} / ${res.updatedStudy} cartes, +${res.addedPersonalNodes} mots personnels.`,
      gistCleared: 'Jeton GitHub et ID du Gist effacés de ce navigateur.',
      gistAuthErr: 'Jeton invalide ou permission gist manquante (401/403).',
      gistNotFoundErr: 'Gist introuvable ou fichier de synchronisation absent (404).',
      gistErr: 'Échec de la synchronisation Gist ; vérifiez votre connexion ou votre jeton.',
    },
    reader: {
      samples: ['A1 · Quotidien', 'A2 · Vie courante', 'B1 · Contexte'],
      recent: (n) => `Récent ${n}`,
      elisionTag: 'Élision',
      fnWordTag: 'Mot grammatical (hors nœuds lexicaux)',
      speakWord: '▷ Mot',
      speakSentence: '▷ Phrase',
      vocabHeading: (n) => `Mots lexicaux du passage · ${n}`,
      favUnmarked: (n) => `☆ Sauvegarder les nouveaux (${n})`,
      favAddTitle: 'Ajouter à l’étude',
      favRemoveTitle: 'Retirer des favoris',
      favSaved: '★ Favori',
      favLearn: '☆ Sauvegarder',
      openInMap: 'Ouvrir sur la carte',
      formLabel: (raw, det) => `Forme : ${raw}${det ? ` (${det})` : ''}`,
      noGloss: '',
      loadingDefs: 'Chargement des définitions…',
      emptyInput: 'Saisissez ou collez un texte français, ou choisissez un exemple ci-dessus.',
      analyzing: 'Analyse morphologique via Lexique 4…',
      analyzed: (n) => `${n} mots analysés. Touchez un mot surligné pour consulter sa définition et l’écouter.`,
      noMatches: 'Aucun mot lexical reconnu dans ce passage ; vous pouvez tout de même l’écouter.',
    },
    patterns: {
      eyebrow: 'Règles de dérivation · Démonette 2',
      title: 'Familles & affixes clés',
      highlightBtn: (label) => `Surligner « ${label} » sur la carte`,
      pairsCount: (shown, total) => shown < total ? `Exemples clés · ${shown} / ${total}` : `Exemples fréquents · ${total}`,
      pitfallsCount: (shown, total) => shown < total ? `Mises en garde · ${shown} / ${total}` : `Mises en garde · ${total}`,
      showAllBtn: (total) => `Tout voir (${total})`,
      showCompactBtn: 'Réduire',
      cautionLabel: 'Attention',
      openWordHint: 'Voir la famille',
      transparentBadge: 'Transparent',
      shiftedBadge: 'Glissé',
      opaqueBadge: 'Opaque',
      statsFiltered: (label, n) => `Règle · ${label} · ${n.toLocaleString('fr-CH')} mots`,
    },
  },
};

export function resolveInitialLang(searchStr = '', stored = '') {
  try {
    const params = new URLSearchParams(searchStr);
    const queryLang = (params.get('lang') || '').toLowerCase();
    if (SUPPORTED_LANGS.includes(queryLang)) return queryLang;
  } catch (_) {
    // Ignore malformed query string
  }
  const saved = String(stored || '').toLowerCase();
  if (SUPPORTED_LANGS.includes(saved)) return saved;
  return 'zh';
}

export function nextLang(current) {
  const idx = SUPPORTED_LANGS.indexOf(current);
  return SUPPORTED_LANGS[(idx + 1) % SUPPORTED_LANGS.length];
}

export function getMessages(lang) {
  return STRINGS[lang] || STRINGS.zh;
}

export function saveLang(lang) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, lang);
  } catch (_) {
    // Ignore storage failure
  }
}

export function loadSavedLang() {
  try {
    return typeof localStorage !== 'undefined' ? (localStorage.getItem(STORAGE_KEY) || '') : '';
  } catch (_) {
    return '';
  }
}
