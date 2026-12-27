self.addEventListener('push', e => {
  const { title, body } = e.data.json();
  e.waitUntil(self.registration.showNotification(title, { body }));
});

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith(fetch(request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open('kb').then(c => c.put(request, copy)); }
    return res;
  }).catch(() => caches.match(request).then(hit => hit || Response.error())));
});
