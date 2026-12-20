export const TRACE_KEY = 'wordcloud.traces.v1';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_STATES = new Set(['core', 'discovered']);
const DEFAULT_SETTINGS = Object.freeze({
  recordLearn: true,
  recordLookup: false,
  showTraces: true,
});

function readStorage(storage, key) {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function sanitizeSettings(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    recordLearn: src.recordLearn === undefined ? DEFAULT_SETTINGS.recordLearn : Boolean(src.recordLearn),
    recordLookup: src.recordLookup === undefined ? DEFAULT_SETTINGS.recordLookup : Boolean(src.recordLookup),
    showTraces: src.showTraces === undefined ? DEFAULT_SETTINGS.showTraces : Boolean(src.showTraces),
  };
}

function sanitizeTrace(raw, fallbackNow) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!VALID_STATES.has(raw.state)) return null;
  const revisitNum = Number(raw.revisitCount);
  const revisitCount = Number.isFinite(revisitNum) && revisitNum >= 0 ? Math.floor(revisitNum) : 0;
  const firstAt = typeof raw.firstAt === 'string' && !Number.isNaN(Date.parse(raw.firstAt)) ? raw.firstAt : fallbackNow;
  const lastAt = typeof raw.lastAt === 'string' && !Number.isNaN(Date.parse(raw.lastAt)) ? raw.lastAt : firstAt;
  const source = typeof raw.source === 'string' && raw.source.trim() ? raw.source.trim() : 'learn';
  return {
    state: raw.state,
    revisitCount,
    firstAt,
    lastAt,
    source,
  };
}

function validKey(key) {
  return typeof key === 'string' && key.length > 0 && !DANGEROUS_KEYS.has(key);
}

/**
 * Create an independent personal knowledge-map trace store.
 * Strictly isolated from FSRS mastery (`wordcloud.study.v1`).
 */
export function createTraceStore({ storage = globalThis.localStorage, now = () => new Date(), onChange } = {}) {
  const nowIso = () => {
    const val = typeof now === 'function' ? now() : new Date();
    return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
  };

  let settings = { ...DEFAULT_SETTINGS };
  let traces = new Map();
  let lastTouchedKey = null;

  function load() {
    const parsed = readStorage(storage, TRACE_KEY);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
    settings = sanitizeSettings(parsed.settings);
    const fallbackNow = nowIso();
    const rawTraces = parsed.traces && typeof parsed.traces === 'object' && !Array.isArray(parsed.traces)
      ? parsed.traces
      : {};
    for (const [key, value] of Object.entries(rawTraces)) {
      if (!validKey(key)) continue;
      const clean = sanitizeTrace(value, fallbackNow);
      if (clean) traces.set(key, clean);
    }
  }

  function persist() {
    const serializedTraces = {};
    for (const [key, value] of traces.entries()) {
      serializedTraces[key] = value;
    }
    const payload = {
      version: 1,
      settings: { ...settings },
      traces: serializedTraces,
    };
    try {
      storage?.setItem(TRACE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore quota / private-mode storage errors
    }
  }

  function notify() {
    onChange?.({ settings: { ...settings }, stats: stats() });
  }

  function getTrace(key) {
    if (!validKey(key)) return null;
    const found = traces.get(key);
    return found ? { ...found } : null;
  }

  function getAllTraces() {
    const out = {};
    for (const [key, value] of traces.entries()) {
      out[key] = { ...value };
    }
    return out;
  }

  function markCore(key, source = 'learn') {
    if (!validKey(key)) return null;
    if (!settings.recordLearn) return getTrace(key);
    const ts = nowIso();
    const existing = traces.get(key);
    const isConsecutive = lastTouchedKey === key;
    lastTouchedKey = key;
    let next;
    if (!existing) {
      next = { state: 'core', revisitCount: 0, firstAt: ts, lastAt: ts, source };
    } else if (existing.state === 'discovered') {
      next = { ...existing, state: 'core', lastAt: ts, source: source || existing.source };
    } else {
      next = {
        ...existing,
        lastAt: ts,
        revisitCount: isConsecutive ? existing.revisitCount : existing.revisitCount + 1,
      };
    }
    traces.set(key, next);
    persist();
    notify();
    return { ...next };
  }

  function markDiscovered(key, source = 'explore') {
    if (!validKey(key)) return null;
    if ((source === 'lookup' || source === 'search' || source === 'reader') && !settings.recordLookup) {
      return getTrace(key);
    }
    const ts = nowIso();
    const existing = traces.get(key);
    const isConsecutive = lastTouchedKey === key;
    lastTouchedKey = key;
    let next;
    if (!existing) {
      next = { state: 'discovered', revisitCount: 0, firstAt: ts, lastAt: ts, source };
    } else if (existing.state === 'core') {
      // Never downgrade a core word to discovered; update revisit count on non-consecutive return.
      next = {
        ...existing,
        lastAt: ts,
        revisitCount: isConsecutive ? existing.revisitCount : existing.revisitCount + 1,
      };
    } else {
      next = {
        ...existing,
        lastAt: ts,
      };
    }
    traces.set(key, next);
    persist();
    notify();
    return { ...next };
  }

  function markRevisit(key, source = 'reencounter') {
    if (!validKey(key)) return null;
    const ts = nowIso();
    const existing = traces.get(key);
    lastTouchedKey = key;
    let next;
    if (!existing) {
      next = { state: 'discovered', revisitCount: 0, firstAt: ts, lastAt: ts, source };
    } else {
      next = {
        ...existing,
        lastAt: ts,
        revisitCount: existing.revisitCount + 1,
      };
    }
    traces.set(key, next);
    persist();
    notify();
    return { ...next };
  }

  function stats() {
    let core = 0;
    let discovered = 0;
    let revisited = 0;
    for (const entry of traces.values()) {
      if (entry.state === 'core') core += 1;
      else if (entry.state === 'discovered') discovered += 1;
      if (entry.revisitCount > 0) revisited += 1;
    }
    return {
      total: core + discovered,
      core,
      discovered,
      revisited,
    };
  }

  function getSettings() {
    return { ...settings };
  }

  function updateSettings(patch = {}) {
    if (!patch || typeof patch !== 'object') return getSettings();
    settings = sanitizeSettings({ ...settings, ...patch });
    persist();
    notify();
    return getSettings();
  }

  function clearTraces() {
    traces = new Map();
    lastTouchedKey = null;
    persist();
    notify();
  }

  load();

  return {
    markCore,
    markDiscovered,
    markRevisit,
    getTrace,
    getAllTraces,
    stats,
    getSettings,
    updateSettings,
    clearTraces,
  };
}
