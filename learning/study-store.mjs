const STUDY_KEY = 'wordcloud.study.v1';
const PERSONAL_KEY = 'wordcloud.personal.v2';
const VALID_MASTERY = new Set(['new', 'learning', 'known']);

export function studyKey(node) {
  if (!node || typeof node !== 'object' || node.status === 'sample') return '';
  if (node.personal) return node.id ? `mine:${String(node.id)}` : '';
  if (!node.word || !node.pos) return '';
  return `${node.word}|${node.pos}`;
}

function sanitizeCard(card) {
  if (card == null) return null;
  if (typeof card !== 'object' || Array.isArray(card)) throw new Error('invalid card');
  const due = new Date(card.due);
  if (Number.isNaN(due.getTime())) throw new Error('invalid card due');
  return { ...card, due: due.toISOString() };
}

function sanitizeRecord(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('invalid record');
  const mastery = VALID_MASTERY.has(raw.mastery) ? raw.mastery : 'new';
  const favorite = Boolean(raw.favorite);
  const card = sanitizeCard(raw.card ?? null);
  const record = { favorite, mastery, card };
  if (typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt))) {
    record.updatedAt = raw.updatedAt;
  }
  return record;
}

function readJson(storage, key, fallback) {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

function readStudyMap(storage) {
  const payload = readJson(storage, STUDY_KEY, {});
  const source = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload.records && typeof payload.records === 'object' ? payload.records : payload)
    : {};
  const map = new Map();
  for (const [key, value] of Object.entries(source)) {
    if (!key || key === 'version' || key === 'records') continue;
    try {
      const clean = sanitizeRecord(value);
      if (clean.favorite || clean.mastery !== 'new' || clean.card) {
        map.set(key, clean);
      }
    } catch (_) {
      // Ignore corrupted individual entries on initial read
    }
  }
  return map;
}

function sanitizePersonal(raw, officialIds) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('invalid personal data');
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) throw new Error('invalid personal arrays');
  const nodes = raw.nodes.map((node) => {
    if (!node || typeof node !== 'object' || !node.id || typeof node.word !== 'string' || !node.word.trim()) {
      throw new Error('invalid personal node');
    }
    return {
      id: String(node.id),
      word: node.word.trim(),
      pos: typeof node.pos === 'string' && node.pos.trim() ? node.pos.trim() : '我的词',
      gloss: typeof node.gloss === 'string' ? node.gloss : '',
      note: typeof node.note === 'string' ? node.note : '',
      x: Number.isFinite(Number(node.x)) ? Number(node.x) : 0,
      y: Number.isFinite(Number(node.y)) ? Number(node.y) : 0,
      size: Number.isFinite(Number(node.size)) ? Number(node.size) : 3.4,
    };
  });
  const personalIdSet = new Set(nodes.map((n) => n.id));
  const validEndpoint = (id) => personalIdSet.has(id) || (officialIds ? officialIds.has(id) : true);
  const edges = raw.edges.map((edge) => {
    if (!edge || typeof edge !== 'object') throw new Error('invalid personal edge');
    const a = String(edge.a ?? '');
    const b = String(edge.b ?? '');
    if (!a || !b || a === b || !validEndpoint(a) || !validEndpoint(b)) {
      throw new Error('invalid personal edge endpoint');
    }
    return {
      a,
      b,
      label: typeof edge.label === 'string' && edge.label.trim() ? edge.label.trim() : '我的联想',
    };
  });
  const notes = {};
  if (raw.notes != null) {
    if (typeof raw.notes !== 'object' || Array.isArray(raw.notes)) throw new Error('invalid personal notes');
    for (const [k, v] of Object.entries(raw.notes)) {
      if (k && typeof v === 'string' && v.trim()) notes[k] = v.trim();
    }
  }
  return { nodes, edges, notes };
}

export function createStudyStore(storage = globalThis.localStorage, options = {}) {
  const officialIds = options.officialIds instanceof Set ? options.officialIds : null;
  let records = readStudyMap(storage);

  function persist() {
    const obj = {};
    for (const [k, v] of records) obj[k] = v;
    storage.setItem(STUDY_KEY, JSON.stringify({ version: 1, records: obj }));
  }

  return {
    get(key) {
      const value = records.get(key);
      return value ? { ...value, card: value.card ? { ...value.card } : null } : undefined;
    },
    entries() {
      return Array.from(records.entries(), ([k, v]) => [k, { ...v, card: v.card ? { ...v.card } : null }]);
    },
    update(key, patch) {
      if (!key) throw new Error('missing key');
      const prev = records.get(key) || { favorite: false, mastery: 'new', card: null };
      const next = sanitizeRecord({ ...prev, ...patch, updatedAt: new Date().toISOString() });
      const prevMap = records;
      const copy = new Map(records);
      if (!next.favorite && next.mastery === 'new' && !next.card) {
        copy.delete(key);
      } else {
        copy.set(key, next);
      }
      records = copy;
      try {
        persist();
      } catch (error) {
        records = prevMap;
        throw error;
      }
      return this.get(key) || { favorite: false, mastery: 'new', card: null };
    },
    exportBackup() {
      const study = {};
      for (const [k, v] of records) study[k] = v;
      const rawPersonal = readJson(storage, PERSONAL_KEY, { nodes: [], edges: [], notes: {} });
      const personal = sanitizePersonal({
        nodes: Array.isArray(rawPersonal?.nodes) ? rawPersonal.nodes : [],
        edges: Array.isArray(rawPersonal?.edges) ? rawPersonal.edges : [],
        notes: rawPersonal?.notes && typeof rawPersonal.notes === 'object' ? rawPersonal.notes : {},
      }, null);
      return JSON.stringify({
        app: 'wordcloud',
        version: 1,
        exportedAt: new Date().toISOString(),
        study,
        personal,
      }, null, 2);
    },
    prepareBackup(json) {
      if (typeof json !== 'string' || !json.trim()) throw new Error('empty backup');
      const parsed = JSON.parse(json);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid backup');
      if (parsed.app !== 'wordcloud' || parsed.version !== 1) throw new Error('incompatible version');
      if (!parsed.study || typeof parsed.study !== 'object' || Array.isArray(parsed.study)) {
        throw new Error('invalid study section');
      }
      const nextRecords = new Map();
      for (const [key, value] of Object.entries(parsed.study)) {
        if (!key) continue;
        const clean = sanitizeRecord(value);
        if (clean.favorite || clean.mastery !== 'new' || clean.card) {
          nextRecords.set(key, clean);
        }
      }
      const personal = sanitizePersonal(parsed.personal ?? { nodes: [], edges: [], notes: {} }, officialIds);
      return { records: nextRecords, personal };
    },
    restoreBackup(json) {
      const prepared = this.prepareBackup(json);
      const prevStudy = storage.getItem(STUDY_KEY);
      const prevPersonal = storage.getItem(PERSONAL_KEY);
      const prevMap = records;
      try {
        records = prepared.records;
        persist();
        storage.setItem(PERSONAL_KEY, JSON.stringify(prepared.personal));
      } catch (error) {
        records = prevMap;
        try {
          if (prevStudy == null) storage.removeItem(STUDY_KEY);
          else storage.setItem(STUDY_KEY, prevStudy);
          if (prevPersonal == null) storage.removeItem(PERSONAL_KEY);
          else storage.setItem(PERSONAL_KEY, prevPersonal);
        } catch (_) {
          // Ignore rollback failure
        }
        throw error;
      }
      return {
        studyCount: records.size,
        personalNodes: prepared.personal.nodes.length,
        personalEdges: prepared.personal.edges.length,
      };
    },
  };
}
