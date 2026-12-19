// Learner-facing lookup policy. Source definitions and projects' illustrative
// notes are deliberately separate: a word-level gloss is never a sense decision.
export function previewMeaning(node, { language, learner, curated, includeUnaligned = false } = {}) {
  if (node.personal) return node.gloss && (language !== 'fr' || !/\p{Script=Han}/u.test(node.gloss))
    ? { text: node.gloss, kind: 'personal' } : null;
  if (language === 'fr') return null;
  if (learner?.gloss_zh_short && learner.entry_rank != null && learner.sense_number != null) {
    return { text: learner.gloss_zh_short, kind: 'sense', learner };
  }
  if (curated?.zh) return { text: curated.zh, kind: 'curated' };
  return includeUnaligned && node.gloss ? { text: node.gloss, kind: 'unaligned' } : null;
}

export const lexicalLabels = {
  zh: {
    learner: '一种用法 · 不是所有义项', curated: '常见义 · 不等于句中义', unaligned: '原始词典提示 · 词性及义项未对齐',
    context: '此处的用法', unsolved: '未能确定句中义。以下是这个词的可能义项。',
    choose: '有几个可能的词条。根据句子选一个词条，不必先接受默认解释。',
    candidate: '可能的词条', manual: '手动选择；不代表已确定句中义。',
    components: '未找到整个复合词；下面只是组成部分，不能当作整词释义。',
    source: '法语词典释义', noSource: '暂无可显示的法语来源义项。', seeOther: n => `查看其他 ${n} 个义项`,
    review: '对比用法', also: '其他词性', adjacent: '用法相邻，不等同于同义或反义',
    examples: '用法例句 · 本站编写', examplesNone: '比较用法',
  },
  fr: {
    learner: 'Un emploi parmi plusieurs', curated: 'Sens courant, pas forcément celui du passage', unaligned: 'Indice brut, non aligné sur un sens',
    context: 'Emploi dans cette phrase', unsolved: 'Le sens de ce passage reste incertain. Voici les sens possibles.',
    choose: 'Plusieurs entrées sont possibles. Choisissez celle qui convient à la phrase.',
    candidate: 'Entrées possibles', manual: 'Entrée choisie manuellement ; le sens du passage reste incertain.',
    components: 'Le composé n’est pas reconnu ; ses éléments ne définissent pas le mot entier.',
    source: 'Définitions françaises', noSource: 'Aucune définition française disponible.', seeOther: n => `Voir les ${n} autres sens`,
    review: 'Comparer les emplois', also: 'Autres catégories', adjacent: 'Emplois liés, sans être des synonymes ou des antonymes',
    examples: 'Exemples rédigés pour le site', examplesNone: 'Comparer les emplois',
  },
};

export function lexicalCopy(lang) { return lexicalLabels[lang] || lexicalLabels.zh; }

const WORD = /^[\p{L}\p{M}]+(?:[-’'][\p{L}\p{M}]+)*$/u;
const normalize = s => String(s).normalize('NFC').toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
const covers = (re, token) => re == null || re.test(token || '');

// `at` must match the clicked surface form and the left/right span is local to
// that occurrence. We abstain outside these unambiguous constructions; these
// are pedagogical usage explanations, not replacements for source definitions.
const RULES = [
  ['critique|ADJ', /^critiques?$/, /^points?$/, null, '数学：临界点里的“临界”', 'En mathématiques : critique dans « point critique ».'],
  ['critique|NOM', /^critiques?$/, null, /^(?:de (?:ce |du |la |l')?|du |d')?(?:films?|livres?|romans?|spectacles?)\b/, '评论文章，例如影评、书评', 'Un article qui donne un avis sur une œuvre.', 1, '2'],
  ['critique|ADJ', /^critiques?$/, /^(?:situation|situations|état|états|moments?)$/, null, '危急的；关键的', 'Grave ou décisif, selon la situation.'],
  ['critique|NOM', /^critiques?$/, /^(?:une|des|les|ces|cette)$/, /^(?:constructives?|négatives?|sévères?|injustes?)\b/, '批评；评价', 'Un jugement sur les qualités ou les défauts.', 1, '4'],
  ['savoir|NOM', /^savoirs?$/, /^(?:le|un|ce|mon|son|les|des|ses|ces)$/, null, '知识；所掌握的知识', 'Des connaissances acquises.', 1, '1'],
  ['savoir|VER', /^(?:sais|sait|savons|savez|savent|savoir|savais|savait|savaient|saura|saurai)$/, null, /^(?:(?:la|une) réponse|que |qu'|comment |où |pourquoi |qui |quand )/, '知道某个信息，或知道怎样做', 'Être informé d’un fait ou de la façon de faire.', 1, '1'],
  ['savoir|VER', /^(?:sais|sait|savons|savez|savent|savoir|savais|savait|savaient)$/, null, /^(?:nager|lire|écrire|conduire|cuisiner|compter|dessiner|skier|utiliser|programmer)\b/, '会做；掌握某项技能', 'Être capable de faire quelque chose parce qu’on l’a appris.', 1, '3'],
  ['connaître|VER', /^(?:connais|connaît|connaissons|connaissez|connaissent|connaître|connaissais|connaissait)$/, null, /^(?:fribourg|berne|paris|(?:bien )?(?:cette ville|ce quartier|ce chemin|la région|cet endroit))\b/, '熟悉这个地方或路线', 'Être familier avec un lieu ou un trajet.', 1, '1'],
  ['connaître|VER', /^(?:connais|connaît|connaissons|connaissez|connaissent|connaître|connaissais|connaissait)$/, null, /^(?:paul|marie|(?:bien )?(?:le professeur|la professeure|ton frère|ta sœur|cette personne))\b/, '认识这个人', 'Connaître cette personne, l’avoir déjà rencontrée.', 1, '5'],
  ['accéder|VER', /^(?:accéder|accède|accèdes|accèdent|accédons|accédez|accédé|accédait)$/, null, /^(?:au (?:fichier|dossier|site|compte|bâtiment)|à (?:la plateforme|la salle|un compte|ce dossier|cet espace|son compte)|aux (?:documents|données|locaux))\b/, '进入；访问（地点、页面或资源）', 'Entrer dans un lieu ou pouvoir consulter une ressource.', 1, '1'],
  ['accéder|VER', /^(?:accéder|accède|accèdes|accèdent|accédons|accédez|accédé)$/, null, /^(?:à (?:ma|ta|sa|votre|leur|cette|la) demande|aux demandes)\b/, '同意请求；应允', 'Accepter la demande.', 1, '3'],
  ['accès|NOM', /^accès$/, /^(?:un|d'|l'|cet|son|mon|ton|des|sans)$/, /^(?:au |aux |à )/, '进入或使用的权限／途径', 'Possibilité ou droit d’entrer ou de consulter une ressource.', 1, '1'],
  ['obtenir|VER', /^(?:obtenir|obtiens|obtient|obtenons|obtenez|obtiennent|obtenu|obtiendra|obtiendrez)$/, null, /^(?:un (?:accès|diplôme|résultat|justificatif|rendez-vous)|(?:l'|une )autorisation|une (?:réponse|bourse|place)|le (?:document|permis|résultat))\b/, '获得；拿到申请、努力或操作的结果', 'Recevoir ou arriver à avoir ce que l’on cherche.', 1, '1'],
  ['fonction|NOM', /^fonctions?$/, null, /^(?:affines?|linéaires?|dérivables?|croissantes?|décroissantes?|exponentielles?|polynomiales?|trigonométriques?)\b/, '数学：函数', 'En mathématiques : une fonction.', 1, '6'],
  ['fonction|NOM', /^fonctions?$/, /^(?:une|la|cette|un|les|des)$/, /^(?:javascript|python|récursives?|qui renvoi(?:e|ent))\b/, '编程：函数（返回结果的子程序）', 'En programmation : un sous-programme qui renvoie une valeur.', 1, '9'],
];

function neighboringText(tokens, index, step) {
  const out = [];
  for (let j = index + step; j >= 0 && j < tokens.length && out.length < 7; j += step) {
    const part = tokens[j];
    if (part.sentenceIndex !== tokens[index].sentenceIndex || /[,;:()«»"“”。；，]/u.test(part.raw)) break;
    if (part.isWord || part.isElision) out.push(normalize(part.raw));
    else if (!/^\s*$/u.test(part.raw)) break;
  }
  if (step < 0) out.reverse();
  return out.join(' ').replace(/' /g, "'").trim();
}

export function contextUsage(tokens, index) {
  const surface = normalize(tokens[index]?.raw || '');
  if (!WORD.test(surface)) return null;
  const left = neighboringText(tokens, index, -1).split(' ').at(-1) || '';
  const right = neighboringText(tokens, index, 1);
  const matches = RULES.filter(([, at, before, after, zh]) =>
    zh && at.test(surface) && covers(before, left) && covers(after, right));
  if (matches.length !== 1) return null;
  const [key, , , , zh, fr, entry, sense] = matches[0];
  return { key, zh, fr, entry, sense };
}

export const lexemeKey = (node) => `${normalize(node.word)}|${node.pos}`;

export function chooseCandidate({ candidates, usage, posHint, surface }) {
  if (usage) {
    const idx = candidates.findIndex(({ node, component }) => !component && lexemeKey(node) === usage.key);
    if (idx !== -1) return { index: idx, usage };
  }
  if (candidates.length === 1 && !candidates[0].component) return { index: 0, usage: null };
  if (posHint) {
    const exactPos = candidates.map((c, index) => ({ ...c, index }))
      .filter(({ node, component, form }) => !component && node.pos === posHint &&
        normalize(form || node.word) === normalize(surface));
    // A grammatical signal can establish an entry, not its meaning.
    if (exactPos.length === 1) return { index: exactPos[0].index, usage: null };
  }
  return { index: -1, usage: null };
}

// Only reorder if a construction has a known exact source sense; never select
// a definition by an array index or rely on the source's order as evidence.
export function listSourceSenses(groups = [], usage, rank = () => 0) {
  const rows = groups.flatMap(group => (group.senses || []).filter(s => s.definition)
    .map(s => ({ ...s, entry: Number(group.entry), sourceUrl: group.sourceUrl })))
    .sort((a, b) => rank(a) - rank(b));
  const matching = usage?.entry != null && usage?.sense != null ? rows
    .find(s => s.entry === usage.entry && String(s.number) === String(usage.sense)) : null;
  return matching ? [matching, ...rows.filter(s => s !== matching)] : rows;
}
