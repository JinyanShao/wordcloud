const GIST_CONFIG_KEY = 'wordcloud.gistSync.v1';
export const GIST_FILENAME = 'wordcloud-sync.json';
const GIST_API_BASE = 'https://api.github.com/gists';

export function loadGistConfig(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(GIST_CONFIG_KEY);
    if (!raw) return { token: '', gistId: '', lastSyncedAt: '' };
    const parsed = JSON.parse(raw);
    return {
      token: typeof parsed?.token === 'string' ? parsed.token.trim() : '',
      gistId: typeof parsed?.gistId === 'string' ? parsed.gistId.trim() : '',
      lastSyncedAt: typeof parsed?.lastSyncedAt === 'string' ? parsed.lastSyncedAt : '',
    };
  } catch (_) {
    return { token: '', gistId: '', lastSyncedAt: '' };
  }
}

export function saveGistConfig(storage = globalThis.localStorage, config = {}) {
  const clean = {
    token: String(config.token || '').trim(),
    gistId: String(config.gistId || '').trim(),
    lastSyncedAt: String(config.lastSyncedAt || ''),
  };
  storage?.setItem(GIST_CONFIG_KEY, JSON.stringify(clean));
  return clean;
}

export function clearGistConfig(storage = globalThis.localStorage) {
  storage?.removeItem(GIST_CONFIG_KEY);
}

function gistHeaders(token) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

function makeHttpError(status, message) {
  const err = new Error(message || `HTTP ${status}`);
  err.status = status;
  return err;
}

async function readGistContent(gistData, token, fetchImpl) {
  const file = gistData?.files?.[GIST_FILENAME];
  if (!file) return '';
  if (file.truncated && file.raw_url) {
    const rawRes = await fetchImpl(file.raw_url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!rawRes.ok) throw makeHttpError(rawRes.status, 'Failed to fetch truncated gist file');
    return rawRes.text();
  }
  return typeof file.content === 'string' ? file.content : '';
}

export async function pullGistSync({
  token,
  gistId,
  store,
  fetchImpl = globalThis.fetch,
}) {
  const cleanToken = String(token || '').trim();
  const cleanId = String(gistId || '').trim();
  if (!cleanToken) throw makeHttpError(400, 'missing token');
  if (!cleanId) throw makeHttpError(400, 'missing gistId');

  const res = await fetchImpl(`${GIST_API_BASE}/${encodeURIComponent(cleanId)}`, {
    method: 'GET',
    headers: gistHeaders(cleanToken),
  });
  if (!res.ok) throw makeHttpError(res.status, 'Failed to fetch gist');

  const data = await res.json();
  const content = await readGistContent(data, cleanToken, fetchImpl);
  if (!content) throw makeHttpError(404, 'missing sync file in gist');

  const merged = store.mergeBackup(content);
  return {
    gistId: cleanId,
    merged,
    syncedAt: new Date().toISOString(),
  };
}

export async function pushGistSync({
  token,
  gistId = '',
  store,
  fetchImpl = globalThis.fetch,
}) {
  const cleanToken = String(token || '').trim();
  const cleanId = String(gistId || '').trim();
  if (!cleanToken) throw makeHttpError(400, 'missing token');

  let merged = null;
  if (cleanId) {
    const getRes = await fetchImpl(`${GIST_API_BASE}/${encodeURIComponent(cleanId)}`, {
      method: 'GET',
      headers: gistHeaders(cleanToken),
    });
    if (!getRes.ok) throw makeHttpError(getRes.status, 'Failed to fetch gist');
    const existing = await getRes.json();
    const remoteContent = await readGistContent(existing, cleanToken, fetchImpl);
    if (remoteContent) {
      merged = store.mergeBackup(remoteContent);
    }

    const patchRes = await fetchImpl(`${GIST_API_BASE}/${encodeURIComponent(cleanId)}`, {
      method: 'PATCH',
      headers: gistHeaders(cleanToken),
      body: JSON.stringify({
        files: {
          [GIST_FILENAME]: { content: store.exportBackup() },
        },
      }),
    });
    if (!patchRes.ok) throw makeHttpError(patchRes.status, 'Failed to update gist');

    return {
      gistId: cleanId,
      created: false,
      merged,
      syncedAt: new Date().toISOString(),
    };
  }

  const createRes = await fetchImpl(GIST_API_BASE, {
    method: 'POST',
    headers: gistHeaders(cleanToken),
    body: JSON.stringify({
      description: 'wordcloud study & personal graph sync',
      public: false,
      files: {
        [GIST_FILENAME]: { content: store.exportBackup() },
      },
    }),
  });
  if (!createRes.ok) throw makeHttpError(createRes.status, 'Failed to create gist');
  const created = await createRes.json();
  if (!created?.id) throw makeHttpError(500, 'Missing gist id in response');

  return {
    gistId: String(created.id),
    created: true,
    merged: null,
    syncedAt: new Date().toISOString(),
  };
}
