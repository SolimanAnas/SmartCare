const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const { test, expect } = require('@playwright/test');

const root = join(__dirname, '..');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const origin = 'https://example.test';
const scope = origin + '/SmartCare/';
const activeVersion = '0123456789';
const current = 'smartcare-' + activeVersion;
const retired = 'smartcare-abcdef0987';
const preserved = ['smartcare-cpg-v1', 'smartcare-not-a-shell', 'zad-muslim-v249', 'audio-cache-v1', 'diwan-runtime', 'dcas-cpg-v8.3'];

function mockCaches() {
  const entries = new Set([current, retired, ...preserved]);
  return {
    keys: async () => [...entries],
    delete: async name => entries.delete(name),
  };
}

test('worker activation removes only retired SmartCare shell caches', async () => {
  const caches = mockCaches();
  const handlers = {};
  runInNewContext(sw, {
    caches,
    console: { log() {} },
    importScripts() {},
    self: {
      __PRECACHE_VERSION: activeVersion,
      __PRECACHE: [],
      addEventListener(type, cb) { handlers[type] = cb; },
      clients: { claim: async () => {} },
    },
  });
  let cleanup;
  handlers.activate({ waitUntil(promise) { cleanup = promise; } });
  await cleanup;
  expect(await caches.keys()).toEqual([current, ...preserved]);
});

const clearCacheSource = html.match(/async function runClearCache\(\) \{[\s\S]*?^    \}/m)[0];

for (const [name, registrationScope, registeredScript, shouldUnregister] of [
  ['own worker', scope, scope + 'sw.js', true],
  ['ancestor worker', origin + '/', origin + '/sw.js', false],
  ['unexpected same-scope worker', scope, scope + 'another-worker.js', false],
]) {
  test('Clear Cache preserves unrelated data: ' + name, async () => {
    const caches = mockCaches();
    let requestedScope;
    let unregisters = 0;
    let prompts = 0;
    let reloads = 0;
    const registration = {
      scope: registrationScope,
      active: { scriptURL: registeredScript },
      unregister: async () => { unregisters++; },
    };
    const navigator = {
      serviceWorker: {
        getRegistration: async url => { requestedScope = url; return registration; },
        getRegistrations: async () => { throw Error('Do not enumerate sibling workers'); },
      },
    };
    await runInNewContext(clearCacheSource + '\nrunClearCache();', {
      URL,
      caches,
      navigator,
      document: { baseURI: scope + 'index.html?theme=dark' },
      window: { caches, location: { reload: () => { reloads++; } } },
      confirm: () => { prompts++; return false; },
    });
    expect(requestedScope).toBe(scope);
    expect(await caches.keys()).toEqual(preserved);
    expect(unregisters).toBe(Number(shouldUnregister));
    expect(prompts).toBe(1);
    expect(reloads).toBe(1);
  });
}
