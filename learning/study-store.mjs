const STUDY_KEY = 'wordcloud.study.v1';
const PERSONAL_KEY = 'wordcloud.personal.v2';
const ACTIVITY_KEY = 'wordcloud.study.activity.v1';
const VALID_MASTERY = new Set(['new', 'learning', 'known', 'ignored']);
const MASTERY_RANK = { new: 0, learning: 1, ignored: 2, known: 2 };
const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
const MAX_PERSONAL_NODES = 5000;
const MAX_PERSONAL_EDGES = 10000;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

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
  const clean = { due: due.toISOString() };
  const numFields = ['stability', 'difficulty', 'elapsed_days', 'scheduled_days', 'reps', 'lapses', 'state', 'learning_steps'];
  for (const field of numFields) {
    if (card[field] !== undefined && Number.isFinite(Number(card[field]))) {
      clean[field] = Number(card[field]);
    }
  }
  if (typeof card.last_review === 'string' && !Number.isNaN(Date.parse(card.last_review))) {
    clean.last_review = card.last_review;
  }
  return clean;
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
    if (!key || key === 'version' || key === 'records' || DANGEROUS_KEYS.has(key)) continue;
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
  if (raw.nodes.length > MAX_PERSONAL_NODES || raw.edges.length > MAX_PERSONAL_EDGES) {
    throw new Error('personal graph too large');
  }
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
  const notes = Object.create(null);
  if (raw.notes != null) {
    if (typeof raw.notes !== 'object' || Array.isArray(raw.notes)) throw new Error('invalid personal notes');
    for (const [k, v] of Object.entries(raw.notes)) {
      if (k && !DANGEROUS_KEYS.has(k) && typeof v === 'string' && v.trim()) {
        notes[k] = v.trim();
      }
    }
  }
  return { nodes, edges, notes };
}

function pickMergedCard(aCard, bCard, aTime, bTime) {
  if (!aCard) return bCard ? { ...bCard } : null;
  if (!bCard) return { ...aCard };
  const repsA = Number(aCard.reps || 0);
  const repsB = Number(bCard.reps || 0);
  if (repsA !== repsB) return repsB > repsA ? { ...bCard } : { ...aCard };
  const lrA = aCard.last_review ? Date.parse(aCard.last_review) : 0;
  const lrB = bCard.last_review ? Date.parse(bCard.last_review) : 0;
  if (lrA !== lrB) return lrB > lrA ? { ...bCard } : { ...aCard };
  return bTime > aTime ? { ...bCard } : { ...aCard };
}

function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createStudyStore(storage = globalThis.localStorage, options = {}) {
  const officialIds = options.officialIds instanceof Set ? options.officialIds : null;
  let records = readStudyMap(storage);

  function persist() {
    const obj = Object.create(null);
    for (const [k, v] of records) {
      if (!DANGEROUS_KEYS.has(k)) obj[k] = v;
    }
    storage.setItem(STUDY_KEY, JSON.stringify({ version: 1, records: obj }));
  }

  function readActivity() {
    const raw = readJson(storage, ACTIVITY_KEY, {});
    const clean = Object.create(null);
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const [k, v] of Object.entries(raw)) {
        if (!DANGEROUS_KEYS.has(k) && Number.isFinite(Number(v))) clean[k] = Number(v);
      }
    }
    return clean;
  }

  return {
    get(key) {
      const value = records.get(key);
      return value ? { ...value, card: value.card ? { ...value.card } : null } : undefined;
    },
    entries() {
      return Array.from(records.entries(), ([k, v]) => [k, { ...v, card: v.card ? { ...v.card } : null }]);
    },
    recordReview(date = new Date()) {
      try {
        const day = todayKey(date);
        const activity = readActivity();
        activity[day] = Number(activity[day] || 0) + 1;
        // Keep last 60 days only
        const keys = Object.keys(activity).sort().slice(-60);
        const pruned = {};
        for (const k of keys) pruned[k] = activity[k];
        storage.setItem(ACTIVITY_KEY, JSON.stringify(pruned));
        return pruned[day];
      } catch (_) {
        return 0;
      }
    },
    todayCount(date = new Date()) {
      return Number(readActivity()[todayKey(date)] || 0);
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
      const study = Object.create(null);
      for (const [k, v] of records) {
        if (!DANGEROUS_KEYS.has(k)) study[k] = v;
      }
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
      if (json.length > MAX_BACKUP_BYTES) throw new Error('backup too large');
      const parsed = JSON.parse(json);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid backup');
      if (parsed.app !== 'wordcloud' || parsed.version !== 1) throw new Error('incompatible version');
      if (!parsed.study || typeof parsed.study !== 'object' || Array.isArray(parsed.study)) {
        throw new Error('invalid study section');
      }
      const nextRecords = new Map();
      for (const [key, value] of Object.entries(parsed.study)) {
        if (!key || DANGEROUS_KEYS.has(key)) continue;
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
    mergeBackup(json) {
      const prepared = this.prepareBackup(json);
      const prevStudy = storage.getItem(STUDY_KEY);
      const prevPersonal = storage.getItem(PERSONAL_KEY);
      const prevMap = records;

      const rawCurrentPersonal = readJson(storage, PERSONAL_KEY, { nodes: [], edges: [], notes: {} });
      const currentPersonal = sanitizePersonal({
        nodes: Array.isArray(rawCurrentPersonal?.nodes) ? rawCurrentPersonal.nodes : [],
        edges: Array.isArray(rawCurrentPersonal?.edges) ? rawCurrentPersonal.edges : [],
        notes: rawCurrentPersonal?.notes && typeof rawCurrentPersonal.notes === 'object' ? rawCurrentPersonal.notes : {},
      }, null);

      const nodeById = new Map(currentPersonal.nodes.map((n) => [n.id, n]));
      const nodeByWordPos = new Map(currentPersonal.nodes.map((n) => [`${n.word.toLocaleLowerCase('fr')}|${n.pos}`, n.id]));
      const idRemap = new Map();
      let addedPersonalNodes = 0;
      for (const node of prepared.personal.nodes) {
        const wp = `${node.word.toLocaleLowerCase('fr')}|${node.pos}`;
        if (nodeById.has(node.id)) {
          idRemap.set(node.id, node.id);
        } else if (nodeByWordPos.has(wp)) {
          idRemap.set(node.id, nodeByWordPos.get(wp));
        } else {
          nodeById.set(node.id, node);
          nodeByWordPos.set(wp, node.id);
          idRemap.set(node.id, node.id);
          addedPersonalNodes += 1;
        }
      }

      let addedStudy = 0;
      let updatedStudy = 0;
      const mergedMap = new Map(records);
      for (const [incomingKey, inc] of prepared.records) {
        const mappedId = incomingKey.startsWith('mine:') && idRemap.get(incomingKey.slice(5));
        const key = mappedId ? `mine:${mappedId}` : incomingKey;
        const cur = mergedMap.get(key);
        if (!cur) {
          mergedMap.set(key, inc);
          addedStudy += 1;
          continue;
        }
        const curTime = cur.updatedAt ? Date.parse(cur.updatedAt) : 0;
        const incTime = inc.updatedAt ? Date.parse(inc.updatedAt) : 0;
        const card = pickMergedCard(cur.card, inc.card, curTime, incTime);
        const mastery = incTime > curTime
          ? (MASTERY_RANK[inc.mastery] >= MASTERY_RANK[cur.mastery] || inc.mastery !== 'new' ? inc.mastery : cur.mastery)
          : (MASTERY_RANK[inc.mastery] > MASTERY_RANK[cur.mastery] ? inc.mastery : cur.mastery);
        const favorite = Boolean(cur.favorite || inc.favorite);
        const updatedAt = incTime > curTime ? inc.updatedAt : (cur.updatedAt ?? inc.updatedAt);
        const merged = { favorite, mastery, card, ...(updatedAt ? { updatedAt } : {}) };
        if (JSON.stringify(merged) !== JSON.stringify(cur)) {
          mergedMap.set(key, merged);
          updatedStudy += 1;
        }
      }

      const edgePair = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
      const mergedEdges = [...currentPersonal.edges];
      const seenPairs = new Set(mergedEdges.map((e) => edgePair(e.a, e.b)));
      let addedPersonalEdges = 0;
      for (const edge of prepared.personal.edges) {
        const a = idRemap.get(edge.a) || edge.a;
        const b = idRemap.get(edge.b) || edge.b;
        if (a === b) continue;
        const pk = edgePair(a, b);
        if (!seenPairs.has(pk)) {
          seenPairs.add(pk);
          mergedEdges.push({ a, b, label: edge.label });
          addedPersonalEdges += 1;
        }
      }

      const mergedNotes = Object.assign(Object.create(null), currentPersonal.notes);
      let addedNotes = 0;
      for (const [k, v] of Object.entries(prepared.personal.notes)) {
        const mappedKey = k.startsWith('mine:') ? `mine:${idRemap.get(k.slice(5)) || k.slice(5)}` : k;
        if (!DANGEROUS_KEYS.has(mappedKey) && !Object.hasOwn(mergedNotes, mappedKey)) {
          mergedNotes[mappedKey] = v;
          addedNotes += 1;
        }
      }

      if (nodeById.size > MAX_PERSONAL_NODES || mergedEdges.length > MAX_PERSONAL_EDGES) {
        throw new Error('personal graph too large');
      }

      try {
        records = mergedMap;
        persist();
        storage.setItem(PERSONAL_KEY, JSON.stringify({
          nodes: [...nodeById.values()],
          edges: mergedEdges,
          notes: mergedNotes,
        }));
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

      return { addedStudy, updatedStudy, addedPersonalNodes, addedPersonalEdges, addedNotes };
    },
  };
}
