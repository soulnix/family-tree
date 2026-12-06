'use strict';

const CACHE_NAME = 'vansh-bel-shell-v8';
const SHELL_FILES = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icon.svg',
  './privacy.html',
  './js/theme.js',
  './js/config.js',
  './js/i18n.js',
  './js/ui.js',
  './js/data.js',
  './js/firebase.js',
  './js/tree.js',
  './js/views/search.js',
  './js/views/admin.js',
  './js/main.js',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.indexOf('vansh-bel-shell-') === 0 && key !== CACHE_NAME).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(error => {
        console.warn('Visited page could not be cached for offline use', error);
      });
      return response;
    }).catch(error => caches.match(request, { ignoreSearch: true }).then(cached => {
      if (cached) return cached;
      return caches.match('./index.html').then(fallback => {
        if (fallback) return fallback;
        throw error;
      });
    })));
    return;
  }

  event.respondWith(fetch(request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(error => {
        console.warn('Static asset could not be cached for offline use', error);
      });
    }
    return response;
  }).catch(error => caches.match(request, { ignoreSearch: true }).then(cached => {
    if (cached) return cached;
    throw error;
  })));
});
