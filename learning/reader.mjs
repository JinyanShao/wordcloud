import { chooseCandidate, contextUsage, lexicalCopy, lexemeKey, listSourceSenses } from './lexical-policy.mjs?v=fr-default-1';
import { getMessages, translateFormTag } from './i18n.mjs?v=fr-default-1';

export function normalizeFrench(word) {
  return String(word || '')
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const HISTORY_KEY = 'wordcloud.reader.history.v1';

export const ELISION_PREFIXES = {
  "l'": ['定冠词省音（le / la）', '用于元音或哑音 h 开头的单数名词前'],
  "d'": ['介词省音（de）', '……的；从；关于（元音或哑音 h 前）'],
  "qu'": ['连词/关系代词省音（que）', '引导从句或比较（元音或哑音 h 前）'],
  "n'": ['否定副词省音（ne）', '与 pas / plus / jamais 等连用'],
  "j'": ['主语代词省音（je）', '我（元音或哑音 h 开头动词前）'],
  "s'": ['自反代词/连词省音（se / si）', '自己（自反动词）或若（s’il / s’ils）'],
  "c'": ['指示代词省音（ce）', '这；常构成 c’est / c’était'],
  "m'": ['代词省音（me）', '我（直接/间接宾语或自反代词）'],
  "t'": ['代词省音（te）', '你（直接/间接宾语或自反代词）'],
  "jusqu'": ['介词省音（jusque）', '直到……（常构成 jusqu’à / jusqu’ici）'],
  "lorsqu'": ['连词省音（lorsque）', '当……的时候'],
  "puisqu'": ['连词省音（puisque）', '既然；因为'],
  "quoiqu'": ['连词省音（quoique）', '尽管；虽然'],
};

export const FUNCTION_WORDS = {
  le: ['定冠词（阳性单数）', '这个；那（用于阳性单数名词前）'],
  la: ['定冠词（阴性单数）', '这个；那（用于阴性单数名词前）'],
  les: ['定冠词（复数）', '这些；那些（复数名词前）'],
  un: ['不定冠词（阳性单数）', '一个；某一个'],
  une: ['不定冠词（阴性单数）', '一个；某一个'],
  des: ['不定冠词 / 缩合冠词（复数）', '一些；de + les 的缩合'],
  du: ['部分冠词 / 缩合冠词', '一些（不可数）；de + le 的缩合'],
  au: ['缩合介词（à + le）', '去；在；向'],
  aux: ['缩合介词（à + les）', '去；在；向（复数）'],
  de: ['介词', '……的；从；关于'],
  à: ['介词', '在；到；向；给'],
  en: ['介词 / 副代词', '在……里；以……方式；代替 de + 名词'],
  dans: ['介词', '在……里面；在……期间'],
  sur: ['介词', '在……上面；关于'],
  sous: ['介词', '在……下面'],
  pour: ['介词', '为了；给；对于；前往'],
  par: ['介词', '通过；由；被；每'],
  avec: ['介词', '和；用；带着'],
  sans: ['介词', '没有；无'],
  chez: ['介词', '在……家；在……处'],
  vers: ['介词', '朝向；大约'],
  entre: ['介词', '在……之间'],
  pendant: ['介词', '在……期间'],
  puis: ['副词 / 连词', '然后；接着'],
  alors: ['副词 / 连词', '那时；那么；于是'],
  ensuite: ['副词', '接着；随后'],
  enfin: ['副词', '终于；总之'],
  mais: ['连词', '但是；可是'],
  pourtant: ['副词 / 连词', '然而；可是；不过'],
  ou: ['连词', '或者；还是'],
  et: ['连词', '和；并且'],
  donc: ['连词', '所以；因此'],
  car: ['连词', '因为（书面常用）'],
  ni: ['连词', '也不（常与 ne 连用：ne ... ni ... ni）'],
  comme: ['连词 / 副词', '像；作为；因为；多么'],
  si: ['连词 / 副词', '如果；是否；如此'],
  que: ['连词 / 关系代词', '引导从句；比……；所……的'],
  qui: ['关系代词 / 疑问代词', '作主语的“……的人/物”；谁'],
  dont: ['关系代词', '代替 de + 先行词（其……）'],
  où: ['关系副词 / 疑问副词', '在哪里；在……的时候/地方'],
  quand: ['连词 / 疑问副词', '当……时候；什么时候'],
  comment: ['疑问副词 / 方式副词', '怎样；如何'],
  parce: ['连词词组成分', 'parce que：因为'],
  lorsque: ['连词', '当……的时候'],
  puisque: ['连词', '既然；因为'],
  ne: ['否定副词', '与 pas / plus / jamais 等搭配构成否定'],
  pas: ['否定副词', '不（ne ... pas）'],
  plus: ['副词', '更；不再（ne ... plus）'],
  bien: ['副词', '好；很；bien que（尽管）'],
  jamais: ['副词', '从不（ne ... jamais）；曾经'],
  toujours: ['副词', '总是；一直；仍然'],
  souvent: ['副词', '经常；常常'],
  encore: ['副词', '还；再；仍然'],
  déjà: ['副词', '已经'],
  hier: ['时间副词', '昨天'],
  tard: ['时间副词', '晚；迟'],
  très: ['程度副词', '非常；很'],
  trop: ['程度副词', '太；过多'],
  beaucoup: ['数量/程度副词', '很多；非常'],
  davantage: ['副词', '更多；更久；更进一步'],
  peu: ['数量/程度副词', '少；几乎不（un peu：一点儿）'],
  assez: ['程度副词', '相当；足够'],
  je: ['主语人称代词', '我'],
  tu: ['主语人称代词', '你'],
  il: ['主语人称代词', '他；它（或无人称主语）'],
  elle: ['主语人称代词', '她；它'],
  on: ['主语代词', '人们；大家；我们（口语）'],
  nous: ['人称代词', '我们'],
  vous: ['人称代词', '您；你们'],
  ils: ['主语人称代词', '他们'],
  elles: ['主语人称代词', '她们'],
  me: ['宾语/自反代词', '我；自己'],
  te: ['宾语/自反代词', '你；你自己'],
  se: ['自反代词', '自己（构成代动词）'],
  lui: ['重读/间接宾语代词', '他/她（重读）；给/对他/她'],
  leur: ['代词 / 主有形容词', '给/对他们；他们的（单数名词前）'],
  leurs: ['主有形容词', '他们的（复数名词前）'],
  ce: ['指示代词 / 指示形容词', '这；这个（阳性辅音前）'],
  cet: ['指示形容词', '这个（阳性元音或哑音 h 前）'],
  cette: ['指示形容词', '这个（阴性单数）'],
  ces: ['指示形容词', '这些；那些'],
  cela: ['指示代词', '那个；这事（书面常用）'],
  ça: ['指示代词', '这个；那个（口语常用）'],
  ceci: ['指示代词', '这个；此事'],
  celui: ['指示代词（阳性单数）', '……的那个（常接 de / qui / que）'],
  celle: ['指示代词（阴性单数）', '……的那个'],
  ceux: ['指示代词（阳性复数）', '……的那些'],
  celles: ['指示代词（阴性复数）', '……的那些'],
  mon: ['主有形容词', '我的（阳性单数或元音前）'],
  ma: ['主有形容词', '我的（阴性单数）'],
  mes: ['主有形容词', '我的（复数）'],
  ton: ['主有形容词', '你的（阳性单数或元音前）'],
  ta: ['主有形容词', '你的（阴性单数）'],
  tes: ['主有形容词', '你的（复数）'],
  son: ['主有形容词', '他/她的（阳性单数或元音前）'],
  sa: ['主有形容词', '他/她的（阴性单数）'],
  ses: ['主有形容词', '他/她的（复数）'],
  notre: ['主有形容词', '我们的（单数）'],
  nos: ['主有形容词', '我们的（复数）'],
  votre: ['主有形容词', '您/你们的（单数）'],
  vos: ['主有形容词', '您/你们的（复数）'],
  chaque: ['泛指形容词', '每一个'],
  quelque: ['泛指形容词', '某个；少量'],
  quelques: ['泛指形容词', '几个；一些'],
  plusieurs: ['泛指代词 / 形容词', '好几个；若干'],
  aucun: ['否定泛指代词 / 形容词', '没有任何（常与 ne 连用，阳性）'],
  aucune: ['否定泛指代词 / 形容词', '没有任何（常与 ne 连用，阴性）'],
  tous: ['泛指代词 / 形容词（复数）', '所有的；大家'],
  tout: ['泛指代词 / 形容词 / 副词', '全部；一切；非常（tout petit）'],
  toute: ['泛指形容词（阴性单数）', '整个的；所有的'],
  toutes: ['泛指形容词（阴性复数）', '所有的'],
  autres: ['泛指代词 / 形容词（复数）', '其他的；另外的'],
  même: ['副词 / 形容词', '甚至；连……都；相同的（le / la même）'],
  mêmes: ['形容词 / 代词（复数）', '相同的；自己本身'],
  y: ['副代词', '那里；代替 à + 事物'],
};

const ELISION_I18N = {
  "l'": { fr: ['Article défini élidé (le / la)', 'Devant un nom singulier commençant par une voyelle ou un h muet.'] },
  "d'": { fr: ['Préposition élidée (de)', 'Introduit un complément, une origine ou un thème devant voyelle / h muet.'] },
  "qu'": { fr: ['Conjonction ou pronom relatif élidé (que)', 'Introduit une subordonnée ou une comparaison devant voyelle / h muet.'] },
  "n'": { fr: ['Adverbe de négation élidé (ne)', 'Forme la négation avec pas, plus, jamais, rien…'] },
  "j'": { fr: ['Pronom sujet élidé (je)', '1re personne du singulier devant un verbe à voyelle / h muet.'] },
  "s'": { fr: ['Pronom réfléchi ou conjonction élidé (se / si)', 'Pronom réfléchi (verbe pronominal) ou conjonction (s’il / s’ils).'] },
  "c'": { fr: ['Pronom démonstratif élidé (ce)', 'Sujet neutre fréquent dans c’est / c’était.'] },
  "m'": { fr: ['Pronom élidé (me)', 'Complément d’objet ou pronom réfléchi (1re pers. sg.).'] },
  "t'": { fr: ['Pronom élidé (te)', 'Complément d’objet ou pronom réfléchi (2e pers. sg.).'] },
  "jusqu'": { fr: ['Préposition élidée (jusque)', 'Marque une limite dans l’espace ou le temps (jusqu’à / jusqu’ici).'] },
  "lorsqu'": { fr: ['Conjonction élidée (lorsque)', 'Introduit une circonstance temporelle (« quand »).'] },
  "puisqu'": { fr: ['Conjonction élidée (puisque)', 'Introduit une cause déjà admise (« étant donné que »).'] },
  "quoiqu'": { fr: ['Conjonction élidée (quoique)', 'Introduit une concession (« bien que »).'] },
};

const FN_ROLE_I18N = {
  '定冠词（阳性单数）': { fr: ['Article défini (masc. sg.)', 'Détermine un nom masculin singulier identifié.'] },
  '定冠词（阴性单数）': { fr: ['Article défini (fém. sg.)', 'Détermine un nom féminin singulier identifié.'] },
  '定冠词（复数）': { fr: ['Article défini (pluriel)', 'Détermine un nom pluriel identifié.'] },
  '不定冠词（阳性单数）': { fr: ['Article indéfini (masc. sg.)', 'Introduit un nom masculin singulier non encore précisé.'] },
  '不定冠词（阴性单数）': { fr: ['Article indéfini (fém. sg.)', 'Introduit un nom féminin singulier non encore précisé.'] },
  '不定冠词 / 缩合冠词（复数）': { fr: ['Article indéfini / contracté (pl.)', 'Pluriel indéfini ou contraction de + les.'] },
  '部分冠词 / 缩合冠词': { fr: ['Article partitif / contracté', 'Quantité indénombrable ou contraction de + le.'] },
  '缩合介词（à + le）': { fr: ['Article contracté (à + le)', 'Contraction obligatoire de la préposition à et de le.'] },
  '缩合介词（à + les）': { fr: ['Article contracté (à + les)', 'Contraction obligatoire de la préposition à et de les.'] },
  '介词': { fr: ['Préposition', 'Mot invariable reliant deux éléments de la phrase.'] },
  '介词 / 副代词': { fr: ['Préposition / pronom adverbial', 'Indique un lieu/moyen ou remplace « de + nom ».'] },
  '副词 / 连词': { fr: ['Adverbe / conjonction', 'Relie les étapes du discours ou précise une circonstance.'] },
  '副词': { fr: ['Adverbe', 'Précise le temps, la manière, la négation ou l’intensité.'] },
  '副词 / 形容词': { fr: ['Adverbe / adjectif', 'Exprime l’insistance (« même ») ou l’identité après un déterminant (« le même »).'] },
  '连词': { fr: ['Conjonction', 'Relie deux propositions ou groupes de mots.'] },
  '连词 / 副词': { fr: ['Conjonction / adverbe', 'Introduit une comparaison, une condition ou une nuance.'] },
  '连词 / 关系代词': { fr: ['Conjonction / pronom relatif', 'Introduit une subordonnée ou reprend un antécédent.'] },
  '关系代词 / 疑问代词': { fr: ['Pronom relatif / interrogatif', 'Reprend un sujet ou pose une question sur une personne.'] },
  '关系代词': { fr: ['Pronom relatif', 'Remplace un complément introduit par « de ».'] },
  '关系副词 / 疑问副词': { fr: ['Adverbe relatif / interrogatif', 'Situe un lieu ou un moment.'] },
  '连词 / 疑问副词': { fr: ['Conjonction / adverbe interrogatif', 'Exprime le moment (« quand »).'] },
  '疑问副词 / 方式副词': { fr: ['Adverbe interrogatif / de manière', 'Interroge ou précise la manière.'] },
  '连词词组成分': { fr: ['Locution conjonctive', 'Employé dans « parce que » pour exprimer la cause.'] },
  '否定副词': { fr: ['Adverbe de négation', 'Participe à la construction négative (ne… pas).'] },
  '时间副词': { fr: ['Adverbe de temps', 'Situe l’action dans le temps.'] },
  '程度副词': { fr: ['Adverbe de degré', 'Modifie l’intensité d’un adjectif ou d’un adverbe.'] },
  '数量/程度副词': { fr: ['Adverbe de quantité', 'Exprime une quantité ou une intensité.'] },
  '主语人称代词': { fr: ['Pronom personnel sujet', 'Désigne le sujet grammatical du verbe.'] },
  '主语代词': { fr: ['Pronom indéfini sujet', 'Désigne les gens en général ou « nous » à l’oral.'] },
  '人称代词': { fr: ['Pronom personnel', 'Pronom sujet ou complément selon la position.'] },
  '宾语/自反代词': { fr: ['Pronom complément / réfléchi', 'Complément d’objet ou pronom réfléchi devant le verbe.'] },
  '自反代词': { fr: ['Pronom réfléchi', 'Construit les verbes pronominaux (3e personne).'] },
  '重读/间接宾语代词': { fr: ['Pronom tonique / COI', 'Forme tonique ou complément indirect (« à lui / à elle »).'] },
  '代词 / 主有形容词': { fr: ['Pronom COI / déterminant possessif', '« À eux/elles » devant un verbe, ou possessif devant un nom singulier.'] },
  '主有形容词': { fr: ['Déterminant possessif', 'Indique la possession et s’accorde avec le nom possédé.'] },
  '指示代词 / 指示形容词': { fr: ['Pronom ou déterminant démonstratif', 'Désigne un élément proche ou déjà mentionné.'] },
  '指示形容词': { fr: ['Déterminant démonstratif', 'Désigne précisément le nom qu’il accompagne.'] },
  '指示代词': { fr: ['Pronom démonstratif', 'Désigne un fait, une idée ou un objet déjà évoqué.'] },
  '指示代词（阳性单数）': { fr: ['Pronom démonstratif (masc. sg.)', 'Reprend un nom masculin singulier (souvent suivi de de/qui/que).'] },
  '指示代词（阴性单数）': { fr: ['Pronom démonstratif (fém. sg.)', 'Reprend un nom féminin singulier.'] },
  '指示代词（阳性复数）': { fr: ['Pronom démonstratif (masc. pl.)', 'Reprend un nom masculin pluriel.'] },
  '指示代词（阴性复数）': { fr: ['Pronom démonstratif (fém. pl.)', 'Reprend un nom féminin pluriel.'] },
  '泛指形容词': { fr: ['Déterminant indéfini', 'Indique une quantité ou une identité imprécise.'] },
  '泛指代词 / 形容词': { fr: ['Déterminant ou pronom indéfini', 'Exprime une pluralité ou une quantité indéterminée.'] },
  '否定泛指代词 / 形容词': { fr: ['Déterminant / pronom indéfini négatif', 'Exprime l’absence totale avec « ne ».'] },
  '泛指代词 / 形容词（复数）': { fr: ['Déterminant / pronom indéfini (pl.)', 'Exprime la totalité ou l’altérité au pluriel.'] },
  '泛指代词 / 形容词 / 副词': { fr: ['Pronom / déterminant / adverbe', 'Exprime la totalité (« tout le monde », « tout ») ou l’intensité (« tout petit »).'] },
  '泛指形容词（阴性单数）': { fr: ['Déterminant indéfini (fém. sg.)', 'Exprime la totalité au féminin singulier.'] },
  '泛指形容词（阴性复数）': { fr: ['Déterminant indéfini (fém. pl.)', 'Exprime la totalité au féminin pluriel.'] },
  '形容词 / 代词（复数）': { fr: ['Adjectif / pronom (pluriel)', 'Exprime l’identité ou l’insistance au pluriel.'] },
  '副代词': { fr: ['Pronom adverbial', 'Remplace un lieu ou un complément introduit par « à ».'] },
};

function describeElision(elKey, lang) {
  if (lang === 'zh') return ELISION_PREFIXES[elKey] || ['', ''];
  const hit = ELISION_I18N[elKey]?.[lang];
  if (hit) return hit;
  return ['Élision', 'Forme élidée devant voyelle ou h muet.'];
}

function describeFnWord(word, lang) {
  const zh = FUNCTION_WORDS[word];
  if (!zh) return ['', ''];
  if (lang === 'zh') return zh;
  const hit = FN_ROLE_I18N[zh[0]]?.[lang];
  if (hit) return hit;
  return ['Mot grammatical', 'Mot-outil du français.'];
}

const ELISION_RE = /^([cdjlmnst]|qu|jusqu|lorsqu|puisqu|quoiqu)['’](.+)$/iu;
const TOKEN_RE = /([A-Za-zÀ-ÖØ-öø-ÿŒœÆæ]+(?:['’-][A-Za-zÀ-ÖØ-öø-ÿŒœÆæ]+)*)|([^A-Za-zÀ-ÖØ-öø-ÿŒœÆæ]+)/g;

export function tokenizeFrench(text, hasCompound = () => false) {
  const input = String(text || '').normalize('NFC');
  const tokens = [];
  let sentenceIndex = 0;
  for (const match of input.matchAll(TOKEN_RE)) {
    const raw = match[0];
    const wordPart = match[1];
    if (!wordPart) {
      tokens.push({ raw, isWord: false, sentenceIndex });
      if (/[.!?…\n]/.test(raw)) sentenceIndex += 1;
      continue;
    }
    const elision = raw.match(ELISION_RE);
    if (elision && !/^(?:aujourd['’]hui|d['’](?:abord|accord|ailleurs))$/iu.test(raw) && !hasCompound(raw)) {
      tokens.push({ raw: raw.slice(0, elision[1].length + 1), isWord: false, isElision: true, sentenceIndex });
      const stem = elision[2];
      tokens.push({ raw: stem, isWord: true, sentenceIndex });
    } else {
      tokens.push({ raw, isWord: true, sentenceIndex });
    }
  }
  return tokens;
}

export function extractSentences(tokens) {
  const sentences = new Map();
  for (const token of tokens) {
    if (!sentences.has(token.sentenceIndex)) sentences.set(token.sentenceIndex, []);
    sentences.get(token.sentenceIndex).push(token.raw);
  }
  const out = new Map();
  for (const [idx, parts] of sentences) out.set(idx, parts.join('').trim());
  return out;
}

const CORE_AUX_FORMS = new Set([
  'suis', 'es', 'est', 'sommes', 'êtes', 'sont', 'étais', 'était', 'étions', 'étiez', 'étaient',
  'serai', 'seras', 'sera', 'serons', 'serez', 'seront', 'sois', 'soit', 'soyons', 'soyez', 'soient',
  'ai', 'as', 'a', 'avons', 'avez', 'ont', 'avais', 'avait', 'avions', 'aviez', 'avaient',
  'aurai', 'auras', 'aura', 'aurons', 'aurez', 'auront', 'aie', 'ait', 'ayons', 'ayez', 'aient',
]);

const AUX_INTERVENING_ADVERBS = new Set([
  'pas', 'plus', 'jamais', 'rien', 'point', 'guère', 'déjà', 'bien', 'mal', 'mieux',
  'toujours', 'souvent', 'encore', 'vraiment', 'aussi', 'même', 'tout', 'trop', 'peu', 'vite',
]);

const DETERMINER_WORDS = new Set([
  'le', 'la', 'les', 'un', 'une', 'des', 'du', 'au', 'aux',
  'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses',
  'notre', 'nos', 'votre', 'vos', 'leur', 'leurs',
  'ce', 'cet', 'cette', 'ces', 'chaque', 'quelque', 'quelques',
  'plusieurs', 'aucun', 'aucune', 'tout', 'toute', 'tous', 'toutes',
]);

const SUBJECT_PRONOUNS = new Set([
  'je', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles',
]);

const PREVERBAL_CLITICS = new Set([
  'ne', 'me', 'te', 'se', 'le', 'la', 'les', 'lui', 'leur', 'y', 'en',
]);

export function inferContextPosHint(tokens, tokenIndex) {
  const current = tokens[tokenIndex];
  if (!current || !current.isWord) return null;

  // Check immediate elision prefix attached directly before this word (e.g. l'habitude, j'écris, d'école)
  const immediatePrev = tokens[tokenIndex - 1];
  if (immediatePrev && immediatePrev.isElision && immediatePrev.sentenceIndex === current.sentenceIndex) {
    const elKey = immediatePrev.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'").replace('’', "'");
    if (elKey === "j'") return 'VER';
    if (elKey === "l'") {
      // Distinguish article l' + NOM vs object pronoun l' after subject pronoun (e.g. "il l'aime")
      for (let k = tokenIndex - 2; k >= 0; k -= 1) {
        const p = tokens[k];
        if (p.sentenceIndex !== current.sentenceIndex) break;
        if (!p.isWord) {
          if (/[,;:()«»"“”]/.test(p.raw)) break;
          continue;
        }
        const lw = p.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
        if (SUBJECT_PRONOUNS.has(lw) || lw === 'ne') return 'VER';
        break;
      }
      return 'NOM';
    }
    if (elKey === "m'" || elKey === "t'" || elKey === "s'" || elKey === "n'") return 'VER';
  }

  let skippedAdverb = 0;
  let skippedClitic = 0;
  let wordSteps = 0;
  for (let i = tokenIndex - 1; i >= 0; i -= 1) {
    const prev = tokens[i];
    if (prev.sentenceIndex !== current.sentenceIndex) return null;
    if (prev.isElision) {
      const elKey = prev.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'").replace('’', "'");
      if (elKey === "j'") return 'VER';
      if (elKey === "n'" || elKey === "m'" || elKey === "t'" || elKey === "s'") {
        skippedClitic += 1;
        continue;
      }
      return null;
    }
    if (!prev.isWord) {
      if (/[,;:()«»"“”]/.test(prev.raw)) return null;
      continue;
    }
    const lower = prev.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
    wordSteps += 1;
    if (CORE_AUX_FORMS.has(lower)) return 'VER';
    if (wordSteps === 1 && DETERMINER_WORDS.has(lower)) {
      // Check if "le/la/les/leur" is actually an object clitic after a subject pronoun (e.g. "il le porte")
      if (PREVERBAL_CLITICS.has(lower)) {
        for (let k = i - 1; k >= 0; k -= 1) {
          const p = tokens[k];
          if (p.sentenceIndex !== current.sentenceIndex) break;
          if (p.isElision && p.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'").replace('’', "'") === "j'") return 'VER';
          if (!p.isWord) {
            if (/[,;:()«»"“”]/.test(p.raw)) break;
            continue;
          }
          const lw = p.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
          if (SUBJECT_PRONOUNS.has(lw) || lw === 'ne') return 'VER';
          break;
        }
      }
      return 'NOM';
    }
    if (SUBJECT_PRONOUNS.has(lower)) return 'VER';
    if (skippedClitic < 2 && PREVERBAL_CLITICS.has(lower)) {
      skippedClitic += 1;
      continue;
    }
    if (skippedAdverb < 2 && AUX_INTERVENING_ADVERBS.has(lower)) {
      skippedAdverb += 1;
      continue;
    }
    return null;
  }
  return null;
}

export function isAfterAuxiliary(tokens, tokenIndex) {
  return inferContextPosHint(tokens, tokenIndex) === 'VER';
}

const normalizeApostrophe = (raw) => String(raw || '').toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");

export function resolveTokenDecision(tokens, index, ranked = []) {
  const token = tokens[index];
  let posHint = inferContextPosHint(tokens, index);
  let previous = null;
  let next = null;
  let hasNegationBefore = false;
  const immediatePrev = tokens[index - 1];
  const previousElision = immediatePrev?.isElision && immediatePrev.sentenceIndex === token?.sentenceIndex
    ? normalizeApostrophe(immediatePrev.raw)
    : '';
  const immediateNext = tokens[index + 1];
  const nextElision = immediateNext?.isElision && immediateNext.sentenceIndex === token?.sentenceIndex
    ? normalizeApostrophe(immediateNext.raw)
    : '';

  for (let j = index - 1; j >= 0; j -= 1) {
    const candidate = tokens[j];
    if (candidate.sentenceIndex !== token?.sentenceIndex || /[,;:«»()]/u.test(candidate.raw)) break;
    if (candidate.isElision) {
      if (normalizeApostrophe(candidate.raw) === "n'") hasNegationBefore = true;
      continue;
    }
    if (!candidate.isWord) continue;
    const w = normalizeApostrophe(candidate.raw);
    if (!previous) previous = candidate;
    if (w === 'ne') hasNegationBefore = true;
  }
  for (let j = index + 1; j < tokens.length; j += 1) {
    const candidate = tokens[j];
    if (candidate.sentenceIndex !== token?.sentenceIndex || /[,;:«»()]/u.test(candidate.raw)) break;
    if (!candidate.isWord) continue;
    next = candidate;
    break;
  }

  const gram = ranked.findIndex((c) => c.grammatical);
  const tokenWord = normalizeApostrophe(token?.raw);
  const beforeWord = normalizeApostrophe(previous?.raw);
  const afterWord = normalizeApostrophe(next?.raw);
  const hasPos = (pos) => ranked.some((c) => !c.component && c.node?.pos === pos);

  if (gram >= 0 && (
    (['pendant', 'entre', 'vers', 'contre'].includes(tokenWord) && DETERMINER_WORDS.has(afterWord)) ||
    (tokenWord === 'puis' && !SUBJECT_PRONOUNS.has(beforeWord) && SUBJECT_PRONOUNS.has(afterWord))
  )) {
    return { index: gram, usage: null };
  }

  if (tokenWord === 'plus') {
    if (beforeWord === 'un' && hasPos('NOM')) {
      posHint = 'NOM';
    } else if (!((beforeWord === 'je' || beforeWord === 'tu') && !hasNegationBefore && !['que', 'de', 'en'].includes(afterWord) && nextElision !== "qu'" && nextElision !== "d'")) {
      if (gram >= 0) return { index: gram, usage: null };
      if (hasPos('ADV')) posHint = 'ADV';
    }
  } else if (tokenWord === 'bien') {
    if (afterWord === 'que' || nextElision === "qu'") {
      if (gram >= 0) return { index: gram, usage: null };
      if (hasPos('ADV')) posHint = 'ADV';
    } else if ((DETERMINER_WORDS.has(beforeWord) || previousElision === "l'" || previousElision === "d'") && hasPos('NOM')) {
      posHint = 'NOM';
    } else if (gram >= 0) {
      return { index: gram, usage: null };
    } else if (hasPos('ADV')) {
      posHint = 'ADV';
    }
  } else if (tokenWord === 'encore') {
    if (DETERMINER_WORDS.has(beforeWord) && hasPos('NOM')) {
      posHint = 'NOM';
    } else if (gram >= 0) {
      return { index: gram, usage: null };
    } else if (hasPos('ADV')) {
      posHint = 'ADV';
    }
  } else if (tokenWord === 'même') {
    if ((DETERMINER_WORDS.has(beforeWord) || previousElision === "l'") && hasPos('ADJ')) {
      posHint = 'ADJ';
    } else if (gram >= 0) {
      return { index: gram, usage: null };
    } else if (hasPos('ADV')) {
      posHint = 'ADV';
    }
  } else if (tokenWord === 'tout') {
    if ((beforeWord === 'le' || beforeWord === 'un') && !DETERMINER_WORDS.has(afterWord) && hasPos('NOM')) {
      posHint = 'NOM';
    } else if ((DETERMINER_WORDS.has(afterWord) || afterWord === 'autre' || nextElision === "l'") && (hasPos('DET') || hasPos('ADJ'))) {
      posHint = hasPos('DET') ? 'DET' : 'ADJ';
    } else if (gram >= 0) {
      return { index: gram, usage: null };
    } else if (hasPos('ADV')) {
      posHint = 'ADV';
    }
  }

  const afterEtre = previous && /^(?:suis|es|est|sommes|êtes|sont|était|étais|étaient|sera|seront|soit|être)$/iu.test(previous.raw);
  if (afterEtre && ranked.some((c) => c.node.pos === 'ADJ')) posHint = null;
  return chooseCandidate({
    candidates: ranked,
    usage: contextUsage(tokens, index),
    posHint,
    surface: token?.raw,
  });
}

export function rankResolvedCandidates(candidates, lowerToken, options = {}) {
  const preferCoreAux = CORE_AUX_FORMS.has(lowerToken);
  const posHint = options.posHint || (options.afterAuxiliary ? 'VER' : null);
  return [...candidates].sort((a, b) => {
    if (preferCoreAux) {
      const auxA = a.node.pos === 'VER' && (a.node.word === 'être' || a.node.word === 'avoir') ? 1 : 0;
      const auxB = b.node.pos === 'VER' && (b.node.word === 'être' || b.node.word === 'avoir') ? 1 : 0;
      if (auxA !== auxB) return auxB - auxA;
    }
    if (posHint) {
      const matchA = a.node.pos === posHint ? 1 : 0;
      const matchB = b.node.pos === posHint ? 1 : 0;
      if (matchA !== matchB) return matchB - matchA;
    }

    const exactLemmaA = a.node.word.toLocaleLowerCase('fr') === lowerToken && !a.form ? 1 : 0;
    const exactLemmaB = b.node.word.toLocaleLowerCase('fr') === lowerToken && !b.form ? 1 : 0;
    if (exactLemmaA !== exactLemmaB) return exactLemmaB - exactLemmaA;

    const exactFormA = (a.form || a.node.word).toLocaleLowerCase('fr') === lowerToken ? 1 : 0;
    const exactFormB = (b.form || b.node.word).toLocaleLowerCase('fr') === lowerToken ? 1 : 0;
    if (exactFormA !== exactFormB) return exactFormB - exactFormA;

    return (b.node.freq || 0) - (a.node.freq || 0);
  });
}

const SAMPLES = [
  {
    id: 'a1',
    label: 'A1 · 日常',
    text: "Le matin, je prends le bus pour aller à l'école. La route est parfois lente, mais j'aime lire un livre pendant le trajet. En arrivant, je retrouve mes amis dans la cour.",
  },
  {
    id: 'a2',
    label: 'A2 · 生活',
    text: "Hier soir, nous sommes revenus tard à la maison parce qu'il pleuvait. Ma mère a préparé un repas chaud, puis nous avons parlé de notre journée et écouté de la musique.",
  },
  {
    id: 'b1',
    label: 'B1 · 语境',
    text: "L'apprentissage d'une langue demande de la patience : on comprend d'abord les mots fréquents, puis on découvre leurs familles et leurs nuances dans de vraies phrases.",
  },
];

export function setupReader({
  lookupExact,
  lookupForms,
  describeForm,
  loadMeta,
  loadSenses,
  senseRank,
  gloss,
  posLabel,
  speak,
  go,
  getStudy,
  onLookup,
  redraw,
  getUi,
}) {
  const ui = () => getUi?.() || getMessages('fr');
  const rd = () => ui().reader;
  const lang = () => ui().lang || 'fr';

  const dialog = document.querySelector('#reader-dialog');
  if (!dialog) return null;
  const input = dialog.querySelector('#reader-input');
  const analyzeBtn = dialog.querySelector('#reader-analyze');
  const readAllBtn = dialog.querySelector('#reader-speak-all');
  const passageEl = dialog.querySelector('#reader-passage');
  const cardEl = dialog.querySelector('#reader-card');
  const vocabEl = dialog.querySelector('#reader-vocab');
  const statusEl = dialog.querySelector('[data-reader-status]');
  const samplesEl = dialog.querySelector('#reader-samples');
  const closeBtn = dialog.querySelector('[data-reader-close]');

  let currentTokens = [];
  let sentences = new Map();
  let resolutions = new Map();
  let activeTokenIndex = -1;
  let activeCandidateIndex = 0;

  function loadHistory() {
    try {
      const items = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      return Array.isArray(items) ? items.filter((s) => typeof s === 'string' && s.trim()).slice(0, 5) : [];
    } catch (_) {
      return [];
    }
  }

  function saveHistory(text) {
    const clean = text.trim();
    if (!clean || SAMPLES.some((s) => s.text === clean)) return;
    try {
      const next = [clean, ...loadHistory().filter((item) => item !== clean)].slice(0, 5);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      renderSampleBar();
    } catch (_) {
      // Ignore storage failure
    }
  }

  function renderSampleBar() {
    if (!samplesEl) return;
    const t = rd();
    const buttons = SAMPLES.map((sample, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'word-action';
      btn.textContent = t.samples[idx] || sample.label;
      btn.onclick = () => {
        input.value = sample.text;
        analyze();
      };
      return btn;
    });
    const history = loadHistory();
    history.slice(0, 2).forEach((snippet, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'word-action';
      btn.textContent = t.recent(idx + 1);
      btn.title = snippet.slice(0, 60);
      btn.onclick = () => {
        input.value = snippet;
        analyze();
      };
      buttons.push(btn);
    });
    samplesEl.replaceChildren(...buttons);
  }
  renderSampleBar();

  async function resolveWord(raw) {
    const lower = raw.normalize('NFC').toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
    const key = normalizeFrench(lower);
    if (!key) return { fn: null, candidates: [] };
    const fnEntry = Object.hasOwn(FUNCTION_WORDS, lower) ? FUNCTION_WORDS[lower] : null;
    const exact = lookupExact(key) || [];
    let forms = [];
    const eligible = (key === 'a' || [...key].length >= 2) && !/\s/.test(key);
    if (eligible) {
      try {
        forms = await lookupForms(key);
      } catch (_) {
        forms = [];
      }
    }
    const candidates = new Map();
    for (const node of exact) {
      const nodeLower = node.word.toLocaleLowerCase('fr');
      if (nodeLower === lower || nodeLower === key) {
        candidates.set(node.id, { node, form: nodeLower === lower ? '' : raw, detail: '' });
      }
    }
    for (const [id, form, detail] of forms) {
      const node = lookupExact(null, String(id));
      if (node && !candidates.has(node.id)) {
        candidates.set(node.id, { node, form, detail });
      }
    }
    if (!candidates.size && !fnEntry) {
      for (const node of exact) {
        if (!candidates.has(node.id)) candidates.set(node.id, { node, form: raw, detail: '' });
      }
    }
    if (!candidates.size && raw.includes('-')) {
      for (const part of raw.split('-')) {
        const sub = await resolveWord(part);
        for (const item of sub.candidates) {
          if (!candidates.has(item.node.id)) candidates.set(item.node.id, { ...item, component: true });
        }
      }
    }
    if (fnEntry) {
      const fn = { word: lower, role: fnEntry[0], gloss: fnEntry[1] };
      const lexical = [...candidates.values()].filter(({ node, form }) =>
        (form || node.word).normalize('NFC').toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'") === lower &&
        !(node.word === lower && node.pos === 'ADV' && /^(?:副词|时间副词|程度副词|数量副词|数量\/程度副词)/.test(fn.role)));
      if (!lexical.length) return { fn, candidates: [] };
      return { fn, candidates: [...rankResolvedCandidates(lexical, lower), {
        node: { id: `grammar-${lower}`, word: raw, pos: 'GRAM' }, grammatical: true,
      }] };
    }
    return { fn: null, candidates: rankResolvedCandidates(candidates.values(), lower) };
  }

  function masteryClass(node) {
    const study = getStudy?.();
    if (!study || !node) return '';
    const rec = study.getRecord(node);
    if (!rec) return '';
    if (rec.mastery === 'known') return ' is-known';
    if (rec.favorite || rec.mastery === 'learning') return ' is-learning';
    return '';
  }

  function candidatesForToken(tokenIndex) {
    const token = currentTokens[tokenIndex];
    if (!token || !token.isWord) return [];
    const lower = token.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
    const resolved = resolutions.get(lower);
    if (!resolved || !resolved.candidates.length) return [];
    if (resolved.candidates.length <= 1) return resolved.candidates;
    const posHint = inferContextPosHint(currentTokens, tokenIndex);
    if (posHint) {
      return rankResolvedCandidates(resolved.candidates, lower, { posHint });
    }
    return resolved.candidates;
  }

  function decisionFor(index, ranked = candidatesForToken(index)) {
    return resolveTokenDecision(currentTokens, index, ranked);
  }

  function chooseEntry(candidates, selected, tokenIndex, { components = false } = {}) {
    const list = document.createElement('div');
    list.className = 'reader-candidates';
    if (components) list.dataset.components = 'true';
    candidates.forEach((cand, idx) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'word-action';
      pill.setAttribute('aria-pressed', String(idx === selected));
      if (idx === selected) pill.classList.add('is-active');
      pill.textContent = `${cand.node.word} (${cand.grammatical ? describeFnWord(cand.node.word.toLocaleLowerCase('fr'), lang())[0] : posLabel(cand.node.pos)})`;
      pill.onclick = () => selectToken(tokenIndex, idx);
      list.append(pill);
    });
    return list;
  }

  function renderPassage() {
    const frag = document.createDocumentFragment();
    currentTokens.forEach((token, index) => {
      if (token.isElision) {
        const elKey = token.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'").replace('’', "'");
        if (Object.hasOwn(ELISION_PREFIXES, elKey)) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.lang = 'fr';
          btn.className = `reader-token is-fn${index === activeTokenIndex ? ' active' : ''}`;
          btn.textContent = token.raw;
          btn.onclick = () => selectElision(index, elKey, { scroll: true });
          frag.append(btn);
          return;
        }
      }
      if (!token.isWord) {
        frag.append(document.createTextNode(token.raw));
        return;
      }
      const lower = token.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
      const resolved = resolutions.get(lower);
      if (!resolved || (!resolved.fn && !resolved.candidates.length)) {
        const span = document.createElement('span');
        span.className = 'reader-plain';
        span.textContent = token.raw;
        frag.append(span);
        return;
      }
      const ranked = candidatesForToken(index);
      const primary = ranked[decisionFor(index, ranked).index]?.node;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.lang = 'fr';
      btn.className = `reader-token${resolved.fn ? ' is-fn' : ''}${index === activeTokenIndex ? ' active' : ''}${masteryClass(primary)}`;
      btn.textContent = token.raw;
      btn.dataset.tokenIndex = String(index);
      btn.onclick = () => selectToken(index, -1, { scroll: true });
      frag.append(btn);
    });
    passageEl.replaceChildren(frag);
  }

  function selectElision(tokenIndex, elKey, opts = {}) {
    activeTokenIndex = tokenIndex;
    renderPassage();
    const t = rd();
    const token = currentTokens[tokenIndex];
    const [role, explain] = describeElision(elKey, lang());
    const sentence = sentences.get(token.sentenceIndex) || '';
    const title = document.createElement('h3');
    title.lang = 'fr';
    title.textContent = token.raw;
    const meta = document.createElement('span');
    meta.className = 'reader-meta';
    meta.textContent = `${role} · ${t.elisionTag}`;
    const header = document.createElement('div');
    header.className = 'reader-card-head';
    header.append(title, meta);
    const feedback = document.createElement('p');
    feedback.className = 'candidate-note speech-status';
    feedback.setAttribute('role', 'status');
    const actions = document.createElement('div');
    actions.className = 'study-actions';
    if (sentence) {
      const speakSentence = document.createElement('button');
      speakSentence.type = 'button';
      speakSentence.className = 'word-action';
      speakSentence.textContent = t.speakSentence;
      speakSentence.onclick = () => speak(sentence, speakSentence, feedback);
      actions.append(speakSentence);
    }
    const glossEl = document.createElement('p');
    glossEl.className = 'study-gloss';
    glossEl.textContent = explain;
    cardEl.replaceChildren(header, actions, feedback, glossEl);
    if (opts.scroll && window.innerWidth <= 720) cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function renderVocabSummary() {
    const t = rd();
    const seen = new Map();
    currentTokens.forEach((token, index) => {
      if (!token.isWord) return;
      const ranked = candidatesForToken(index);
      if (!ranked.length) return;
      const decision = decisionFor(index, ranked);
      const item = ranked[decision.index];
      if (!item || item.grammatical) return; // Do not encourage bulk-saving guessed homographs.
      if (!seen.has(item.node.id)) seen.set(item.node.id, { ...item, usages: new Set() });
      if (decision.usage) seen.get(item.node.id).usages.add(decision.usage[lang()]);
    });
    const study = getStudy?.();
    const items = [...seen.values()].sort((a, b) => {
      const ra = study?.getRecord(a.node);
      const rb = study?.getRecord(b.node);
      const score = (r) => (r?.mastery === 'known' ? 2 : r?.favorite || r?.mastery === 'learning' ? 1 : 0);
      return score(ra) - score(rb) || (b.node.freq || 0) - (a.node.freq || 0);
    });
    if (!items.length) {
      vocabEl.replaceChildren();
      return;
    }
    const headRow = document.createElement('div');
    headRow.className = 'study-actions';
    const heading = document.createElement('h3');
    heading.textContent = t.vocabHeading(items.length);
    headRow.append(heading);

    const unmarked = items.filter(({ node }) => {
      const rec = study?.getRecord(node);
      return !rec || (!rec.favorite && rec.mastery === 'new');
    });
    if (study && unmarked.length) {
      const favAll = document.createElement('button');
      favAll.type = 'button';
      favAll.className = 'word-action';
      favAll.textContent = t.favUnmarked(unmarked.length);
      favAll.onclick = () => {
        for (const { node } of unmarked) study.setQuickFavorite(node, true);
        renderPassage();
        renderVocabSummary();
        if (activeTokenIndex >= 0) selectToken(activeTokenIndex, -1, { scroll: false });
        redraw?.();
      };
      headRow.append(favAll);
    }

    const list = document.createElement('div');
    list.className = 'reader-vocab-grid';
    for (const { node, usages } of items.slice(0, 24)) {
      const row = document.createElement('div');
      row.className = 'reader-vocab-item';
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.className = 'relation-item';
      const strong = document.createElement('strong');
      strong.lang = 'fr';
      strong.textContent = node.word;
      const em = document.createElement('em');
      em.textContent = `${posLabel(node.pos)} · ${node.level}`;
      jump.append(strong, em);
      const g = [...usages].join(' · ');
      if (g) {
        const small = document.createElement('small');
        small.textContent = g;
        jump.append(small);
      }
      jump.onclick = () => {
        dialog.close();
        go(node.id);
      };

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = 'word-action';
      const syncFav = () => {
        const rec = study?.getRecord(node);
        const on = Boolean(rec?.favorite);
        favBtn.textContent = on ? '★' : '☆';
        favBtn.title = on ? t.favRemoveTitle : t.favAddTitle;
        favBtn.setAttribute('aria-pressed', String(on));
      };
      syncFav();
      favBtn.onclick = () => {
        if (!study) return;
        const rec = study.getRecord(node);
        study.setQuickFavorite(node, !rec?.favorite);
        syncFav();
        renderPassage();
        renderVocabSummary();
        if (activeTokenIndex >= 0) selectToken(activeTokenIndex, -1, { scroll: false });
        redraw?.();
      };
      row.append(jump, favBtn);
      list.append(row);
    }
    vocabEl.replaceChildren(headRow, list);
  }

  async function selectToken(tokenIndex, candidateIndex = -1, opts = {}) {
    activeTokenIndex = tokenIndex;
    activeCandidateIndex = candidateIndex;
    renderPassage();
    const t = rd();
    const u = ui();
    const token = currentTokens[tokenIndex];
    if (!token) return;
    const resolved = resolutions.get(token.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'"));
    if (!resolved) return;
    const sentence = sentences.get(token.sentenceIndex) || '';

    const rankedChoices = candidatesForToken(tokenIndex);
    const index = candidateIndex >= 0 ? candidateIndex : decisionFor(tokenIndex, rankedChoices).index;
    const grammaticalChoice = resolved.fn && (!rankedChoices.length || rankedChoices[index]?.grammatical);
    if (grammaticalChoice) {
      const [fnRole, fnExplain] = describeFnWord(resolved.fn.word, lang());
      const title = document.createElement('h3');
      title.lang = 'fr';
      title.textContent = token.raw;
      const meta = document.createElement('span');
      meta.className = 'reader-meta';
      meta.textContent = `${fnRole} · ${t.fnWordTag}`;
      const header = document.createElement('div');
      header.className = 'reader-card-head';
      header.append(title, meta);

      const feedback = document.createElement('p');
      feedback.className = 'candidate-note speech-status';
      feedback.setAttribute('role', 'status');
      const actions = document.createElement('div');
      actions.className = 'study-actions';
      const speakWord = document.createElement('button');
      speakWord.type = 'button';
      speakWord.className = 'word-action';
      speakWord.textContent = t.speakWord;
      speakWord.onclick = () => speak(token.raw, speakWord, feedback);
      actions.append(speakWord);
      if (sentence) {
        const speakSentence = document.createElement('button');
        speakSentence.type = 'button';
        speakSentence.className = 'word-action';
        speakSentence.textContent = t.speakSentence;
        speakSentence.onclick = () => speak(sentence, speakSentence, feedback);
        actions.append(speakSentence);
      }
      const glossEl = document.createElement('p');
      glossEl.className = 'study-gloss';
      glossEl.textContent = fnExplain;
      cardEl.replaceChildren(header, actions, feedback, glossEl);
      if (rankedChoices.length) cardEl.append(chooseEntry(rankedChoices, index, tokenIndex));
      if (opts.scroll && window.innerWidth <= 720) cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    const candidates = rankedChoices;
    const copy = lexicalCopy(lang());
    const decision = decisionFor(tokenIndex, candidates);
    const explicitlySelected = candidateIndex >= 0 && candidates[candidateIndex];
    const selectedIndex = explicitlySelected ? candidateIndex : decision.index;
    const chosen = candidates[selectedIndex];
    if (!chosen && candidates.length) {
      const title = document.createElement('h3');
      title.lang = 'fr';
      title.textContent = token.raw;
      const note = document.createElement('p');
      note.className = 'candidate-note';
      const components = candidates.every(item => item.component);
      note.textContent = components ? copy.components : copy.choose;
      cardEl.replaceChildren(title, note, chooseEntry(candidates, -1, tokenIndex, { components }));
      if (opts.scroll && window.innerWidth <= 720) cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (!chosen) return;
    const { node, form, detail, component } = chosen;
    onLookup?.(node);
    const usage = decision.usage?.key === lexemeKey(node) ? decision.usage : null;
    const study = getStudy?.();

    const header = document.createElement('div');
    header.className = 'reader-card-head';
    const title = document.createElement('h3');
    title.lang = 'fr';
    title.textContent = node.word;
    const meta = document.createElement('span');
    meta.className = 'reader-meta';
    meta.textContent = [
      posLabel(node.pos),
      node.level,
      !component && form && form !== node.word ? t.formLabel(token.raw, detail ? describeForm(node, detail) : '') : '',
    ].filter(Boolean).join(' · ');
    header.append(title, meta);

    const actions = document.createElement('div');
    actions.className = 'study-actions';
    const feedback = document.createElement('p');
    feedback.className = 'candidate-note speech-status';
    feedback.setAttribute('role', 'status');

    const speakWord = document.createElement('button');
    speakWord.type = 'button';
    speakWord.className = 'word-action';
    speakWord.textContent = t.speakWord;
    speakWord.onclick = () => speak(node.word, speakWord, feedback);
    actions.append(speakWord);

    if (sentence) {
      const speakSentence = document.createElement('button');
      speakSentence.type = 'button';
      speakSentence.className = 'word-action';
      speakSentence.textContent = t.speakSentence;
      speakSentence.onclick = () => speak(sentence, speakSentence, feedback);
      actions.append(speakSentence);
    }

    if (study) {
      const rec = study.getRecord(node);
      const fav = document.createElement('button');
      fav.type = 'button';
      fav.className = 'word-action';
      fav.textContent = rec?.favorite ? t.favSaved : t.favLearn;
      fav.onclick = () => {
        const cur = study.getRecord(node);
        const next = study.setQuickFavorite(node, !cur?.favorite);
        fav.textContent = next?.favorite ? t.favSaved : t.favLearn;
        renderPassage();
        renderVocabSummary();
        redraw?.();
      };
      actions.append(fav);
    }

    const openMap = document.createElement('button');
    openMap.type = 'button';
    openMap.className = 'primary-button';
    openMap.textContent = t.openInMap;
    openMap.onclick = () => {
      dialog.close();
      go(node.id, { form, detail, passageUsage: usage });
    };
    actions.append(openMap);

    const notice = document.createElement('p');
    notice.className = usage ? 'study-gloss' : 'candidate-note';
    notice.textContent = usage ? `${copy.context} : ${usage[lang()]}`
      : component ? copy.components : explicitlySelected ? copy.manual : copy.unsolved;
    if (usage) notice.dataset.contextUsage = usage.key;

    const alternate = document.createElement('p');
    alternate.className = 'candidate-note';
    const neutralGloss = usage || component ? '' : gloss(node);
    if (neutralGloss) alternate.textContent = `${copy.learner} : ${neutralGloss}`;

    const metaSlot = document.createElement('p');
    metaSlot.className = 'candidate-note';
    const defsSlot = document.createElement('div');
    defsSlot.innerHTML = `<p class="candidate-note">${t.loadingDefs}</p>`;
    const children = [header, notice];
    if (candidates.length > 1) children.push(chooseEntry(candidates, selectedIndex, tokenIndex));
    children.push(actions, feedback, metaSlot);
    if (neutralGloss) children.push(alternate);
    children.push(defsSlot);
    cardEl.replaceChildren(...children);
    if (opts.scroll && window.innerWidth <= 720) cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    loadMeta?.(node).then((info) => {
      if (!metaSlot.isConnected || !info) return;
      const curLang = lang();
      const parts = [];
      if (info.ipa) parts.push(`/${info.ipa}/`);
      if (info.genderLabel) parts.push(info.genderLabel);
      if (info.forms?.length) {
        parts.push(`${u.panelFormsPrefix}${info.forms.slice(0, 3).map(([f, tag]) => {
          const localizedTag = translateFormTag(tag, curLang);
          return localizedTag ? `${f} (${localizedTag})` : f;
        }).join(' · ')}`);
      }
      metaSlot.textContent = parts.join(' · ');
    }).catch(() => {});

    loadSenses?.(node).then((groups) => {
      if (!defsSlot.isConnected) return;
      const defs = listSourceSenses(groups, usage, sense => senseRank?.(node, sense) ?? 0);
      if (!defs.length) {
        defsSlot.textContent = copy.noSource;
        return;
      }
      const makeList = (items) => {
        const ul = document.createElement('ul');
        ul.className = 'study-defs';
        for (const sense of items) {
          const li = document.createElement('li');
          li.lang = 'fr';
          li.textContent = sense.definition;
          ul.append(li);
        }
        return ul;
      };
      const label = document.createElement('p');
      label.className = 'candidate-note';
      label.textContent = copy.source;
      defsSlot.replaceChildren(label, makeList(defs.slice(0, 3)));
      if (defs.length > 3) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = copy.seeOther(defs.length - 3);
        details.append(summary, makeList(defs.slice(3)));
        defsSlot.append(details);
      }
    }).catch(() => {
      if (defsSlot.isConnected) defsSlot.textContent = copy.noSource;
    });
  }

  let analysisRevision = 0;
  async function analyze() {
    const revision = ++analysisRevision;
    const t = rd();
    const text = input.value.trim();
    if (!text) {
      statusEl.textContent = t.emptyInput;
      return;
    }
    statusEl.textContent = t.analyzing;
    currentTokens = tokenizeFrench(text, raw => {
      const word = raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'");
      return (lookupExact(normalizeFrench(word)) || []).some(node => node.word.toLocaleLowerCase('fr') === word);
    });
    sentences = extractSentences(currentTokens);
    const uniqueRaw = [...new Set(currentTokens.filter((tk) => tk.isWord).map((tk) => tk.raw))];
    const resolvedEntries = [];
    const CONCURRENCY = 6;
    for (let i = 0; i < uniqueRaw.length; i += CONCURRENCY) {
      const batch = uniqueRaw.slice(i, i + CONCURRENCY);
      const batchEntries = await Promise.all(
        batch.map(async (raw) => [raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'"), await resolveWord(raw)])
      );
      resolvedEntries.push(...batchEntries);
      if (revision !== analysisRevision) return;
    }
    if (revision !== analysisRevision) return;
    resolutions = new Map(resolvedEntries);
    activeTokenIndex = currentTokens.findIndex((tk) => {
      if (!tk.isWord) return false;
      const r = resolutions.get(tk.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'"));
      return r && !r.fn && r.candidates.length > 0;
    });
    if (activeTokenIndex < 0) {
      activeTokenIndex = currentTokens.findIndex((tk) => tk.isWord && resolutions.has(tk.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'")));
    }
    saveHistory(text);
    statusEl.textContent = t.analyzed(currentTokens.filter((tk) => tk.isWord).length);
    renderPassage();
    renderVocabSummary();
    if (activeTokenIndex >= 0) selectToken(activeTokenIndex, -1);
    else cardEl.innerHTML = `<p class="candidate-note">${t.noMatches}</p>`;
  }

  analyzeBtn?.addEventListener('click', analyze);
  readAllBtn?.addEventListener('click', () => {
    const text = input.value.trim();
    if (text) speak(text, readAllBtn, statusEl);
  });
  closeBtn?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  return {
    refreshLanguage() {
      renderSampleBar();
      if (!dialog.open) return;
      renderVocabSummary();
      if (activeTokenIndex >= 0) {
        const tk = currentTokens[activeTokenIndex];
        if (tk?.isElision) selectElision(activeTokenIndex, tk.raw.toLocaleLowerCase('fr').replace(/[’ʼ]/g, "'").replace('’', "'"));
        else selectToken(activeTokenIndex, activeCandidateIndex);
      }
    },
    open(initialText = '') {
      renderSampleBar();
      if (initialText) input.value = initialText;
      else if (!input.value.trim()) input.value = SAMPLES[0].text;
      dialog.showModal();
      analyze();
    },
  };
}
