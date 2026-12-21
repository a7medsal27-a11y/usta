/* أسطى — service worker: يخلي التطبيق يفتح من غير نت */
var CACHE = 'usta-v1.7.0d';
var ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './bg-paper.jpg'];

/* التثبيت: بنجيب كل ملف من الشبكة (متجاهلين كاش المتصفح) عشان الكاش مايمتلاش بنسخة قديمة */
self.addEventListener('install', function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(c){
      return Promise.all(ASSETS.map(function(u){
        return fetch(new Request(u, { cache: 'reload' })).then(function(res){
          if(res && res.ok) return c.put(u, res);
        }).catch(function(){ return null; });
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){ return k === CACHE ? null : caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(e){
  var req = e.request;
  if(req.method !== 'GET') return;
  var url;
  try{ url = new URL(req.url); }catch(err){ return; }
  if(url.origin !== location.origin) return;

  /* فتح التطبيق: نجيب أحدث نسخة من الشبكة (بمراجعة الكاش بس)، ولو مفيش نت نفتح من الكاش */
  if(req.mode === 'navigate'){
    e.respondWith(
      fetch(req, { cache: 'no-cache' }).then(function(res){
        if(res && res.ok){
          var copy = res.clone();
          e.waitUntil(caches.open(CACHE).then(function(c){ return c.put('./index.html', copy); }));
        }
        return res;
      }).catch(function(){
        return caches.match('./index.html').then(function(r){ return r || caches.match('./'); });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function(hit){
      if(hit) return hit;
      /* cache:'reload' — عشان النسخة الجديدة ما تتخزنش من كاش المتصفح القديم */
      return fetch(new Request(req.url, { cache: 'reload', credentials: 'same-origin' })).then(function(res){
        if(res && res.ok){
          var copy = res.clone();
          e.waitUntil(caches.open(CACHE).then(function(c){ return c.put(req, copy); }));
        }
        return res;
      });
    })
  );
});
