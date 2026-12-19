import { describe, expect, test } from 'bun:test';
import {
  GIST_FILENAME,
  clearGistConfig,
  loadGistConfig,
  pullGistSync,
  pushGistSync,
  saveGistConfig,
} from '../learning/gist-sync.mjs';
import { createStudyStore } from '../learning/study-store.mjs';

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('gist-sync', () => {
  test('saves, loads, and clears config', () => {
    const storage = makeMemoryStorage();
    expect(loadGistConfig(storage)).toEqual({ token: '', gistId: '', lastSyncedAt: '' });
    saveGistConfig(storage, { token: ' ghp_123 ', gistId: ' abc ', lastSyncedAt: '2026-12-09T10:00:00.000Z' });
    expect(loadGistConfig(storage)).toEqual({
      token: 'ghp_123',
      gistId: 'abc',
      lastSyncedAt: '2026-12-09T10:00:00.000Z',
    });
    clearGistConfig(storage);
    expect(loadGistConfig(storage)).toEqual({ token: '', gistId: '', lastSyncedAt: '' });
  });

  test('pushGistSync creates a private gist when gistId is empty', async () => {
    const storage = makeMemoryStorage();
    const store = createStudyStore(storage);
    store.update('aller|VER', { favorite: true, mastery: 'learning' });

    let captured = null;
    const fetchImpl = async (url, init) => {
      captured = { url, init };
      return {
        ok: true,
        status: 201,
        json: async () => ({ id: 'gist-new-1' }),
      };
    };

    const res = await pushGistSync({ token: 'tok', store, fetchImpl });
    expect(res.created).toBe(true);
    expect(res.gistId).toBe('gist-new-1');
    expect(captured.init.method).toBe('POST');
    const body = JSON.parse(captured.init.body);
    expect(body.public).toBe(false);
    expect(body.files[GIST_FILENAME].content).toContain('aller|VER');
  });

  test('pushGistSync merges remote backup before patching existing gist', async () => {
    const localStorageMem = makeMemoryStorage();
    const localStore = createStudyStore(localStorageMem);
    localStore.update('aller|VER', { favorite: true, mastery: 'learning' });

    const remoteStore = createStudyStore(makeMemoryStorage());
    remoteStore.update('écrire|VER', { favorite: true, mastery: 'known' });
    const remoteJson = remoteStore.exportBackup();

    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, method: init.method, body: init.body });
      if (init.method === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'gist-42',
            files: { [GIST_FILENAME]: { content: remoteJson, truncated: false } },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ id: 'gist-42' }) };
    };

    const res = await pushGistSync({ token: 'tok', gistId: 'gist-42', store: localStore, fetchImpl });
    expect(res.created).toBe(false);
    expect(res.merged.addedStudy).toBe(1);
    expect(localStore.get('écrire|VER')?.mastery).toBe('known');
    expect(calls.map((c) => c.method)).toEqual(['GET', 'PATCH']);
    expect(calls[1].body).toContain('aller|VER');
    expect(calls[1].body).toContain('écrire|VER');
  });

  test('pullGistSync supports truncated files via raw_url and throws on 404', async () => {
    const store = createStudyStore(makeMemoryStorage());
    const remoteStore = createStudyStore(makeMemoryStorage());
    remoteStore.update('jour|NOM', { favorite: true, mastery: 'learning' });
    const remoteJson = remoteStore.exportBackup();

    const fetchImpl = async (url) => {
      if (url.endsWith('/raw')) {
        return { ok: true, status: 200, text: async () => remoteJson };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'gist-99',
          files: {
            [GIST_FILENAME]: {
              truncated: true,
              raw_url: 'https://gist.githubusercontent.com/raw',
            },
          },
        }),
      };
    };

    const res = await pullGistSync({ token: 'tok', gistId: 'gist-99', store, fetchImpl });
    expect(res.merged.addedStudy).toBe(1);
    expect(store.get('jour|NOM')?.favorite).toBe(true);

    await expect(
      pullGistSync({
        token: 'tok',
        gistId: 'missing',
        store,
        fetchImpl: async () => ({ ok: false, status: 404 }),
      })
    ).rejects.toMatchObject({ status: 404 });
  });

  test('validates token/gistId against injection and supports persistToken: false', async () => {
    const storage = makeMemoryStorage();
    const saved = saveGistConfig(storage, {
      token: 'ghp_secret123',
      gistId: 'gist-1',
      persistToken: false,
    });
    expect(saved.token).toBe('');
    expect(loadGistConfig(storage).token).toBe('');
    expect(loadGistConfig(storage).gistId).toBe('gist-1');

    const store = createStudyStore(storage);
    await expect(
      pushGistSync({ token: 'bad\ntoken', store, fetchImpl: async () => ({ ok: true }) })
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      pullGistSync({ token: 'tok', gistId: '../etc/passwd', store, fetchImpl: async () => ({ ok: true }) })
    ).rejects.toMatchObject({ status: 400 });
  });
});
