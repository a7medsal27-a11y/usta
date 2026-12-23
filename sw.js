/* أسطى — service worker: يخلي التطبيق يفتح من غير نت */
var CACHE = 'usta-v1.48.2';

/* كل الملفات الأساسية + ملفات الـ3D والموديلات، عشان تشتغل من غير نت من أول مرة */
var BASE = [
  './', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './bg-paper.jpg',
  './view3d.js', './alu3d.js', './three.module.min.js', './three.core.js', './LICENSE-threejs.txt'
];
var MODELS = [
  './models/Bathroom_Bathtub.glb', './models/Bathroom_Mirror1.glb', './models/Bathroom_Shower1.glb',
  './models/Bathroom_Sink.glb', './models/Bathroom_Toilet.glb', './models/Bathroom_Towel.glb',
  './models/Bathroom_WashingMachine.glb', './models/Door_1.glb', './models/Window_Large1.glb',
  './models/Window_Large2.glb', './models/Window_Small1.glb', './models/Window_Small2.glb'
];

/* index.html بيحمّل ملف الـ3D برقم النسخة (?v=...) — بنقراه من نفس الملف عشان نكاشه صح */
function versionedView3d(){
  return fetch(new Request('./index.html', { cache: 'reload' })).then(function(r){
    return r.text();
  }).then(function(txt){
    var v = (txt.match(/var APP_VERSION = '([^']+)'/) || [])[1];
    var b = (txt.match(/var BUILD = '([^']*)'/) || [])[1];
    return v ? ('./view3d.js?v=' + v + (b || '')) : null;
  }).catch(function(){ return null; });
}

/* التثبيت: بنجيب كل ملف من الشبكة (متجاهلين كاش المتصفح) عشان الكاش مايمتلاش بنسخة قديمة */
self.addEventListener('install', function(e){
  e.waitUntil(
    versionedView3d().then(function(vu){
      var list = BASE.concat(MODELS);
      if(vu && list.indexOf(vu) === -1) list.push(vu);
      return caches.open(CACHE).then(function(c){
        return Promise.all(list.map(function(u){
          return fetch(new Request(u, { cache: 'reload' })).then(function(res){
            if(res && res.ok) return c.put(u, res);
          }).catch(function(){ return null; });
        }));
      });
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

  /* ملف الـ3D بيتغير من غير ما اسمه يتغير — بنجيبه من الشبكة الأول */
  if(/\/view3d\.js$/.test(url.pathname)){
    e.respondWith(
      fetch(new Request(req.url, { cache: 'reload', credentials: 'same-origin' })).then(function(res){
        if(res && res.ok){
          var copy = res.clone();
          e.waitUntil(caches.open(CACHE).then(function(c){ return c.put(req, copy); }));
        }
        return res;
      }).catch(function(){ return caches.match(req).then(function(r){ return r || caches.match('./view3d.js'); }); })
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
      })
    })
  );
});
