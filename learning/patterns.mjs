const BLOCKED_LEMMAS = new Set(['con', 'connerie', 'merde', 'putain', 'salaud', 'cul', 'anus']);
const NOISY_PAIR_KEYS = new Set([
  'lire|lion', 'faire|faction', 'passer|passion', 'porter|portion',
  'mener|mention', 'venir|version', 'voir|vision', 'mettre|mission',
  'tendre|tension', 'tenir|teneur', 'sentir|sentence',
  'parler|parlement', 'ouvrir|ouvrage', 'gros|grossesse', 'petit|petitesse',
  'sûr|sûreté', 'autre|altérité', 'aller|allée', 'voir|vue',
  'cape|capable', 'couper|coupable', 'grève|gravier', 'fournir|prestation',
  'blesser|vulnérable', 'boire|potable', 'cour|courtiser',
  // Suppletive or strongly shifted Démonette pairs excluded from productive suffix rules
  'faute|coupable', 'toucher|tangible', 'compter|comptable', 'aimer|aimable',
  'publier|publicité', 'aveugle|cécité', 'vide|vacuité', 'égal|équité',
  'accepter|acception', 'peupler|population', 'aimer|amateur', 'abîme|abîmer',
  'altérer|désaltérer', 'brouiller|débrouiller', 'poudre|pulvériser',
  // Semantic-drift -ment adverbs excluded from transparent manner-adverb synthesis
  'actuel|actuellement', 'juste|justement', 'carré|carrément', 'forcé|forcément',
  'décidé|décidément', 'sensible|sensiblement', 'pratique|pratiquement',
  'propre|proprement', 'singulier|singulièrement', 'présent|présentement',
  'dernier|dernièrement', 'cher|chèrement',
]);

const CEFR_RANK = { A1: 0, A2: 1, B1: 2, B2: 3, C1: 4, C2: 5 };

function cleanPairOrder(edge, nodeById) {
  const parts = String(edge.direction || '').split('->');
  if (parts.length === 2 && nodeById.has(parts[0]) && nodeById.has(parts[1])) {
    return [nodeById.get(parts[0]), nodeById.get(parts[1]), true];
  }
  const a = nodeById.get(String(edge.a));
  const b = nodeById.get(String(edge.b));
  if (!a || !b) return [null, null, false];
  if (edge.relation === 'fam' && String(edge.label || '').includes('-ment')) {
    if (a.pos === 'ADJ' && b.pos === 'ADV') return [a, b, true];
    if (b.pos === 'ADJ' && a.pos === 'ADV') return [b, a, true];
  }
  if (edge.relation === 'fam' && a.pos === 'NOM' && b.pos === 'VER' && b.word.endsWith('er')) return [a, b, false];
  if (edge.relation === 'fam' && b.pos === 'NOM' && a.pos === 'VER' && a.word.endsWith('er')) return [b, a, false];
  return (a.freq || 0) >= (b.freq || 0) ? [a, b, false] : [b, a, false];
}

export const PATTERN_CATEGORIES = [
  {
    id: 'to_noun',
    zh: '动作变名词',
    fr: 'Verbe → Nom',
    rules: [
      {
        id: 'suffix:-ion',
        badge: '-tion / -ion',
        zh: '动词变“做这件事的动作或结果”',
        fr: 'Verbe → nom d’action ou de résultat',
        plainZh: '把动词变成对应的阴性名词（绝大多数以 -tion / -ation / -sion 结尾）。阅读时看到 -tion，先往前面找对应的动词词根。',
        plainFr: 'Transforme un verbe en nom féminin exprimant l’action ou son résultat (le plus souvent avec « -tion », « -ation » ou « -sion »).',
        cautionZh: '注意：部分词根会在加 -tion 前微调（如 expliquer → explication、réduire → réduction），只用来认词和串联，不要生拼词尾。',
        cautionFr: 'Le radical subit parfois une légère modification (ex. réduire → réduction). Utile pour reconnaître le lien, pas pour inventer un nom.',
        matchEdge: (e, from, to) => e.relation === 'fam'
          && (e.label === '后缀 · -ion' || e.label === '异形词族 · -ion')
          && from?.pos === 'VER' && to?.pos === 'NOM'
          && /(?:tion|sion|xion)$/.test(to?.word || ''),
      },
      {
        id: 'suffix:-ment-nom',
        badge: '动词 + -ment',
        badgeFr: 'Verbe + -ment',
        zh: '动词 + -ment 变阳性名词（易与副词混淆）',
        fr: 'Verbe + -ment → nom masculin',
        plainZh: '记住关键区分：加在动词后面的 -ment 会变成阳性名词（事件/结果），如 changer → changement；只有加在形容词阴性后面的才是副词。',
        plainFr: 'Point clé : ajouté à un verbe, « -ment » forme un nom masculin (changement), contrairement aux adverbes formés sur un adjectif.',
        cautionZh: '凡是动词 + -ment 变出的名词几乎全是阳性（le）。',
        cautionFr: 'Ces noms déverbaux en « -ment » sont presque toujours masculins.',
        matchEdge: (e, from, to) => e.relation === 'fam' && e.label === '后缀 · -ment' && from?.pos === 'VER' && to?.pos === 'NOM',
      },
      {
        id: 'suffix:-age',
        badge: '-age',
        zh: '动词变具体操作、过程或结果',
        fr: 'Verbe → opération ou résultat (-age)',
        plainZh: '常把具体日常动词变成阳性名词，表示操作过程或产物（如 passer → passage、voyager / nettoyage）。',
        plainFr: 'Forme un nom masculin désignant l’action concrète, la technique ou son résultat.',
        cautionZh: '同样绝大多数为阳性名词（le passage、le message）。',
        cautionFr: 'Les noms formés en « -age » sont presque tous masculins (sauf quelques exceptions comme plage, page, image).',
        matchEdge: (e, from, to) => e.relation === 'fam'
          && (e.label === '后缀 · -age' || e.label === '异形词族 · -age')
          && from?.pos === 'VER' && to?.pos === 'NOM',
      },
    ],
  },
  {
    id: 'agent',
    zh: '谁在做',
    fr: 'Agent',
    rules: [
      {
        id: 'suffix:-eur',
        badge: '-eur / -euse',
        zh: '表示“做这件事的人或机器/工具”',
        fr: 'Celui qui agit ou l’appareil (-eur)',
        plainZh: '从动词出发，加上 -eur（阴性常为 -euse 或 -rice），就能认出执行这个动作的人、职业或机器设备。',
        plainFr: 'À partir d’un verbe, « -eur » (fém. « -euse » ou « -rice ») désigne la personne qui agit ou l’appareil correspondant.',
        cautionZh: '注意少数形容词来源的 -eur（如 grand → grandeur）表示抽象性质，属于阴性名词。',
        cautionFr: 'Ne pas confondre avec « -eur » après adjectif (grandeur, lenteur), qui forme un nom féminin de qualité.',
        matchEdge: (e, from, to) => e.relation === 'fam' && (e.label === '后缀 · -eur' || e.label === '异形词族 · -eur') && to?.pos === 'NOM' && from?.pos === 'VER',
      },
      {
        id: 'suffix:-ier-iste',
        badge: '-ier / -iste',
        zh: '行业从业者、专才或容器',
        fr: 'Métier, spécialiste ou contenant (-ier / -iste)',
        plainZh: '加在名词后面衍生职业、角色或专门物品：-iste 多指专业人士或某派支持者（journaliste），-ier 常指职业、果树或器皿。',
        plainFr: 'Ajouté à un nom, « -iste » forme le spécialiste ou adepte ; « -ier / -ière » désigne souvent un métier, un arbre fruitier ou un récipient.',
        cautionZh: '-iste 词尾男女同形（un / une journaliste）；-ier 的阴性为 -ière。',
        cautionFr: '« -iste » est épicène (un/une journaliste) ; « -ier » devient « -ière » au féminin.',
        matchEdge: (e) => e.relation === 'fam' && ['后缀 · -ier', '后缀 · -iste', '后缀 · -ien'].includes(e.label),
      },
    ],
  },
  {
    id: 'to_adj',
    zh: '形容词',
    fr: 'Adjectifs',
    rules: [
      {
        id: 'suffix:-able',
        badge: '-able / -ible',
        zh: '动词 + -able =“可以被……的 / 值得……的”',
        fr: 'Verbe → « qui peut être … » (-able)',
        plainZh: '最透明高产的认词规律之一：看到动词后面接 -able（少数 -ible），通常就是“可以/值得被这样做的”（accepter → acceptable）。',
        plainFr: 'L’un des suffixes les plus réguliers : exprime la possibilité ou le caractère digne d’être fait (accepter → acceptable).',
        cautionZh: '常和否定前缀 in-/im- 连用成对出现：acceptable ↔ inacceptable、possible ↔ impossible。',
        cautionFr: 'Se combine très souvent avec « in-/im- » pour former l’antonyme (inacceptable, impossible).',
        matchEdge: (e, from, to) => e.relation === 'fam'
          && ['后缀 · -able', '异形词族 · -able', '异形词族 · -ible'].includes(e.label)
          && from?.pos === 'VER' && to?.pos === 'ADJ',
      },
      {
        id: 'suffix:-eux',
        badge: '-eux / -euse',
        zh: '充满某种事物或特质的形容词',
        fr: 'Plein de, caractérisé par (-eux)',
        plainZh: '名词后面接 -eux（阴性 -euse），表示“带有/充满这种东西或感觉的”（如 danger → dangereux、courage → courageux）。',
        plainFr: 'Forme des adjectifs signifiant « rempli de » ou « marqué par » (danger → dangereux). Féminin en « -euse ».',
        cautionZh: '发音规律很稳：阳性 -eux [-ø] 末尾 x 不发音，变阴性 -euse [-øz] 时读出 z 音。',
        cautionFr: 'À l’oral, le féminin en « -euse » fait entendre le [z] muet au masculin.',
        matchEdge: (e) => e.relation === 'fam' && (e.label === '后缀 · -eux' || e.label === '异形词族 · -eux'),
      },
      {
        id: 'suffix:-rel',
        badge: '-ique / -al / -el',
        zh: '“与……相关的 / 属于……领域的”',
        fr: 'Adjectifs relationnels (-ique / -al / -el)',
        plainZh: '把名词（或部分动词，常接 -if）变成关系/属性形容词，用来修饰主题、性质或领域（profession → professionnel、nature → naturel、agir → actif）。',
        plainFr: 'Permet de qualifier ce qui se rapporte au nom ou à l’action de base (profession → professionnel, musique → musical, agir → actif).',
        cautionZh: '-ique 男女同形；-al 阳性复数常变为 -aux（如 national → nationaux）。',
        cautionFr: '« -ique » est épicène ; les adjectifs en « -al » font généralement leur pluriel masculin en « -aux ».',
        matchEdge: (e, from, to) => e.relation === 'fam'
          && ['后缀 · -ique', '后缀 · -al', '后缀 · -el', '后缀 · -aire', '后缀 · -if'].includes(e.label)
          && (to?.pos === 'ADJ' || from?.pos === 'ADJ'),
      },
    ],
  },
  {
    id: 'concept',
    zh: '抽象性质',
    fr: 'Qualité',
    rules: [
      {
        id: 'suffix:-ité',
        badge: '-ité / -té',
        zh: '把“……的”形容词抽成“……性 / 这件事”',
        fr: 'Adjectif → nom féminin de qualité (-ité)',
        plainZh: '只要认识形容词，加上 -ité / -té 就变成对应的抽象阴性名词（libre → liberté、capable → capacité）。',
        plainFr: 'Transforme un adjectif en nom féminin abstrait exprimant cette qualité (libre → liberté, possible → possibilité).',
        cautionZh: '留心少数字词义已经窄化或漂移（如 public「公开的」→ publicité 多指「广告」）。',
        cautionFr: 'Attention à certains glissements de sens : « publicité » désigne aujourd’hui surtout la réclame.',
        matchEdge: (e, from, to) => e.relation === 'fam'
          && ['后缀 · -ité', '后缀 · -té', '异形词族 · -ité'].includes(e.label)
          && from?.pos === 'ADJ' && to?.pos === 'NOM',
      },
      {
        id: 'suffix:-esse',
        badge: '-esse / -eur',
        zh: '另一组形容词变性质名词的常用词尾',
        fr: 'Autres noms de qualité (-esse / -eur)',
        plainZh: '一部分核心高频形容词用 -esse 或 -eur 变抽象名词（riche → richesse、grand → grandeur、lent → lenteur），全为阴性。',
        plainFr: 'Quelques adjectifs courants forment leur nom abstrait féminin avec « -esse » (richesse) ou « -eur » (grandeur, lenteur).',
        cautionZh: '不要与动词 + -eur（表示人或机器）混淆：grandeur 是性质（阴性），travailleur 是人（阳性）。',
        cautionFr: 'Ces noms dérivés d’adjectifs sont féminins (la lenteur), contrairement aux noms d’agents dérivés de verbes.',
        matchEdge: (e, from, to) => e.relation === 'fam'
          && (e.label === '后缀 · -esse' || e.label === '后缀 · -eur')
          && from?.pos === 'ADJ' && to?.pos === 'NOM',
      },
    ],
  },
  {
    id: 'to_verb_adv',
    zh: '动与副词',
    fr: 'Verbe & adv.',
    rules: [
      {
        id: 'conversion:-er',
        badge: '名词 ↔ -er 动词',
        badgeFr: 'Nom ↔ Verbe (-er)',
        zh: '共用同一词干的“事物 ↔ 动作”词性转换',
        fr: 'Conversion directe nom ↔ verbe (-er)',
        plainZh: '法语里大批高频名词与第一组 -er 动词共用词干（travail ↔ travailler、note ↔ noter、guide ↔ guider），认出一个就能顺手认出另一个。',
        plainFr: 'De nombreux couples nom / verbe en « -er » partagent le même radical (travail ↔ travailler, note ↔ noter).',
        cautionZh: '重要边界：这是“看词猜亲戚”的高效线索，切忌自己随便把任意名词加 -er 造动词（比如 livre 是书，livrer 却是“递送”）。',
        cautionFr: 'À utiliser pour relier des mots déjà vus, jamais pour fabriquer un verbe au hasard (ex. livre ≠ livrer).',
        matchEdge: (e, from, to) => {
          if (e.relation !== 'fam' || !from || !to) return false;
          if (from.word === to.word) return false;
          const isConv = ['词性转换', '名词 → -er 动词', '缩写与同族动词', '-ier / 变动词', '名词 ↔ 动词', '同源名词与动词'].includes(e.label) || e.subtype === 'conversion';
          if (!isConv) return false;
          const ver = from.pos === 'VER' ? from : (to.pos === 'VER' ? to : null);
          const nom = from.pos === 'NOM' ? from : (to.pos === 'NOM' ? to : null);
          return Boolean(ver && nom && ver.word.endsWith('er'));
        },
      },
      {
        id: 'suffix:-iser',
        badge: '-iser / -ifier',
        zh: '把名词/形容词变成“使成为…… / ……化”动词',
        fr: 'Rendre … / transformer en … (-iser)',
        plainZh: '在形容词或名词后加 -iser（少数 -ifier），表示“使具有某种状态或进行该动作”（moderne → moderniser、organiser、utiliser）。',
        plainFr: 'Forme des verbes réguliers du 1er groupe signifiant « rendre tel » ou « mettre en œuvre ».',
        cautionZh: '全部属于规则的第一组 -er 动词。',
        cautionFr: 'Tous ces verbes suivent la conjugaison régulière du 1er groupe en « -er ».',
        matchEdge: (e) => e.relation === 'fam' && ['后缀 · -iser', '后缀 · -ifier', '异形词族 · -iser'].includes(e.label),
      },
      {
        id: 'suffix:-ment-adv',
        badge: '形容词 + -ment',
        badgeFr: 'Adj. + -ment',
        zh: '形容词变“……地”方式副词',
        fr: 'Adjectif féminin + -ment → adverbe',
        plainZh: '规律最清晰：先取形容词的阴性形式，再加上 -ment（lent → lente → lentement、naturel → naturelle → naturellement）。',
        plainFr: 'Prendre l’adjectif au féminin et ajouter « -ment » (lent → lente → lentement) ; à l’e muet, ajout direct (rapide → rapidement).',
        cautionZh: '少数词汇带不规则词干或转义：如 doux → douce → doucement；actuellement 表示“目前”，不是“实际上”。',
        cautionFr: 'Quelques faux amis : « actuellement » signifie « en ce moment », et non « en fait ».',
        matchEdge: (e, from, to) => e.relation === 'fam' && (String(e.label || '').includes('-ment') && (to?.pos === 'ADV' || from?.pos === 'ADV')),
      },
    ],
  },
  {
    id: 'prefix_pitfall',
    zh: '前缀与避坑',
    fr: 'Préfixes & pièges',
    rules: [
      {
        id: 'prefix:re-',
        badge: 're-',
        zh: '再一次、重新或回到原状',
        fr: 'Répétition ou retour (re- / r-)',
        plainZh: '动词前加 re-（元音前常为 r-），核心意思就是“再做一次 / 恢复原样”（prendre → reprendre、lire → relire、connaître → reconnaître）。',
        plainFr: 'Indique la répétition ou le retour en arrière (reprendre, relire, revenir). Devient souvent « r- » devant une voyelle.',
        cautionZh: '少数词已经引申出新义，如 tenir（拿住）→ retenir 常指“记住”，assurer → rassurer 指“安慰”。',
        cautionFr: 'Certains composés ont glissé (ex. retenir = mémoriser ; rassurer = apaiser).',
        matchEdge: (e) => e.relation === 'fam' && ['前缀 · re-', 're- 前缀'].includes(e.label),
      },
      {
        id: 'prefix:dé-',
        badge: 'dé- / dés-',
        zh: '撤销、去掉或向反方向做',
        fr: 'Annulation ou mouvement inverse (dé-)',
        plainZh: '把原动词或名词变成相反动作或“去除某物”（faire → défaire、charger → décharger）。元音前常写作 dés-。',
        plainFr: 'Marque le contraire, le retrait ou l’annulation (faire → défaire, placer → déplacer). Devient « dés- » devant voyelle.',
        cautionZh: '注意辨别真前缀与本来就以 dé- 开头的独立词（如 demander、décrire 不是 dé- 否定）。',
        cautionFr: 'Ne pas confondre avec des verbes commençant simplement par « dé- » (ex. demander, décrire).',
        matchEdge: (e) => e.relation === 'fam' && ['前缀 · dé1-', '前缀 · dé2-'].includes(e.label),
      },
      {
        id: 'prefix:in-',
        badge: 'in- / im-',
        zh: '形容词前加前缀变否定反义',
        fr: 'Négation d’adjectif (in- / im- / il- / ir-)',
        plainZh: '最省力记反义词的方式：possible → impossible（注意 b/p 前变 im-）、capable → incapable、juste → injuste。',
        plainFr: 'Inverse le sens de l’adjectif : « im- » devant b/p/m (impossible), « il- » devant l, « ir- » devant r.',
        cautionZh: '别和表示“进入/向内”的动词前缀 in- 混为一谈。',
        cautionFr: 'Ne pas confondre avec le préfixe spatial « in- » (entrer dans) dans certains verbes.',
        matchEdge: (e) => e.relation === 'fam' && e.label === '前缀 · in-',
      },
      {
        id: 'pitfalls',
        badge: '⚠ 防猜错',
        badgeFr: '⚠ Pièges',
        zh: '长相很像但意思已经跑偏（不可硬套）',
        fr: 'Même famille, sens glissé ou opaque',
        plainZh: '学构词最怕“见尾瞎猜”：这里集中列出已经审校过的词义偏移与不可直推同源词对，帮你提前把坑踩明。',
        plainFr: 'Regroupe les paires issues de la même racine dont le sens moderne a glissé ou s’est spécialisé : à mémoriser sans deviner.',
        cautionZh: '这类词看清历史/构词桥梁后单独记忆最稳。',
        cautionFr: 'Comprendre le pont historique aide à retenir ces glissements sans faire de contresens.',
        isPitfallList: true,
        matchEdge: () => false,
      },
    ],
  },
];

export const ALL_PATTERN_RULES = PATTERN_CATEGORIES.flatMap((c) => c.rules);

export function findPatternRule(ruleId) {
  return ALL_PATTERN_RULES.find((r) => r.id === ruleId) || null;
}

function findAdjForMentAdv(advWord, adjByWord) {
  if (!advWord.endsWith('ment') || advWord.length < 6) return null;
  const stem = advWord.slice(0, -4);
  const candidates = [];
  if (stem.endsWith('e')) {
    candidates.push(stem);
    const base = stem.slice(0, -1);
    candidates.push(base);
    if (base.endsWith('ll') || base.endsWith('nn') || base.endsWith('tt') || base.endsWith('ss')) {
      candidates.push(base.slice(0, -1));
    }
    if (base.endsWith('s')) candidates.push(`${base.slice(0, -1)}x`);
    if (base.endsWith('v')) candidates.push(`${base.slice(0, -1)}f`);
    if (base.endsWith('qu')) candidates.push(`${base.slice(0, -2)}c`);
    if (base.endsWith('ch')) candidates.push(base.slice(0, -1));
    if (base.endsWith('èr')) candidates.push(`${base.slice(0, -2)}er`);
    if (base.endsWith('èt')) candidates.push(`${base.slice(0, -2)}et`);
    if (base.endsWith('c')) candidates.push(`${base.slice(0, -1)}x`);
  } else {
    candidates.push(stem);
    if (stem.endsWith('am')) candidates.push(`${stem.slice(0, -2)}ant`);
    if (stem.endsWith('em')) candidates.push(`${stem.slice(0, -2)}ent`);
    if (stem.endsWith('é')) candidates.push(`${stem.slice(0, -1)}e`);
  }
  for (const c of candidates) {
    if (adjByWord.has(c)) return adjByWord.get(c);
  }
  return null;
}

function synthesizedMentAdvPairs(nodeById) {
  if (!nodeById) return [];
  const adjByWord = new Map();
  const advNodes = [];
  for (const node of nodeById.values()) {
    if (!node || BLOCKED_LEMMAS.has(node.word)) continue;
    if (node.pos === 'ADJ' && !adjByWord.has(node.word)) adjByWord.set(node.word, node);
    else if (node.pos === 'ADV' && node.word.endsWith('ment')) advNodes.push(node);
  }
  const pairs = [];
  for (const adv of advNodes) {
    const adj = findAdjForMentAdv(adv.word, adjByWord);
    if (adj && adj.word !== adv.word) {
      pairs.push({ from: adj, to: adv, directed: true, edge: null });
    }
  }
  return pairs;
}

export function patternNodeIdsForRule(ruleId, { edges, nodeById, familyInsights }) {
  const rule = findPatternRule(ruleId);
  if (!rule) return new Set();
  const ids = new Set();
  if (rule.isPitfallList) {
    for (const item of familyInsights || []) {
      if (item.alignment === 'shifted' || item.alignment === 'opaque') {
        ids.add(String(item.a));
        ids.add(String(item.b));
      }
    }
    return ids;
  }
  for (const e of edges || []) {
    const [from, to] = cleanPairOrder(e, nodeById);
    if (!from || !to || from.word === to.word) continue;
    if (BLOCKED_LEMMAS.has(from.word) || BLOCKED_LEMMAS.has(to.word)) continue;
    if (NOISY_PAIR_KEYS.has(`${from.word}|${to.word}`) || NOISY_PAIR_KEYS.has(`${to.word}|${from.word}`)) continue;
    if (rule.matchEdge(e, from, to)) {
      ids.add(from.id);
      ids.add(to.id);
    }
  }
  if (rule.id === 'suffix:-ment-adv') {
    const shiftKeys = new Set(
      (familyInsights || [])
        .filter((x) => x.alignment === 'shifted' || x.alignment === 'opaque')
        .flatMap((x) => {
          const a = nodeById.get(String(x.a))?.word;
          const b = nodeById.get(String(x.b))?.word;
          return a && b ? [`${a}|${b}`, `${b}|${a}`] : [];
        })
    );
    for (const { from, to } of synthesizedMentAdvPairs(nodeById)) {
      if (NOISY_PAIR_KEYS.has(`${from.word}|${to.word}`) || NOISY_PAIR_KEYS.has(`${to.word}|${from.word}`)) continue;
      if (shiftKeys.has(`${from.word}|${to.word}`)) continue;
      ids.add(from.id);
      ids.add(to.id);
    }
  }
  return ids;
}

export function setupPatternsExplorer({
  edges,
  getEdges,
  nodeById,
  familyInsights,
  getFamilyInsights,
  gloss,
  posLabel,
  speak,
  go,
  highlightPattern,
  getUi,
}) {
  const dialog = document.querySelector('#patterns-dialog');
  const body = dialog?.querySelector('[data-patterns-body]');
  const statusEl = dialog?.querySelector('[data-patterns-status]');
  const closeBtn = dialog?.querySelector('[data-patterns-close]');

  let activeCatId = PATTERN_CATEGORIES[0].id;
  let activeRuleId = PATTERN_CATEGORIES[0].rules[0].id;
  let showAllPairs = false;

  const ui = () => getUi?.() || {};
  const pt = () => ui().patterns || {};
  const lang = () => (ui().lang === 'fr' ? 'fr' : 'zh');

  function currentInsights() {
    return (typeof getFamilyInsights === 'function' ? getFamilyInsights() : familyInsights) || [];
  }

  function currentEdges() {
    return (typeof getEdges === 'function' ? getEdges() : edges) || [];
  }

  function insightShiftSet() {
    return new Set(
      currentInsights()
        .filter((x) => x.alignment === 'shifted' || x.alignment === 'opaque')
        .flatMap((x) => {
          const a = nodeById.get(String(x.a))?.word;
          const b = nodeById.get(String(x.b))?.word;
          return a && b ? [`${a}|${b}`, `${b}|${a}`] : [];
        })
    );
  }

  function pairsForRule(rule) {
    if (!rule || rule.isPitfallList) return [];
    const shiftKeys = insightShiftSet();
    const seen = new Set();
    const out = [];
    const candidates = [];
    for (const e of currentEdges()) {
      const [from, to, directed] = cleanPairOrder(e, nodeById);
      if (!from || !to || from.word === to.word) continue;
      if (!rule.matchEdge(e, from, to)) continue;
      candidates.push({ from, to, directed, edge: e });
    }
    if (rule.id === 'suffix:-ment-adv') {
      candidates.push(...synthesizedMentAdvPairs(nodeById));
    }
    for (const { from, to, directed, edge: e } of candidates) {
      if (BLOCKED_LEMMAS.has(from.word) || BLOCKED_LEMMAS.has(to.word)) continue;
      if (NOISY_PAIR_KEYS.has(`${from.word}|${to.word}`) || NOISY_PAIR_KEYS.has(`${to.word}|${from.word}`)) continue;
      if (shiftKeys.has(`${from.word}|${to.word}`)) continue;
      const key = `${from.word}|${to.word}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const rFrom = CEFR_RANK[from.level] ?? 4;
      const rTo = CEFR_RANK[to.level] ?? 4;
      const hasBothGloss = Number(Boolean(gloss(from) && gloss(to)));
      const featuredMent = rule.id === 'suffix:-ment-adv' && (key === 'lent|lentement' || key === 'rapide|rapidement') ? 50 : 0;
      const score = featuredMent + (hasBothGloss * 25) + (20 - Math.max(rFrom, rTo) * 4 - Math.min(rFrom, rTo)) + Math.log10(((from.freq || 1) + (to.freq || 1)) + 1);
      out.push({ from, to, directed, score, edge: e });
    }
    out.sort((a, b) => b.score - a.score || a.from.word.localeCompare(b.from.word, 'fr'));
    return out;
  }

  function makeSpkBtn(text) {
    const spk = document.createElement('button');
    spk.type = 'button';
    spk.className = 'word-action pattern-spk-btn';
    spk.textContent = '▷';
    spk.setAttribute('aria-label', text);
    spk.onclick = () => speak?.(text, spk, statusEl);
    return spk;
  }

  function render() {
    if (!dialog || !body) return;
    const isFr = lang() === 'fr';
    const msg = pt();
    const cat = PATTERN_CATEGORIES.find((c) => c.id === activeCatId) || PATTERN_CATEGORIES[0];
    const rule = cat.rules.find((r) => r.id === activeRuleId) || cat.rules[0];
    activeRuleId = rule.id;

    // 1. Clean single-row category selector matching Reader's sample strip
    const catRow = document.createElement('div');
    catRow.className = 'study-actions pattern-cats';
    for (const c of PATTERN_CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `word-action${c.id === cat.id ? ' is-active' : ''}`;
      btn.textContent = isFr ? c.fr : c.zh;
      btn.setAttribute('aria-pressed', String(c.id === cat.id));
      btn.onclick = () => {
        activeCatId = c.id;
        activeRuleId = c.rules[0].id;
        showAllPairs = false;
        render();
      };
      catRow.append(btn);
    }

    // 2. Reader-style two-column split: left white rule list + right warm #f7f4ec inspector
    const split = document.createElement('div');
    split.className = 'reader-split pattern-split';

    const ruleList = document.createElement('div');
    ruleList.className = 'reader-passage pattern-rule-list pattern-pills';
    for (const r of cat.rules) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pattern-rule-opt${r.id === rule.id ? ' active' : ''}`;
      btn.setAttribute('aria-pressed', String(r.id === rule.id));
      const badge = document.createElement('strong');
      badge.textContent = isFr ? (r.badgeFr || r.badge) : r.badge;
      const summary = document.createElement('small');
      summary.textContent = isFr ? r.fr : r.zh;
      btn.append(badge, summary);
      btn.onclick = () => {
        activeRuleId = r.id;
        showAllPairs = false;
        render();
      };
      ruleList.append(btn);
    }

    const card = document.createElement('div');
    card.className = 'reader-inspector pattern-card';
    const head = document.createElement('div');
    head.className = 'reader-card-head';
    const title = document.createElement('h3');
    title.textContent = isFr ? (rule.badgeFr || rule.badge) : rule.badge;
    const sub = document.createElement('span');
    sub.className = 'reader-meta';
    sub.textContent = isFr ? rule.fr : rule.zh;
    head.append(title, sub);

    const plain = document.createElement('p');
    plain.className = 'pattern-plain';
    plain.textContent = isFr ? rule.plainFr : rule.plainZh;

    const caution = document.createElement('p');
    caution.className = 'pattern-caution';
    caution.textContent = `${msg.cautionLabel || (isFr ? 'Attention' : '留意')} · ${isFr ? rule.cautionFr : rule.cautionZh}`;

    const actions = document.createElement('div');
    actions.className = 'study-actions';
    const hlBtn = document.createElement('button');
    hlBtn.type = 'button';
    hlBtn.className = 'primary-button';
    const displayBadge = isFr ? (rule.badgeFr || rule.badge) : rule.badge;
    hlBtn.textContent = msg.highlightBtn ? msg.highlightBtn(displayBadge) : displayBadge;
    hlBtn.onclick = () => {
      dialog.close();
      highlightPattern?.(rule.id, displayBadge);
    };
    actions.append(hlBtn);

    card.append(head, plain, caution, actions);
    split.append(ruleList, card);

    // 3. Reader-style spacious vocab grid below (6–9 curated items by default, expandable)
    const listWrap = document.createElement('div');
    listWrap.className = 'reader-vocab pattern-vocab';

    const itemsAll = rule.isPitfallList
      ? currentInsights().filter((x) => x.alignment === 'shifted' || x.alignment === 'opaque')
      : pairsForRule(rule);
    const limit = showAllPairs ? Math.min(itemsAll.length, 24) : 9;
    const shownItems = itemsAll.slice(0, limit);

    const listHead = document.createElement('div');
    listHead.className = 'pattern-vocab-head';
    const headTitle = document.createElement('h3');
    headTitle.textContent = rule.isPitfallList
      ? (msg.pitfallsCount ? msg.pitfallsCount(shownItems.length, itemsAll.length) : `${itemsAll.length}`)
      : (msg.pairsCount ? msg.pairsCount(shownItems.length, itemsAll.length) : `${itemsAll.length}`);
    listHead.append(headTitle);

    if (itemsAll.length > 9) {
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'pattern-more-link';
      moreBtn.textContent = showAllPairs
        ? (msg.showCompactBtn || (isFr ? 'Réduire' : '收起只看精选'))
        : (msg.showAllBtn ? msg.showAllBtn(Math.min(itemsAll.length, 24)) : `+ ${itemsAll.length}`);
      moreBtn.onclick = () => {
        showAllPairs = !showAllPairs;
        render();
      };
      listHead.append(moreBtn);
    }
    listWrap.append(listHead);

    const grid = document.createElement('div');
    grid.className = 'reader-vocab-grid pattern-vocab-grid';

    if (rule.isPitfallList) {
      for (const item of shownItems) {
        const a = nodeById.get(String(item.a));
        const b = nodeById.get(String(item.b));
        if (!a || !b) continue;
        const wrap = document.createElement('div');
        wrap.className = 'reader-vocab-item pattern-vocab-item';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'relation-item';
        const pairTitle = document.createElement('strong');
        pairTitle.lang = 'fr';
        pairTitle.textContent = `${a.word} → ${b.word}`;
        const alignTag = document.createElement('span');
        alignTag.className = `align-pill align-${item.alignment}`;
        alignTag.textContent = item.alignment === 'opaque' ? (msg.opaqueBadge || '不可猜') : (msg.shiftedBadge || '词义偏移');
        const noteEl = document.createElement('small');
        noteEl.textContent = isFr ? item.note_fr : item.note_zh;
        btn.append(pairTitle, alignTag, noteEl);
        btn.onclick = () => { dialog.close(); go?.(a.id); };
        wrap.append(btn, makeSpkBtn(`${a.word}, ${b.word}`));
        grid.append(wrap);
      }
    } else {
      for (const { from, to, directed } of shownItems) {
        const wrap = document.createElement('div');
        wrap.className = 'reader-vocab-item pattern-vocab-item';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'relation-item';
        const arrow = directed ? '→' : '↔';
        const g1 = !isFr ? gloss(from) : '';
        const g2 = !isFr ? gloss(to) : '';
        const strongEl = document.createElement('strong');
        strongEl.lang = 'fr';
        strongEl.textContent = `${from.word} ${arrow} ${to.word}`;
        const smallEl = document.createElement('small');
        smallEl.textContent = (g1 || g2) ? `${g1 || '—'} ${arrow} ${g2 || '—'}` : (msg.openWordHint || 'Ouvrir');
        btn.append(strongEl, smallEl);
        btn.onclick = () => { dialog.close(); go?.(from.id); };
        wrap.append(btn, makeSpkBtn(`${from.word}. ${to.word}`));
        grid.append(wrap);
      }
    }
    listWrap.append(grid);
    body.replaceChildren(catRow, split, listWrap);
  }

  function open(initialRuleId) {
    if (!dialog) return;
    showAllPairs = false;
    if (initialRuleId) {
      for (const c of PATTERN_CATEGORIES) {
        if (c.rules.some((r) => r.id === initialRuleId)) {
          activeCatId = c.id;
          activeRuleId = initialRuleId;
          break;
        }
      }
    }
    if (statusEl) statusEl.textContent = '';
    render();
    if (!dialog.open) dialog.showModal();
  }

  closeBtn?.addEventListener('click', () => dialog?.close());
  dialog?.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  return {
    open,
    refreshLang: () => { if (dialog?.open) render(); },
  };
}
