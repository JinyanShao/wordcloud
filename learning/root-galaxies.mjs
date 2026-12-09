/**
 * Curated Latin and Greek root galaxies for French lexical exploration.
 * Groups nodes into distinct spatial nebulae by shared etymological stems.
 */

export const ROOT_GALAXIES = [
  {
    id: 'scrib',
    root: 'scrib- / écri-',
    origin: 'latin',
    meaning_zh: '写、刻画',
    meaning_fr: 'écrire, tracer',
    color: '#3477b8',
    patterns: [/^écri/i, /scri(p|b|v|t)/i],
    exclude: [/^écrin$/i],
  },
  {
    id: 'duc',
    root: 'duc- / dui-',
    origin: 'latin',
    meaning_zh: '引导、带来',
    meaning_fr: 'conduire, mener',
    color: '#278867',
    patterns: [/dui(r|s|t)/i, /duc(t|eur|tion|atif|a)/i],
    exclude: [/^enduit$/i],
  },
  {
    id: 'ven',
    root: 'ven- / vien-',
    origin: 'latin',
    meaning_zh: '来、到达',
    meaning_fr: 'venir, arriver',
    color: '#b96d22',
    patterns: [/^(re|de|con|inter|pré|sou|ad|sur|a)?ven(ir|u|ue|ant|ement|tion|ir)/i, /^(re|de|con|inter|pré|sou)?vien/i, /^avenir$/i, /^événement$/i],
    exclude: [/^vent/i, /^vend/i, /^venge/i, /^venin/i],
  },
  {
    id: 'fac',
    root: 'fac- / fai- / fic-',
    origin: 'latin',
    meaning_zh: '做、制造',
    meaning_fr: 'faire, fabriquer',
    color: '#c7465d',
    patterns: [/^fai(re|t|s)/i, /^(dé|re|satis|contre)?fai/i, /fac(t|il|ult|on)/i, /^(ef|af|of|suf|con|dé|in|per)?fic(a|i|e)/i],
    exclude: [/^faible/i, /^faim/i, /^face$/i, /^façade/i, /^fâch/i],
  },
  {
    id: 'mit',
    root: 'mit- / met- / mis-',
    origin: 'latin',
    meaning_zh: '送、放、派',
    meaning_fr: 'envoyer, mettre',
    color: '#7859a6',
    patterns: [/^(ad|com|é|o|per|pro|re|sou|trans)?met(tre|s|t)/i, /^(ad|com|dé|é|o|per|pro|re|sou|trans)?mis(s|e)/i],
    exclude: [/^météo/i, /^métier/i, /^métal/i, /^mètre/i, /^misèr/i],
  },
  {
    id: 'port',
    root: 'port-',
    origin: 'latin',
    meaning_zh: '携带、运送',
    meaning_fr: 'porter, transporter',
    color: '#2e6e65',
    patterns: [/^(ap|com|de|em|ex|im|op|rap|re|sup|trans)?port(er|e|é|a|age|atif|eur|able|ance|ation)?$/i, /^port(e|ail|efeuille|emanteau)/i],
    exclude: [/^portug/i, /^portrait/i],
  },
  {
    id: 'ten',
    root: 'ten- / tien-',
    origin: 'latin',
    meaning_zh: '握住、保持',
    meaning_fr: 'tenir, garder',
    color: '#9d5c20',
    patterns: [/^(ap|con|dé|entre|main|ob|re|sou)?ten(ir|u|ue|ant|tion|able|ance)/i, /^(ap|con|dé|entre|main|ob|re|sou)?tien/i],
    exclude: [/^tente/i, /^tenter/i, /^tendre/i, /^tennis/i],
  },
  {
    id: 'vid',
    root: 'vid- / vis- / voi-',
    origin: 'latin',
    meaning_zh: '看、视觉',
    meaning_fr: 'voir, regarder',
    color: '#3477b8',
    patterns: [/^(re|pré|entre|pour)?voi(r|s|t|yant)/i, /^vis(ion|uel|ible|iter|ite|age|er|eur|a)/i, /^évid(ent|ence)/i, /^vidéo/i],
    exclude: [/^voix/i, /^voie/i, /^voisin/i, /^voile/i, /^voiture/i],
  },
  {
    id: 'dic',
    root: 'dic- / di-',
    origin: 'latin',
    meaning_zh: '说、宣告',
    meaning_fr: 'dire, énoncer',
    color: '#c07a22',
    patterns: [/^(con|inter|mé|pré|re)?di(re|t|s|sant)/i, /^dic(t|tion|ter|tée|tateur|tionnaire)/i, /^(in|dé|pré|contra)?dic(a|t)/i],
    exclude: [/^dimanche/i, /^dieu/i, /^dîner/i, /^diff/i, /^dig/i],
  },
  {
    id: 'pos',
    root: 'pos-',
    origin: 'latin',
    meaning_zh: '放置、摆设',
    meaning_fr: 'poser, placer',
    color: '#278867',
    patterns: [/^(ap|com|dé|dis|ex|im|op|pro|re|sup|trans)?pos(er|é|ition|itif|ant|able)/i, /^pau?se$/i],
    exclude: [/^possib/i, /^posséd/i, /^poste/i],
  },
  {
    id: 'spect',
    root: 'spect- / spic-',
    origin: 'latin',
    meaning_zh: '看、观察',
    meaning_fr: 'regarder, observer',
    color: '#6f647d',
    patterns: [/spect(acle|ateur|re|er|if|ive)/i, /^(a|in|per|pro|re|retro|su)?spect/i],
    exclude: [],
  },
  {
    id: 'spir',
    root: 'spir-',
    origin: 'latin',
    meaning_zh: '呼吸、精神',
    meaning_fr: 'souffler, respirer',
    color: '#3477b8',
    patterns: [/^(a|con|ex|in|per|re|tran)?spir(er|é|ation|it|ant)/i, /^esprit$/i],
    exclude: [],
  },
  {
    id: 'tract',
    root: 'tract- / trai-',
    origin: 'latin',
    meaning_zh: '拉、引出',
    meaning_fr: 'tirer, entraîner',
    color: '#b96d22',
    patterns: [/^(at|con|dis|ex|re|sou|abs)?tract/i, /^(at|dis|ex|re|sou)?trai(re|t|te|nement)/i],
    exclude: [],
  },
  {
    id: 'press',
    root: 'press-',
    origin: 'latin',
    meaning_zh: '压、挤、印',
    meaning_fr: 'presser, appuyer',
    color: '#c7465d',
    patterns: [/^(com|dé|ex|im|op|re|sup)?press(er|ion|if|ive|é|e)/i],
    exclude: [],
  },
  {
    id: 'grad',
    root: 'grad- / gress-',
    origin: 'latin',
    meaning_zh: '步、走、等级',
    meaning_fr: 'marcher, degré',
    color: '#278867',
    patterns: [/grad(e|uel|uer|uation|in)/i, /^(a|con|dé|di|in|pro|ré|trans)?gress(er|ion|if|ive)/i],
    exclude: [],
  },
  {
    id: 'mov',
    root: 'mov- / mob- / mot-',
    origin: 'latin',
    meaning_zh: '移动、推动',
    meaning_fr: 'mouvoir, bouger',
    color: '#7859a6',
    patterns: [/^mouv(oir|ement)/i, /^(im|auto|pro)?mob(il|le)/i, /^(é|pro)?mot(if|ion|eur|rice)/i],
    exclude: [/^mot$/i, /^motif/i, /^moto/i],
  },
  {
    id: 'cap',
    root: 'cap- / cept- / cev-',
    origin: 'latin',
    meaning_zh: '抓取、容纳',
    meaning_fr: 'prendre, saisir',
    color: '#9d5c20',
    patterns: [/^(ac|con|dé|ex|per|ré|sus)?cept(er|ion|ible|acle|eur)/i, /^(ac|con|dé|per|re)?cev(oir|able)/i, /^cap(able|acité|tur|ital|itaine)/i],
    exclude: [],
  },
  {
    id: 'leg',
    root: 'leg- / lect- / li-',
    origin: 'latin',
    meaning_zh: '读、选、收集',
    meaning_fr: 'lire, choisir',
    color: '#2e6e65',
    patterns: [/^(é|re)?li(re|s|t|sible)/i, /^(col|é|intel|sé)?lect(eur|ure|ion|if|uel)/i, /^(né|il)?lég(al|it|ible)/i],
    exclude: [/^lit$/i, /^légume/i, /^léger/i],
  },
  {
    id: 'graph',
    root: 'graph- / gram-',
    origin: 'greek',
    meaning_zh: '写、画、记录',
    meaning_fr: 'écrire, dessiner',
    color: '#3477b8',
    patterns: [/graph(e|ie|ique|ème)/i, /gramm(e|aire|atique)/i],
    exclude: [],
  },
  {
    id: 'log',
    root: 'log-',
    origin: 'greek',
    meaning_zh: '言语、学科、逻辑',
    meaning_fr: 'parole, science',
    color: '#6f647d',
    patterns: [/log(ie|ique|ue|iste|iciel)/i],
    exclude: [/^log(er|ement|is)/i],
  },
  {
    id: 'chron',
    root: 'chron-',
    origin: 'greek',
    meaning_zh: '时间',
    meaning_fr: 'temps',
    color: '#c07a22',
    patterns: [/chron(o|ique|ologie|omètre)/i],
    exclude: [],
  },
  {
    id: 'phon',
    root: 'phon-',
    origin: 'greek',
    meaning_zh: '声音',
    meaning_fr: 'voix, son',
    color: '#c7465d',
    patterns: [/phon(e|ie|ique|étique|ographe)/i],
    exclude: [],
  },
  {
    id: 'bio',
    root: 'bio-',
    origin: 'greek',
    meaning_zh: '生命',
    meaning_fr: 'vie',
    color: '#278867',
    patterns: [/^bio/i, /biolog/i],
    exclude: [],
  },
  {
    id: 'geo',
    root: 'géo-',
    origin: 'greek',
    meaning_zh: '大地、地球',
    meaning_fr: 'terre',
    color: '#2e6e65',
    patterns: [/^géo/i],
    exclude: [],
  },
];

function matchesRoot(word, entry) {
  if (!word) return false;
  if (entry.exclude?.some((re) => re.test(word))) return false;
  return entry.patterns.some((re) => re.test(word));
}

/**
 * Assign eligible nodes to curated root galaxies and compute non-overlapping
 * nebula coordinates arranged in a spiral constellation.
 */
export function buildRootGalaxies(nodes) {
  const buckets = new Map(ROOT_GALAXIES.map((g) => [g.id, []]));
  const nodeGalaxy = new Map();

  for (const node of nodes) {
    if (!node || node.status === 'sample' || node.status === 'support' || node.personal) continue;
    for (const entry of ROOT_GALAXIES) {
      if (matchesRoot(node.word, entry)) {
        buckets.get(entry.id).push(node);
        nodeGalaxy.set(node.id, entry.id);
        break;
      }
    }
  }

  const activeGalaxies = ROOT_GALAXIES
    .map((entry) => {
      const members = (buckets.get(entry.id) || [])
        .slice()
        .sort((a, b) => (b.freq || 0) - (a.freq || 0) || a.word.localeCompare(b.word, 'fr'));
      return { ...entry, members };
    })
    .filter((g) => g.members.length >= 2);

  // Arrange galaxies in a 6x4 clean grid around origin (0, 0)
  const cols = 6;
  const rows = Math.ceil(activeGalaxies.length / cols);
  const spacingX = 300;
  const spacingY = 250;
  const offsetX = ((cols - 1) * spacingX) / 2;
  const offsetY = ((rows - 1) * spacingY) / 2;

  const galaxies = activeGalaxies.map((galaxy, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    // Slight stagger on odd rows for organic constellation feel
    const stagger = row % 2 === 1 ? 52 : -26;
    const cx = col * spacingX - offsetX + stagger;
    const cy = row * spacingY - offsetY;
    const radius = Math.min(115, Math.max(58, 44 + Math.sqrt(galaxy.members.length) * 14));

    const positions = new Map();
    const goldenAngle = 2.399963229728653;
    galaxy.members.forEach((member, mIdx) => {
      if (mIdx === 0) {
        positions.set(member.id, { x: cx, y: cy });
        return;
      }
      const norm = (mIdx + 0.5) / galaxy.members.length;
      const r = 22 + Math.sqrt(norm) * (radius - 22);
      const angle = mIdx * goldenAngle + (idx * 0.7);
      positions.set(member.id, {
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
      });
    });

    return {
      ...galaxy,
      cx,
      cy,
      radius,
      positions,
    };
  });

  const galaxyById = new Map(galaxies.map((g) => [g.id, g]));
  const nodePositions = new Map();
  for (const g of galaxies) {
    for (const [id, pos] of g.positions) {
      nodePositions.set(id, { ...pos, galaxyId: g.id, color: g.color });
    }
  }

  return { galaxies, galaxyById, nodePositions };
}
