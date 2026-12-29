/*
 * Keeps the files of the dashboard, so an installed Flui opens without a
 * network, and shows notifications. It never keeps or answers anything the API
 * says: only the names listed here are touched, everything else goes past it.
 */
const CACHE = 'flui-files-1';
const PAGE = '/index.html';
const CONFIG = '/assets/config.json';
const FINGERPRINTED = /^\/(?:chunk|main|polyfills|styles)-[\w-]{8}\.(?:js|css)$/;
const SAME_NAME = /^\/(?:fonts|icons)\/[\w./-]+$/;
const MOST_FILES = 500;

const TEXT = {
  request: ['Your answer is needed', 'An AI agent is waiting for you.'],
  attention: ['Something needs your attention', 'Open Flui to see what happened.'],
  many: ['Several things need your attention', 'Open Flui to see them.'],
  news: ['There is news in your Inbox', 'Open Flui to see it.'],
  test: ['Notifications work', 'This device will tell you when something needs you.'],
};

/** Below a title that already says what happened. */
const SAYS = { request: 'Your answer is needed.' };

self.addEventListener('install', (event) => {
  event.waitUntil(keepPage().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))),
      )
      .then(() => self.clients.claim()),
  );
});

/** The page names the files it loaded before this worker was there to see them. */
self.addEventListener('message', (event) => {
  const files = event.data && event.data.keep;
  if (!Array.isArray(files)) return;
  event.waitUntil(Promise.all(files.map((file) => keepFile(String(file)))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (!url.pathname.startsWith('/api/')) event.respondWith(openPage(event));
  } else if (FINGERPRINTED.test(url.pathname)) {
    event.respondWith(openFile(event));
  } else if (url.pathname === CONFIG || SAME_NAME.test(url.pathname)) {
    event.respondWith(latest(event, url.pathname));
  }
});

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // A notice has to be shown for every message, readable or not.
  }
  const [usual, body] = TEXT[message.about] || TEXT.attention;
  const said = typeof message.title === 'string' ? message.title.trim() : '';
  const id = /^[0-9a-f-]{36}$/.test(message.id) ? message.id : null;
  event.waitUntil(
    self.registration.showNotification(said || usual, {
      body: said ? SAYS[message.about] || '' : body,
      icon: '/icons/app-192.png',
      badge: '/icons/badge-96.png',
      tag: id || 'flui',
      renotify: true,
      data: { path: id ? `/inbox/open/${id}` : '/inbox' },
    }),
  );
});

/** Opens what it is about, read afresh. Nothing is ever decided from the notice. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.path) || '/inbox';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows.find((w) => w.visibilityState === 'visible') || windows[0];
      if (!open) return self.clients.openWindow(path);
      const focused = await open.focus().catch(() => null);
      if (!focused) return self.clients.openWindow(path);
      focused.postMessage({ open: path });
    }),
  );
});

/** Always the page the server has now: an old one is only for when there is no server. */
async function openPage(event) {
  try {
    const answer = await fetch(event.request);
    event.waitUntil(keepPage());
    return answer;
  } catch (error) {
    const kept = await caches.match(PAGE, { cacheName: CACHE });
    if (kept) return kept;
    throw error;
  }
}

async function openFile(event) {
  const kept = await caches.match(event.request.url, { cacheName: CACHE });
  if (kept) return kept;
  const answer = await fetch(event.request);
  if (isFile(answer)) {
    const copy = answer.clone();
    event.waitUntil(caches.open(CACHE).then((cache) => cache.put(event.request.url, copy)));
  }
  return answer;
}

async function latest(event, name) {
  try {
    const answer = await fetch(event.request);
    if (isFile(answer)) {
      const copy = answer.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put(name, copy)));
    }
    return answer;
  } catch (error) {
    const kept = await caches.match(name, { cacheName: CACHE });
    if (kept) return kept;
    throw error;
  }
}

async function keepPage() {
  try {
    const answer = await fetch(PAGE, { cache: 'no-store', credentials: 'omit' });
    if (!answer.ok || answer.redirected) return;
    const cache = await caches.open(CACHE);
    const files = (await answer.clone().text()).match(/[\w-]+-[\w-]{8}\.(?:js|css)/g) || [];
    await cache.put(PAGE, answer);
    await Promise.all(files.map((file) => keepFile(`/${file}`)));
    await dropOldest(cache);
  } catch {
    // Without a network there is nothing newer to keep.
  }
}

async function keepFile(file) {
  const url = new URL(file, self.location.origin);
  if (url.origin !== self.location.origin || !FINGERPRINTED.test(url.pathname)) return;
  const cache = await caches.open(CACHE);
  if (await cache.match(url.href)) return;
  const answer = await fetch(url.href, { credentials: 'omit' }).catch(() => null);
  if (answer && isFile(answer)) await cache.put(url.href, answer);
}

/** A server that answers every name with the page would put that page in place of a script. */
function isFile(answer) {
  return answer.ok && !(answer.headers.get('content-type') || '').includes('text/html');
}

async function dropOldest(cache) {
  const kept = (await cache.keys()).filter((r) => FINGERPRINTED.test(new URL(r.url).pathname));
  await Promise.all(
    kept.slice(0, Math.max(0, kept.length - MOST_FILES)).map((r) => cache.delete(r)),
  );
}
