// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

// Own minimal service worker. The build replaces the two placeholders below
// (see build/service-worker-plugin.ts). Strategy: precache the whole build,
// serve from cache first, fall back to the network, and fall back to the
// cached start page for navigations while offline.

const CACHE_VERSION = __CACHE_VERSION__;
const PRECACHE_FILES = __PRECACHE_FILES__;
const CACHE_NAME = `iih-${CACHE_VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('iih-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) {
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches
          .match('./', { ignoreSearch: true, ignoreVary: true })
          .then((res) => res ?? Response.error()),
      ),
    );
    return;
  }
  event.respondWith(
    caches
      .match(request, { ignoreSearch: true, ignoreVary: true })
      .then((cached) => cached ?? fetch(request)),
  );
});
