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
    patterns: [/^(ré)?écri(re|t|ts|te|tes|ture|vain)/i, /^(dé|ré)cri(re|t|ts|te|tes)$/i, /scri(p|b|v|t|re$)/i],
    exclude: [/^écrin/i, /^écrier/i, /^décrier/i],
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
    patterns: [
      /^(re|rede|de|con|contre|inter|par|pro|pré|sou|sub|ad|sur|a|bien)?ven(ir|u|us|ue|ues|ant|ement|tion|tionner)$/i,
      /^(re|rede|de|con|inter|par|pro|pré|sou|sub)?vien/i,
      /^(avenir|événement|avènement)$/i,
    ],
    exclude: [/^vent/i, /^vend/i, /^venge/i, /^venin/i],
  },
  {
    id: 'fac',
    root: 'fac- / fai- / fic-',
    origin: 'latin',
    meaning_zh: '做、制造',
    meaning_fr: 'faire, fabriquer',
    color: '#c7465d',
    patterns: [
      /^(dé|re|par|satis|contre|bien|mal|mé)?fai(re|ts?|tes?|s(ant|able|abilité|eur)|teur)$/i,
      /^savoir-faire$/i,
      /^parfaitement$/i,
      /^(satis|stupé|putré|tumé|torré|dif)?fac(t|il|ult|on)/i,
      /^diffic(ile|ilement|ulté)$/i,
      /^(in)?efficac(e|ité)$/i,
      /^(ef|af|of|suf|con|dé|in|per|béné|arti|édi|sacri|super)fic(a|i|e)/i,
    ],
    exclude: [/^faibl/i, /^faim/i, /^faill/i, /^défaill/i, /^faisc/i, /^face$/i, /^façade/i, /^fâch/i, /^ficell/i],
  },
  {
    id: 'mit',
    root: 'mit- / met- / mis-',
    origin: 'latin',
    meaning_zh: '送、放、派',
    meaning_fr: 'envoyer, mettre',
    color: '#7859a6',
    patterns: [
      /^(ad|com|compro|dé|é|o|per|pro|re|retrans|sou|trans)?met(tre|s|t)/i,
      /^(ad|com|compro|dé|é|o|per|pro|re|ré|retrans|sou|trans)?mis(s|e|$)/i,
      /^promesse$/i,
    ],
    exclude: [/^météo/i, /^métier/i, /^métal/i, /^mètre/i, /^misèr/i],
  },
  {
    id: 'port',
    root: 'port-',
    origin: 'latin',
    meaning_zh: '携带、运送',
    meaning_fr: 'porter, transporter',
    color: '#2e6e65',
    patterns: [
      /^(ap|com|dé|em|ex|im|insup|rap|re|rem|sup|trans)?port(er|é|ée|a|age|ant|atif|ement|eur|euse|able|ance|ation)$/i,
      /^(ap|rap|sup|trans)port$/i,
      /^port(efeuille|emanteau)$/i,
    ],
    exclude: [/^portug/i, /^portrait/i, /^portraire/i, /^port$/i, /^porte$/i, /^portail$/i, /^passeport$/i, /^aéroport$/i, /^opportun/i, /^importun/i],
    excludeWordPos: ['comporte|NOM'],
  },
  {
    id: 'ten',
    root: 'ten- / tien-',
    origin: 'latin',
    meaning_zh: '握住、保持',
    meaning_fr: 'tenir, garder',
    color: '#9d5c20',
    patterns: [
      /^(ap|appar|abs|con|dé|entre|main|ob|re|sou)?ten(ir|u|ue|ant|tion|able|ance)/i,
      /^(ap|appar|con|dé|entre|main|ob|re|sou)?tien/i,
    ],
    exclude: [/^tente/i, /^tenter/i, /^tendre/i, /^tennis/i],
  },
  {
    id: 'vid',
    root: 'vid- / vis- / voi-',
    origin: 'latin',
    meaning_zh: '看、视觉',
    meaning_fr: 'voir, regarder',
    color: '#3477b8',
    patterns: [
      /^(re|pré|entre|pour)?voi(r|s|t|yant)/i,
      /^(in|impré|pré|ré|télé|audio)?vis(ion|uel|ible|ibilité|iter|ite|age|er|eur|a)/i,
      /^envisager$/i,
      /^(re|entre)?vue$/i,
      /^évid(ent|ence)/i,
      /^vidéo/i,
    ],
    exclude: [/^voix/i, /^voie/i, /^voisin/i, /^voile/i, /^voiture/i, /^voire$/i, /^divis/i, /^devis/i],
  },
  {
    id: 'dic',
    root: 'dic- / di-',
    origin: 'latin',
    meaning_zh: '说、宣告',
    meaning_fr: 'dire, énoncer',
    color: '#c07a22',
    patterns: [
      /^(contre|inter|mé|pré|re)?di(re|t|te|tes|ts|sant|sance)$/i,
      /^dic(t|tion)/i,
      /^(in|inter|dé|pré|malé|contra)?dic(a(t|tion|teur|tif|tive|ce)|tion|toire)/i,
    ],
    exclude: [/^dimanche/i, /^dieu/i, /^dîner/i, /^diff/i, /^dig/i, /^direct/i, /^disc/i, /^disp/i, /^dist/i, /^diss/i, /^médit/i],
  },
  {
    id: 'pos',
    root: 'pos-',
    origin: 'latin',
    meaning_zh: '放置、摆设',
    meaning_fr: 'poser, placer',
    color: '#278867',
    patterns: [
      /^(ap|com|dé|décom|dis|ex|im|juxta|op|prédis|pro|re|recom|sup|super|trans)?pos(er|é|ition|iteur|itif|itivement|ant|able)/i,
    ],
    exclude: [/^possib/i, /^posséd/i, /^poste/i, /^pause$/i],
  },
  {
    id: 'spect',
    root: 'spect- / spic-',
    origin: 'latin',
    meaning_zh: '看、观察',
    meaning_fr: 'regarder, observer',
    color: '#6f647d',
    patterns: [
      /spect(acle|aculaire|ateur|re|er|if|ive)/i,
      /^(a|circon|in|per|pro|re|rétro|su|télé)?spect/i,
      /^perspicac(e|ité)$/i,
    ],
    exclude: [],
  },
  {
    id: 'spir',
    root: 'spir-',
    origin: 'latin',
    meaning_zh: '呼吸、精神',
    meaning_fr: 'souffler, respirer',
    color: '#3477b8',
    patterns: [/^(a|con|ex|in|per|re|tran)?spir(er|é|ation|ateur|atoire|it|ant)/i, /^esprit$/i],
    exclude: [],
  },
  {
    id: 'tract',
    root: 'tract- / trai-',
    origin: 'latin',
    meaning_zh: '拉、引出',
    meaning_fr: 'tirer, entraîner',
    color: '#b96d22',
    patterns: [
      /^(at|con|décon|dis|ex|re|ré|sou|sous|abs)?tract/i,
      /^(at|dis|ex|mal|re|sou|sous)?trai(re|t|te|té|ter|tement|nement)/i,
      /^portrait$/i,
    ],
    exclude: [],
  },
  {
    id: 'press',
    root: 'press- / prim-',
    origin: 'latin',
    meaning_zh: '压、挤、印',
    meaning_fr: 'presser, imprimer',
    color: '#c7465d',
    patterns: [
      /^(com|dé|décom|em|ex|im|op|re|ré|sup)?press(er|ion|if|ive|é|e|ant|ement)/i,
      /^(com|dé|ex|im|ré|sup)prim(er|é|erie)$/i,
    ],
    exclude: [/^pressent/i],
  },
  {
    id: 'grad',
    root: 'grad- / gress-',
    origin: 'latin',
    meaning_zh: '步、走、等级',
    meaning_fr: 'marcher, degré',
    color: '#278867',
    patterns: [
      /grad(e|uel|uer|uation|ation|in)/i,
      /^degré$/i,
      /^(a|con|dé|di|in|pro|ré|trans)?gress(er|eur|ion|if|ive|ivité)/i,
    ],
    exclude: [/^allégress/i],
  },
  {
    id: 'mov',
    root: 'mov- / mob- / mot-',
    origin: 'latin',
    meaning_zh: '移动、推动',
    meaning_fr: 'mouvoir, bouger',
    color: '#7859a6',
    patterns: [
      /^(é|pro)?mouv(oir|ement|ant)/i,
      /^(im|auto|pro)?mob(il|le)/i,
      /^(é|pro|loco)?mot(if|iv|ion|eur|rice)/i,
    ],
    exclude: [/^mot$/i, /^moto/i],
  },
  {
    id: 'cap',
    root: 'cap- / cept- / cev-',
    origin: 'latin',
    meaning_zh: '抓取、容纳',
    meaning_fr: 'prendre, saisir',
    color: '#9d5c20',
    patterns: [
      /^(ac|con|dé|ex|in|ina|per|ré|sus)?c?cept(er|ion|ible|acle|eur|rice|able|ation|$)/i,
      /^(a|ac|con|dé|incon|per|re)?(per)?cev(oir|able)/i,
      /^(in)?cap(able|acité)/i,
      /^capt(ur|if|ive|iv|er|eur)/i,
    ],
    exclude: [/^capit/i, /^capuch/i, /^capric/i, /^capot/i],
  },
  {
    id: 'leg',
    root: 'leg- / lect- / li-',
    origin: 'latin',
    meaning_zh: '读、选、收集',
    meaning_fr: 'lire, choisir',
    color: '#2e6e65',
    patterns: [
      /^(é|re)?lire$/i,
      /^élite$/i,
      /^(il|re)?lisible/i,
      /^(col|é|intel|prédi|re|sé)?lect(eur|rice|ure|ion|if|ive|uel|ivité|orat|e$|er)/i,
    ],
    exclude: [/^lit$/i, /^lis$/i, /^liste/i, /^litre/i, /^liter/i, /^litt[éo]/i, /^lisse/i, /^liser/i, /^légume/i, /^léger/i],
    excludeWordPos: ['lire|NOM'],
  },
  {
    id: 'graph',
    root: 'graph- / gram-',
    origin: 'greek',
    meaning_zh: '写、画、记录',
    meaning_fr: 'écrire, dessiner',
    color: '#3477b8',
    patterns: [/graph(e|ie|ique|ème)/i, /gramm(e|aire|atique|er|able)/i],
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
    patterns: [/chron(o|ique|ologie|omètre)/i, /^synchronis(er|ation)$/i],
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
    patterns: [/^bio/i, /biolog/i, /^antibiotique$/i, /^microbe$/i],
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

function matchesRoot(nodeOrWord, entry) {
  const word = typeof nodeOrWord === 'string' ? nodeOrWord : nodeOrWord?.word;
  const pos = typeof nodeOrWord === 'object' && nodeOrWord?.pos ? String(nodeOrWord.pos) : '';
  if (!word) return false;
  if (pos && entry.excludeWordPos?.includes(`${word.toLocaleLowerCase('fr')}|${pos}`)) return false;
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
      if (matchesRoot(node, entry)) {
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

  // Compute natural cloud radius per galaxy
  const prepared = activeGalaxies.map((galaxy, idx) => ({
    ...galaxy,
    orderIdx: idx,
    inkColor: galaxy.origin === 'greek' ? '#2e6e65' : '#4a4b45',
    radius: Math.min(115, Math.max(52, 38 + Math.sqrt(galaxy.members.length) * 13)),
  }));

  // Sort largest hubs toward inner celestial rings for balanced composition
  const placed = prepared
    .slice()
    .sort((a, b) => b.members.length - a.members.length || a.orderIdx - b.orderIdx);

  const goldenAngle = 2.399963229728653;
  placed.forEach((g, i) => {
    if (i === 0) {
      g.cx = 0;
      g.cy = 0;
      return;
    }
    const angle = i * goldenAngle + 0.4;
    const dist = 135 + Math.sqrt(i) * 132;
    g.cx = Math.cos(angle) * dist * 1.42;
    g.cy = Math.sin(angle) * dist * 0.92;
  });

  // Deterministic circle-packing relaxation with generous label clearance
  for (let iter = 0; iter < 60; iter += 1) {
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i];
        const b = placed[j];
        let dx = b.cx - a.cx;
        let dy = b.cy - a.cy;
        const dist = Math.hypot(dx, dy) || 0.01;
        const minDist = a.radius + b.radius + 78;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.5;
          dx /= dist;
          dy /= dist;
          a.cx -= dx * push;
          a.cy -= dy * push;
          b.cx += dx * push;
          b.cy += dy * push;
        }
      }
    }
  }

  // Re-center constellation around (0, 0)
  const meanX = placed.reduce((s, g) => s + g.cx, 0) / Math.max(1, placed.length);
  const meanY = placed.reduce((s, g) => s + g.cy, 0) / Math.max(1, placed.length);
  for (const g of placed) {
    g.cx -= meanX;
    g.cy -= meanY;
  }

  function buildConstellationLinks(members, positions) {
    const n = members.length;
    if (n <= 1) return [];
    const pts = members.map((m) => positions.get(m.id));
    const inTree = new Array(n).fill(false);
    inTree[0] = true;
    const links = [];
    for (let step = 1; step < n; step += 1) {
      let bestU = -1;
      let bestV = -1;
      let bestD = Infinity;
      for (let u = 0; u < n; u += 1) {
        if (!inTree[u]) continue;
        for (let v = 0; v < n; v += 1) {
          if (inTree[v]) continue;
          const d = Math.hypot(pts[u].x - pts[v].x, pts[u].y - pts[v].y);
          if (d < bestD) {
            bestD = d;
            bestU = u;
            bestV = v;
          }
        }
      }
      if (bestV !== -1) {
        inTree[bestV] = true;
        links.push([bestU, bestV]);
      }
    }
    return links;
  }

  const galaxies = placed.map((galaxy) => {
    const positions = new Map();
    const tilt = galaxy.orderIdx * 0.65;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    galaxy.members.forEach((member, mIdx) => {
      if (mIdx === 0) {
        positions.set(member.id, { x: galaxy.cx, y: galaxy.cy });
        return;
      }
      const norm = (mIdx + 0.5) / galaxy.members.length;
      const organicJitter = 1 + 0.18 * Math.sin(mIdx * 2.3 + galaxy.orderIdx * 1.1);
      const r = (18 + Math.sqrt(norm) * (galaxy.radius - 18)) * organicJitter;
      const angle = mIdx * goldenAngle + galaxy.orderIdx * 0.85;
      // Subtle organic elliptical silhouette (1.14 : 0.86) rotated per cluster
      const lx = Math.cos(angle) * r * 1.14;
      const ly = Math.sin(angle) * r * 0.86;
      positions.set(member.id, {
        x: galaxy.cx + lx * cosT - ly * sinT,
        y: galaxy.cy + lx * sinT + ly * cosT,
      });
    });

    const links = buildConstellationLinks(galaxy.members, positions);
    return {
      ...galaxy,
      positions,
      links,
    };
  });

  const galaxyById = new Map(galaxies.map((g) => [g.id, g]));
  const nodePositions = new Map();
  for (const g of galaxies) {
    for (const [id, pos] of g.positions) {
      nodePositions.set(id, { ...pos, galaxyId: g.id, color: g.inkColor });
    }
  }

  return { galaxies, galaxyById, nodePositions };
}
