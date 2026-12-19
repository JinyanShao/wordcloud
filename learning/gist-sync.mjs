const GIST_CONFIG_KEY = 'wordcloud.gistSync.v1';
export const GIST_FILENAME = 'wordcloud-sync.json';
const GIST_API_BASE = 'https://api.github.com/gists';
const VALID_GIST_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const UNSAFE_TOKEN_RE = /[\s\x00-\x1f\x7f]|[^\x21-\x7e]/;

export function isLikelyGitHubToken(token) {
  const clean = String(token || '').trim();
  return /^(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{10,}$|^github_pat_[A-Za-z0-9_]{20,}$/.test(clean);
}

function validateGistToken(rawToken) {
  const cleanToken = String(rawToken || '').trim();
  if (!cleanToken) throw makeHttpError(400, 'missing token');
  if (UNSAFE_TOKEN_RE.test(cleanToken)) throw makeHttpError(400, 'invalid token format');
  return cleanToken;
}

function validateGistId(rawId, { required = false } = {}) {
  const cleanId = String(rawId || '').trim();
  if (!cleanId) {
    if (required) throw makeHttpError(400, 'missing gistId');
    return '';
  }
  if (!VALID_GIST_ID_RE.test(cleanId)) throw makeHttpError(400, 'invalid gistId format');
  return cleanId;
}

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
  const persistToken = config.persistToken !== false;
  const clean = {
    token: persistToken ? String(config.token || '').trim() : '',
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
    let parsedUrl;
    try {
      parsedUrl = new URL(file.raw_url);
    } catch (_) {
      throw makeHttpError(400, 'Invalid gist raw_url');
    }
    if (parsedUrl.protocol !== 'https:' || !['gist.githubusercontent.com', 'api.github.com'].includes(parsedUrl.hostname)) {
      throw makeHttpError(400, 'Untrusted gist raw_url origin');
    }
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
  const cleanToken = validateGistToken(token);
  const cleanId = validateGistId(gistId, { required: true });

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
  const cleanToken = validateGistToken(token);
  const cleanId = validateGistId(gistId, { required: false });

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
