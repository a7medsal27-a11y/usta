/* =====================================================================
   أسطى — شاشة 3D
   الغرفة اللي اترسمت في 2D بتبقى غرفة حقيقية: حيطة بسماكة وارتفاع،
   فتحات الباب والشباك مقطوعة وجواها موديل، وأدوات الحمام بموديلات
   CC0 من Quaternius (Ultimate House Interior) — three.js (MIT).
   ===================================================================== */
import * as THREE from './three.module.min.js';

/* ---------------------------- موديلات GLB ---------------------------- */
const CACHE = new Map();

function parseGLB(buf){
  const dv = new DataView(buf);
  if(dv.getUint32(0, true) !== 0x46546C67) throw new Error('مش GLB');
  const total = dv.getUint32(8, true);
  let off = 12, json = null, bin = null;
  while(off < total){
    const clen = dv.getUint32(off, true), ctype = dv.getUint32(off + 4, true);
    const chunk = buf.slice(off + 8, off + 8 + clen);
    if(ctype === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(chunk));
    else if(ctype === 0x004E4942) bin = chunk;
    off += 8 + clen;
  }
  if(!json || !bin) throw new Error('GLB ناقص');
  const comp = {5120:Int8Array, 5121:Uint8Array, 5122:Int16Array, 5123:Uint16Array, 5125:Uint32Array, 5126:Float32Array};
  const cnt = {SCALAR:1, VEC2:2, VEC3:3, VEC4:4};
  function acc(i){
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView];
    const T = comp[a.componentType], n = cnt[a.type];
    return new T(bin, (bv.byteOffset || 0) + (a.byteOffset || 0), a.count * n);
  }
  const parts = [];
  (json.meshes || []).forEach(function(m){
    (m.primitives || []).forEach(function(pr){
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(acc(pr.attributes.POSITION), 3));
      if(pr.attributes.NORMAL !== undefined) g.setAttribute('normal', new THREE.BufferAttribute(acc(pr.attributes.NORMAL), 3));
      if(pr.indices !== undefined) g.setIndex(new THREE.BufferAttribute(acc(pr.indices), 1));
      const mat = (json.materials || [])[pr.material] || {};
      const pbr = mat.pbrMetallicRoughness || {};
      const f = pbr.baseColorFactor || [0.82, 0.82, 0.82, 1];
      parts.push({geom: g, color: new THREE.Color(f[0], f[1], f[2]), rough: pbr.roughnessFactor});
    });
  });
  return {parts: parts};
}

function loadModel(base, name){
  const url = base + name + '.glb';
  if(CACHE.has(url)) return CACHE.get(url);
  const p = fetch(url).then(function(r){
    if(!r.ok) throw new Error('مش لاقي ' + name);
    return r.arrayBuffer();
  }).then(parseGLB);
  CACHE.set(url, p);
  return p;
}

function modelGroup(parsed){
  const g = new THREE.Group();
  parsed.parts.forEach(function(pt){
    const c = pt.color;
    const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    const glass = lum < 0.22;                 /* الزجاج الغامق في الموديلات */
    const m = new THREE.Mesh(pt.geom, new THREE.MeshStandardMaterial({
      color: glass ? new THREE.Color(0xbcd6dd) : c,
      roughness: glass ? 0.12 : (pt.rough === undefined ? 0.92 : pt.rough),
      metalness: glass ? 0.08 : 0.04,
      transparent: glass,
      opacity: glass ? 0.34 : 1,
      depthWrite: !glass,
      side: THREE.DoubleSide
    }));
    m.userData.base = m.material;
    g.add(m);
  });
  return g;
}

/* ---------------------------- خرائط الرموز ---------------------------- */
const MODEL_OF = {
  toilet: 'Bathroom_Toilet',
  sink: 'Bathroom_Sink',
  shower: 'Bathroom_Shower1',
  bathtub: 'Bathroom_Bathtub',
  washer: 'Bathroom_WashingMachine',
  ksink: 'Kitchen_Sink'
};
const DOOR_KINDS = {door: 1, dooropen: 1};
const WINDOW_KINDS = {window: 1, windowopen: 1};
/* الرموز اللي بتتحرك بمقاس المخطط (قطع أرضية) */
const SIZED = {bathtub: 1, shower: 1, washer: 1, ksink: 1};
/* الرموز اللي بتتلزق في الحيطة */
const WALL_KINDS = {toilet: 1, sink: 1, heater: 1, ksink: 1};

const WALL_T = 0.12;
const OUT_N = [
  new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1, 0, 0)
];
const WALL_H = 2.8;
const DOOR_TOP = 2.10;
const WIN_SILL = 0.95, WIN_TOP = 1.90;

let S = null;

function deg(d){ return d * Math.PI / 180; }
function num(v){ const n = parseFloat(v); return isFinite(n) ? n : 0; }

function effSize(sym, SYMS){
  const d = SYMS[sym.kind] || {w: 0.5, h: 0.5};
  const w = num(sym.w) || d.w, h = num(sym.h) || d.h;
  const sc = num(sym.sc) || 1;
  const r = ((num(sym.r) % 180) + 180) % 180;
  return (r >= 45 && r < 135) ? {w: h * sc, h: w * sc} : {w: w * sc, h: h * sc};
}

/* ---------------------------- نسيج الظل ---------------------------- */
let SHADOW_TEX = null;
function shadowTex(){
  if(SHADOW_TEX) return SHADOW_TEX;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(60,50,35,0.34)');
  g.addColorStop(0.6, 'rgba(60,50,35,0.16)');
  g.addColorStop(1, 'rgba(60,50,35,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  SHADOW_TEX = new THREE.CanvasTexture(cv);
  return SHADOW_TEX;
}

function contactShadow(w, d){
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.25, d * 1.25),
    new THREE.MeshBasicMaterial({map: shadowTex(), transparent: true, depthWrite: false}));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.004;
  return m;
}

/* ---------------------------- لافتة على الأرض ---------------------------- */
/* اللافتات بحجم ثابت على الشاشة: بتكبر مع البعد عشان تفضل بنفس الحجم مهما قربت */
const LABELS = [];
let GLASS = [];
const LABEL_REF_D = 3.0;
/* زجاج القطع (زي كابينة الدش): لو الكاميرا لازقة فيه بيغطي الشاشة كلها، فبنشيله وهي قريبة */
function collectGlass(){
  GLASS = [];
  if(!S) return;
  S.fixG.traverse(function(o){
    if(o.isMesh && o.material && o.material.transparent && o.material.opacity < 0.9) GLASS.push(o);
  });
}
function updateGlassNear(){
  if(!S || !GLASS.length) return;
  const cam = S.camera.position;
  for(let i = 0; i < GLASS.length; i++){
    const e = GLASS[i].matrixWorld.elements;
    const dx = cam.x - e[12], dz = cam.z - e[14];
    GLASS[i].visible = (dx * dx + dz * dz) > 0.6 * 0.6;
  }
}

function updateLabelScales(){
  if(!S) return;
  const cam = S.camera.position;
  for(let i = 0; i < LABELS.length; i++){
    const sp = LABELS[i];
    if(!sp.userData.base) continue;
    const d = Math.max(0.6, cam.distanceTo(sp.position));
    /* الاسم بيتقري بنفس الحجم على الشاشة — بنحده عشان ما يكبّرشش وهو جنبك */
    const f = Math.max(0.55, Math.min(1.5, d / LABEL_REF_D));
    const rb = sp.userData.room;
    /* وانت جوه الأوضة الاسم بتاعها بيتشال — مش بيتلزق في وشك */
    sp.visible = !(rb && cam.x > rb.x0 && cam.x < rb.x1 && cam.z > rb.y0 && cam.z < rb.y1);
    sp.scale.set(sp.userData.base.w * f, sp.userData.base.h * f, 1);
  }
}
function floorLabel(txt, w, d){
  if(!txt) return null;
  const fs = 72, pad = 20;
  const cv = document.createElement('canvas');
  let c = cv.getContext('2d');
  c.font = 'bold ' + fs + 'px Tahoma, Arial, sans-serif';
  const tw = Math.ceil(c.measureText(txt).width);
  cv.width = tw + pad * 2; cv.height = fs + pad * 2;
  c = cv.getContext('2d');
  c.font = 'bold ' + fs + 'px Tahoma, Arial, sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  /* هالة فاتحة ورا الاسم عشان يتقري على أي أرضية، والحيطة ما تقطعوش */
  c.lineWidth = fs * 0.16; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(255,252,246,0.94)';
  c.strokeText(txt, cv.width / 2, cv.height / 2);
  c.fillStyle = 'rgba(10,82,54,0.92)';
  c.fillText(txt, cv.width / 2, cv.height / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const h = Math.min(w, d) * 0.30;
  /* Sprite بتفضل دايمًا في وش الكاميرا، فالكلام بيتقري أفقي مهما لفيت */
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, transparent: true, depthWrite: false, depthTest: false}));
  sp.scale.set(Math.min(h * cv.width / cv.height, w * 0.8), h, 1);
  sp.userData.base = {w: sp.scale.x, h: sp.scale.y};   /* مقاس اللافتة على بعد ٣ متر */
  LABELS.push(sp);
  sp.renderOrder = 999;   /* يتفضل فوق الخطوط */
  return sp;
}

/* ---------------------------- الحيطة ---------------------------- */
function wallBox(w, h, t, mat){
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, t), mat);
}

function roomSides(room){
  const x0 = num(room.x), y0 = num(room.y), x1 = x0 + num(room.w), y1 = y0 + num(room.d);
  return [
    {axis:'x', fixed:y0, a0:x0, a1:x1},
    {axis:'x', fixed:y1, a0:x0, a1:x1},
    {axis:'z', fixed:x0, a0:y0, a1:y1},
    {axis:'z', fixed:x1, a0:y0, a1:y1}
  ];
}

/* الفتحات على الحيطة: رموز الباب والشباك اللي على الحيطة دي */
function openingsFor(job, room, SYMS){
  const sides = roomSides(room);
  const out = [[], [], [], []];
  (job.symbols || []).forEach(function(sym){
    const isDoor = DOOR_KINDS[sym.kind], isWin = WINDOW_KINDS[sym.kind];
    if(!isDoor && !isWin) return;
    const sz = effSize(sym, SYMS);
    const cx = num(sym.x), cy = num(sym.y);
    let best = -1, bestD = 1e9;
    sides.forEach(function(sd, i){
      const along = (sd.axis === 'x') ? cx : cy;
      const across = (sd.axis === 'x') ? cy : cx;
      const halfAlong = (sd.axis === 'x') ? sz.w / 2 : sz.h / 2;
      const halfAcross = (sd.axis === 'x') ? sz.h / 2 : sz.w / 2;
      if(along + halfAlong < sd.a0 - 0.05 || along - halfAlong > sd.a1 + 0.05) return;
      const d = Math.abs(across - sd.fixed);
      if(d < bestD && d <= halfAcross + 0.30){ bestD = d; best = i; }
    });
    if(best < 0) return;
    const sd = sides[best];
    const along = (sd.axis === 'x') ? cx : cy;
    const half = (sd.axis === 'x') ? sz.w / 2 : sz.h / 2;
    const a = Math.max(sd.a0, along - half), b = Math.min(sd.a1, along + half);
    if(b - a < 0.25) return;
    out[best].push({
      a: a, b: b,
      bottom: isWin ? WIN_SILL : 0,
      top: isWin ? WIN_TOP : DOOR_TOP,
      win: !!isWin, sym: sym
    });
  });
  out.forEach(function(l){ l.sort(function(p, q){ return p.a - q.a; }); });
  return {sides: sides, list: out};
}

function buildRoom(job, room, group, mats, SYMS){
  const H = Math.max(2.2, Math.min(4.5, num(job.wallH) || WALL_H));
  const T = WALL_T;
  const x0 = num(room.x), y0 = num(room.y), x1 = x0 + num(room.w), y1 = y0 + num(room.d);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(num(room.w), num(room.d)), mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((x0 + x1) / 2, 0.002, (y0 + y1) / 2);
  group.add(floor);

  const gw = Math.max(1, Math.round(num(room.w) / 0.5)), gd = Math.max(1, Math.round(num(room.d) / 0.5));
  const grid = new THREE.GridHelper(Math.max(num(room.w), num(room.d)) , Math.max(gw, gd), 0xc9bda3, 0xdcd2bc);
  grid.position.set((x0 + x1) / 2, 0.006, (y0 + y1) / 2);
  grid.scale.z = num(room.d) / Math.max(num(room.w), num(room.d));
  group.add(grid);

  const lab = floorLabel(room.name || '', num(room.w), num(room.d));
  if(lab){
    lab.position.set((x0 + x1) / 2, 1.25, (y0 + y1) / 2);
    lab.userData.room = {x0: x0, y0: y0, x1: x1, y1: y1};   /* فوق الأرض شوية عشان تتقري */
    group.add(lab);
  }

}

/* ---------------------------- الحيطة المشتركة ----------------------------
   الحيطة بين أوضتين بتتبني مرة واحدة على خط واحد، مش حيطة لكل أوضة. */
function wallLines3D(rooms){
  const lines = new Map();
  function add(axis, fixed, a0, a1){
    if(Math.abs(a1 - a0) < 0.03) return;
    const key = axis + ':' + Math.round(fixed * 100);
    let L = lines.get(key);
    if(!L){ L = {axis: axis, fixed: fixed, segs: []}; lines.set(key, L); }
    L.segs.push([Math.min(a0, a1), Math.max(a0, a1)]);
  }
  (rooms || []).forEach(function(r){
    const x0 = num(r.x), y0 = num(r.y), x1 = x0 + num(r.w), y1 = y0 + num(r.d);
    add('x', y0, x0, x1); add('x', y1, x0, x1);
    add('z', x0, y0, y1); add('z', x1, y0, y1);
  });
  const out = [];
  lines.forEach(function(L){
    const segs = L.segs.slice().sort(function(p, q){ return p[0] - q[0]; });
    let cur = segs[0].slice();
    for(let i = 1; i < segs.length; i++){
      if(segs[i][0] <= cur[1] + 0.03) cur[1] = Math.max(cur[1], segs[i][1]);
      else { out.push({axis: L.axis, fixed: L.fixed, a0: cur[0], a1: cur[1]}); cur = segs[i].slice(); }
    }
    out.push({axis: L.axis, fixed: L.fixed, a0: cur[0], a1: cur[1]});
  });
  return out;
}

/* فيه أوضة على الناحية دي من الحيطة؟ */
function sideHasRoom(rooms, axis, fixed, a0, a1, side){
  const probe = fixed + side * 0.09;
  for(let t = 0.1; t < 0.95; t += 0.2){
    const along = a0 + (a1 - a0) * t;
    const px = (axis === 'x') ? along : probe;
    const py = (axis === 'x') ? probe : along;
    for(let i = 0; i < rooms.length; i++){
      const r = rooms[i];
      const x0 = num(r.x), y0 = num(r.y), x1 = x0 + num(r.w), y1 = y0 + num(r.d);
      if(px > x0 + 1e-6 && px < x1 - 1e-6 && py > y0 + 1e-6 && py < y1 - 1e-6) return true;
    }
  }
  return false;
}

/* الفتحات (باب/شباك) بتتوزع على خطوط الحيطة */
function openingsOnLines(job, lines, SYMS){
  const out = lines.map(function(){ return []; });
  (job.symbols || []).forEach(function(sym){
    const isDoor = DOOR_KINDS[sym.kind], isWin = WINDOW_KINDS[sym.kind];
    if(!isDoor && !isWin) return;
    const sz = effSize(sym, SYMS);
    const cx = num(sym.x), cy = num(sym.y);
    let bi = -1, bd = 1e9, ba = 0, bb = 0;
    lines.forEach(function(L, i){
      const along = (L.axis === 'x') ? cx : cy;
      const across = (L.axis === 'x') ? cy : cx;
      const halfAlong = (L.axis === 'x') ? sz.w / 2 : sz.h / 2;
      const halfAcross = (L.axis === 'x') ? sz.h / 2 : sz.w / 2;
      if(along + halfAlong < L.a0 - 0.05 || along - halfAlong > L.a1 + 0.05) return;
      const d = Math.abs(across - L.fixed);
      if(d > halfAcross + 0.30) return;
      if(d < bd){
        bd = d; bi = i;
        ba = Math.max(L.a0, along - halfAlong);
        bb = Math.min(L.a1, along + halfAlong);
      }
    });
    if(bi < 0 || bb - ba < 0.25) return;
    out[bi].push({a: ba, b: bb, bottom: isWin ? WIN_SILL : 0, top: isWin ? WIN_TOP : DOOR_TOP, win: !!isWin, sym: sym});
  });
  out.forEach(function(l){ l.sort(function(p, q){ return p.a - q.a; }); });
  return out;
}

function buildWalls(job, group, mats, SYMS){
  const H = Math.max(2.2, Math.min(4.5, num(job.wallH) || WALL_H));
  const T = WALL_T;
  const rooms = job.rooms || [];
  const lines = wallLines3D(rooms);
  const ops = openingsOnLines(job, lines, SYMS);
  lines.forEach(function(L, li){
    const list = ops[li];
    const negRoom = sideHasRoom(rooms, L.axis, L.fixed, L.a0, L.a1, -1);
    const posRoom = sideHasRoom(rooms, L.axis, L.fixed, L.a0, L.a1, 1);
    /* الحيطة اللي بين أوضتين بتفضل ظاهرة؛ حيطة وش الشقة بتتشال لو هي بين الكاميرا والشقة */
    let normals = [];
    const nPos = (L.axis === 'x') ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const nNeg = nPos.clone().negate();
    if(negRoom && !posRoom) normals = [nPos];
    else if(posRoom && !negRoom) normals = [nNeg];

    function tag(m){
      m.userData.n = normals;
      m.userData.c = m.position.clone();
    }
    function put(a, b, yb, yt){
      const w = b - a, h = yt - yb;
      if(w <= 0.02 || h <= 0.01) return;
      const m = wallBox(L.axis === 'x' ? w : T, h, L.axis === 'x' ? T : w, mats.wall);
      m.position.set(L.axis === 'x' ? (a + b) / 2 : L.fixed, yb + h / 2, L.axis === 'x' ? L.fixed : (a + b) / 2);
      tag(m);
      group.add(m);
      if(yt >= H - 0.001){
        const cap = wallBox(L.axis === 'x' ? w : T + 0.006, 0.028, L.axis === 'x' ? T + 0.006 : w, mats.cap);
        cap.position.set(m.position.x, H + 0.014, m.position.z);
        tag(cap);
        group.add(cap);
      }
    }
    const sk = wallBox(L.axis === 'x' ? (L.a1 - L.a0) : 0.025, 0.055, L.axis === 'x' ? 0.025 : (L.a1 - L.a0), mats.cap);
    sk.position.set(L.axis === 'x' ? (L.a0 + L.a1) / 2 : L.fixed, 0.03, L.axis === 'x' ? L.fixed : (L.a0 + L.a1) / 2);
    tag(sk);
    group.add(sk);
    let cur = L.a0;
    list.forEach(function(o){
      put(cur, o.a, 0, H);
      if(o.bottom > 0.01) put(o.a, o.b, 0, o.bottom);
      put(o.a, o.b, o.top, H);
      cur = Math.max(cur, o.b);
    });
    put(cur, L.a1, 0, H);
  });
}

/* ---------------------------- تركيب ---------------------------- */
export function mount(host, job, SYMS, cb){
  unmount();
  const base = (cb && cb.modelsBase) || './models/';
  const W = Math.max(200, host.clientWidth || window.innerWidth);
  const Hh = Math.max(200, host.clientHeight || 420);

  const renderer = new THREE.WebGLRenderer({antialias: true, powerPreference: 'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, Hh, false);
  renderer.setClearColor(0xefe8db, 1);
  const cv = renderer.domElement;
  cv.style.width = '100%'; cv.style.height = '100%'; cv.style.display = 'block';
  cv.style.touchAction = 'none';
  host.appendChild(cv);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xefe8db);
  const camera = new THREE.PerspectiveCamera(58, W / Hh, 0.05, 120);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d0bd, 1.0));
  const d1 = new THREE.DirectionalLight(0xfff6e6, 1.1); d1.position.set(5, 9, 4); scene.add(d1);
  const d2 = new THREE.DirectionalLight(0xe8f0ff, 0.42); d2.position.set(-6, 7, -5); scene.add(d2);

  const mats = {
    wall: new THREE.MeshStandardMaterial({color: 0xfdfaf4, roughness: 0.96, metalness: 0, side: THREE.DoubleSide}),
    floor: new THREE.MeshStandardMaterial({color: 0xf0e8d6, roughness: 1, metalness: 0}),
    cap: new THREE.MeshStandardMaterial({color: 0x0f6b46, roughness: 0.75, metalness: 0})
  };

  const root = new THREE.Group();
  scene.add(root);
  const wallsG = new THREE.Group(), fixG = new THREE.Group(), openG = new THREE.Group();
  root.add(wallsG); root.add(fixG); root.add(openG);

  const st = {
    host: host, job: job, SYMS: SYMS, cb: cb || {}, base: base,
    renderer: renderer, scene: scene, camera: camera, root: root,
    wallsG: wallsG, fixG: fixG, openG: openG, mats: mats,
    fixtures: [], byId: {}, sel: null, walk: false, eye: 1.62,
    yaw: Math.PI, pitch: 0, pos: new THREE.Vector3(),
    dirty: true, raf: 0, alive: true,
    cam: {theta: -1.0, phi: 0.98, r: 8, target: new THREE.Vector3()}
  };
  S = st;
  window.__v3d = st;   /* مقبض للتشخيص */

  buildScene();
  fitCamera();   /* دايمًا نبدأ بتأطير كامل للمخطط، مش بكاميرا قديمة محفوظة */
  bindPointer();
  loop();
  return st;
}

export function unmount(){
  if(!S) return;
  try{
    S.job.cam3d = {r: S.cam.r, theta: S.cam.theta, phi: S.cam.phi,
      tx: S.cam.target.x, ty: S.cam.target.y, tz: S.cam.target.z};
  }catch(e){}
  S.alive = false;
  cancelAnimationFrame(S.raf);
  try{ S.renderer.dispose(); }catch(e){}
  const cv = S.renderer.domElement;
  if(cv && cv.parentNode) cv.parentNode.removeChild(cv);
  S = null;
}

export function resize(w, h){
  if(!S) return;
  S.renderer.setSize(w, h, false);
  S.camera.aspect = w / h;
  S.camera.updateProjectionMatrix();
  S.dirty = true;
}

/* ---------------------------- المشهد ---------------------------- */
function clearGroup(g){
  while(g.children.length){
    const c = g.children.pop();
    c.traverse && c.traverse(function(o){
      if(o.geometry) o.geometry.dispose();
      if(o.material && o.material.dispose) o.material.dispose();
    });
    g.remove(c);
  }
}

export function buildScene(){
  if(!S) return;
  const st = S;
  clearGroup(st.wallsG); clearGroup(st.fixG); clearGroup(st.openG);
  LABELS.length = 0;
  GLASS = [];
  st.fixtures = []; st.byId = {}; st.sel = null;

  /* حدود الأرض */
  const lp = (st.job.land && st.job.land.pts) || null;
  if(lp && lp.length >= 3){
    const v = lp.map(function(q){ return new THREE.Vector3(num(q.x), 0.02, num(q.y)); });
    v.push(v[0].clone());
    const lg = new THREE.BufferGeometry().setFromPoints(v);
    st.wallsG.add(new THREE.Line(lg, new THREE.LineBasicMaterial({color: 0x0a5236, transparent: true, opacity: 0.85})));
  }
  (st.job.rooms || []).forEach(function(r){ buildRoom(st.job, r, st.wallsG, st.mats, st.SYMS); });
  buildWalls(st.job, st.wallsG, st.mats, st.SYMS);
  (st.job.symbols || []).forEach(function(sym){ addFixture3D(sym); });
  (st.job.symbols || []).forEach(function(sym){ placeOpening(sym); });
  collectGlass();
  st.dirty = true;
}

function roomOf(x, y){
  const rs = S.job.rooms || [];
  for(let i = 0; i < rs.length; i++){
    const r = rs[i];
    if(x >= num(r.x) && x <= num(r.x) + num(r.w) && y >= num(r.y) && y <= num(r.y) + num(r.d)) return r;
  }
  return rs[0] || null;
}

function nearestWall(x, y){
  const r = roomOf(x, y);
  if(!r) return null;
  const x0 = num(r.x), y0 = num(r.y), x1 = x0 + num(r.w), y1 = y0 + num(r.d);
  const d = [Math.abs(y - y0), Math.abs(y - y1), Math.abs(x - x0), Math.abs(x - x1)];
  let i = 0; for(let k = 1; k < 4; k++) if(d[k] < d[i]) i = k;
  return {side: i, d: d[i]};
}

/* يلزق الرمز على خط الحيطة: بيرجّع المكان والدوران */
function wallSnap(x, y, maxD){
  const w = nearestWall(x, y);
  if(!w || w.d > (maxD === undefined ? 1.6 : maxD)) return null;
  const r = roomOf(x, y);
  if(!r) return null;
  const x0 = num(r.x), y0 = num(r.y), x1 = x0 + num(r.w), y1 = y0 + num(r.d);
  if(w.side === 0) return {x: x, z: y0, rot: 0, side: 0};
  if(w.side === 1) return {x: x, z: y1, rot: Math.PI, side: 1};
  if(w.side === 2) return {x: x0, z: y, rot: Math.PI / 2, side: 2};
  return {x: x1, z: y, rot: -Math.PI / 2, side: 3};
}

/* الموديل واقف على +Z، ضهره على -Z */
function backRotation(x, y){
  const w = nearestWall(x, y);
  if(!w || w.d > 1.3) return null;
  if(w.side === 0) return 0;
  if(w.side === 1) return Math.PI;
  if(w.side === 2) return Math.PI / 2;
  return -Math.PI / 2;
}

function addFixture3D(sym){
  const st = S;
  if(DOOR_KINDS[sym.kind] || WINDOW_KINDS[sym.kind]) return null;

  const holder = new THREE.Group();
  holder.position.set(num(sym.x), 0, num(sym.y));
  let rr = null;
  if(WALL_KINDS[sym.kind]){
    const sn = wallSnap(num(sym.x), num(sym.y));
    if(sn){ holder.position.set(sn.x, 0, sn.z); rr = sn.rot; }
  }
  holder.rotation.y = (rr !== null) ? rr : -deg(num(sym.r));
  st.fixG.add(holder);

  const rec = {id: sym.id, kind: sym.kind, sym: sym, obj: holder, mesh: null, loading: true};
  st.fixtures.push(rec); st.byId[sym.id] = rec;

  const want = effSize(sym, st.SYMS);
  const sh = contactShadow(want.w, want.h);
  sh.position.set(0, 0.004, 0);
  holder.add(sh);
  rec.shadow = sh;

  if(sym.kind === 'heater'){ heaterInto(holder, rec, sym); return rec; }

  const name = MODEL_OF[sym.kind];
  if(!name){ holder.remove(sh); st.fixG.remove(holder); st.fixtures.pop(); delete st.byId[sym.id]; return null; }

  loadModel(st.base, name).then(function(parsed){
    if(!st.alive || !st.byId[sym.id]) return;
    const g = modelGroup(parsed);
    let box = new THREE.Box3().setFromObject(g);
    let size = box.getSize(new THREE.Vector3());
    if(SIZED[sym.kind] && (size.x < size.z) !== (want.w < want.h)){
      g.rotation.y = Math.PI / 2;          /* الموديل طوله في Z والمخطط عايزه في X */
      g.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(g);
      size = box.getSize(new THREE.Vector3());
    }
    let sc = 1;
    if(SIZED[sym.kind] && size.x > 0.01){
      sc = Math.min(want.w / size.x, want.h / Math.max(size.z, 0.01));
      sc = Math.max(0.4, Math.min(sc, 2.0));
    }
    g.scale.setScalar(sc);
    /* نلزق الضهر في الحيطة شوية */
    const box2 = new THREE.Box3().setFromObject(g);
    if(WALL_KINDS[sym.kind]) g.position.z = -box2.min.z;
    holder.add(g);
    rec.mesh = g;
    rec.loading = false;
    const s2 = box2.getSize(new THREE.Vector3());
    if(rec.shadow){
      rec.shadow.scale.set(Math.max(0.5, s2.x / Math.max(want.w, 0.05)), Math.max(0.5, s2.z / Math.max(want.h, 0.05)), 1);
    }
    st.dirty = true;
  }).catch(function(e){
    rec.loading = false;
    console.warn('موديل مش اتحمّل:', name, e && e.message);
  });
  return rec;
}

function heaterInto(holder, rec, sym){
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.72, 20),
    new THREE.MeshStandardMaterial({color: 0xe4e1d9, roughness: 0.5, metalness: 0.12}));
  body.position.y = 0.96; g.add(body);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.05, 20),
    new THREE.MeshStandardMaterial({color: 0xc3c0b8, roughness: 0.45, metalness: 0.18}));
  top.position.y = 1.345; g.add(top);
  const bot = top.clone(); bot.position.y = 0.575; g.add(bot);
  [-0.11, 0.11].forEach(function(x){
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.55, 8),
      new THREE.MeshStandardMaterial({color: 0xa9b0b6, roughness: 0.35, metalness: 0.5}));
    p.position.set(x, 0.32, -0.12); g.add(p);
  });
  holder.add(g);
  rec.mesh = g; rec.loading = false;
  S.dirty = true;
}

/* باب أو شباك جوه الفتحة */
function placeOpening(sym){
  const st = S;
  const isDoor = DOOR_KINDS[sym.kind], isWin = WINDOW_KINDS[sym.kind];
  if(!isDoor && !isWin) return;
  const sz = effSize(sym, st.SYMS);
  const sn = wallSnap(num(sym.x), num(sym.y));
  if(!sn) return;
  const horiz = (sn.side === 0 || sn.side === 1);
  const wantW = horiz ? sz.w : sz.h;
  const name = isWin ? (wantW > 0.75 ? 'Window_Large1' : 'Window_Small1') : 'Door_1';
  const holder = new THREE.Group();
  holder.position.set(sn.x, isWin ? WIN_SILL : 0, sn.z);
  holder.rotation.y = sn.rot;
  const r0 = roomOf(num(sym.x), num(sym.y));
  holder.userData.n = OUT_N[sn.side];
  holder.userData.c = r0 ? new THREE.Vector3(num(r0.x) + num(r0.w) / 2, 0, num(r0.y) + num(r0.d) / 2) : new THREE.Vector3();
  st.openG.add(holder);
  loadModel(st.base, name).then(function(parsed){
    if(!st.alive) return;
    const g = modelGroup(parsed);
    const box = new THREE.Box3().setFromObject(g);
    const size = box.getSize(new THREE.Vector3());
    const sx = wantW / Math.max(size.x, 0.01);
    const sy = (isWin ? (WIN_TOP - WIN_SILL) : DOOR_TOP) / Math.max(size.y, 0.01);
    g.scale.set(sx, sy, 1);
    /* توسيط: الموديل مش متمركز على x */
    const cx = (box.min.x + box.max.x) / 2 * sx;
    g.position.set(-cx, 0, 0);
    holder.add(g);
    st.dirty = true;
  }).catch(function(){});
}

/* ---------------------------- الكاميرا ---------------------------- */
function bounds(){
  const rooms = S.job.rooms || [];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  rooms.forEach(function(r){
    x0 = Math.min(x0, num(r.x)); y0 = Math.min(y0, num(r.y));
    x1 = Math.max(x1, num(r.x) + num(r.w)); y1 = Math.max(y1, num(r.y) + num(r.d));
  });
  const lp0 = (S.job.land && S.job.land.pts) || null;
  if(lp0 && lp0.length >= 3){
    lp0.forEach(function(q){
      x0 = Math.min(x0, num(q.x)); y0 = Math.min(y0, num(q.y));
      x1 = Math.max(x1, num(q.x)); y1 = Math.max(y1, num(q.y));
    });
  }
  if(x0 > x1) return null;
  return {x0: x0, y0: y0, x1: x1, y1: y1};
}

export function fitCamera(){
  const st = S;
  const b = bounds();
  if(!b) return;
  const cx = (b.x0 + b.x1) / 2, cz = (b.y0 + b.y1) / 2;
  const w = b.x1 - b.x0, d = b.y1 - b.y0;
  const diag = Math.max(2, Math.hypot(w, d));
  /* المسافة بتتحسب من زاوية النظر نفسها (أضيق اتجاه) عشان مفيش حاجة تتقص */
  const aspect = (st.camera && st.camera.aspect) || 0.55;
  const fovV = 58 * Math.PI / 180;
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * aspect);
  const fov = Math.max(0.35, Math.min(fovV, fovH));
  st.cam.target.set(cx, 0.9, cz);
  st.cam.r = (diag / 2) / Math.tan(fov / 2) * 1.16 + 1.4;
  st.cam.theta = -0.9;
  st.cam.phi = 0.62;
  st.pos.set(cx, st.eye, Math.min(b.y1 - 0.3, b.y0 + d * 0.8));
  st.yaw = Math.PI; st.pitch = 0;
  updateCam();
}

function updateCam(){
  const st = S, c = st.cam, cam = st.camera;
  /* جوّه المشي بنوسّع زاوية النظر عشان الأوض الصغيرة تبان */
  const wantFov = st.walk ? 88 : 58;
  if(cam.fov !== wantFov){ cam.fov = wantFov; cam.updateProjectionMatrix(); }
  if(st.walk){
    cam.position.copy(st.pos);
    const v = new THREE.Vector3(
      Math.sin(st.yaw) * Math.cos(st.pitch),
      Math.sin(st.pitch),
      Math.cos(st.yaw) * Math.cos(st.pitch)
    );
    cam.lookAt(st.pos.clone().add(v));
  } else {
    const p = new THREE.Vector3(
      c.target.x + c.r * Math.sin(c.phi) * Math.cos(c.theta),
      c.target.y + c.r * Math.cos(c.phi),
      c.target.z + c.r * Math.sin(c.phi) * Math.sin(c.theta)
    );
    if(p.y < 0.3) p.y = 0.3;
    cam.position.copy(p);
    cam.lookAt(c.target);
  }
  st.dirty = true;
}

export function setCam(r, theta, phi){
  if(!S) return;
  if(r) S.cam.r = r;
  if(theta !== undefined) S.cam.theta = theta;
  if(phi !== undefined) S.cam.phi = phi;
  updateCam();
}

/* الأوضة اللي الكاميرا واقفة جواها دلوقتي */
function roomAtPoint(x, y){
  const rs = S.job.rooms || [];
  for(let i = 0; i < rs.length; i++){
    const r = rs[i];
    if(x > num(r.x) + 1e-6 && x < num(r.x) + num(r.w) - 1e-6 &&
       y > num(r.y) + 1e-6 && y < num(r.y) + num(r.d) - 1e-6) return r;
  }
  return null;
}
/* فيه باب على الحيطة دي قريب من النقطة؟ */
function doorNearPoint(x, y, tol){
  tol = tol || 0.75;
  return (S.job.symbols || []).some(function(sym){
    if(!DOOR_KINDS[sym.kind]) return false;
    return Math.hypot(num(sym.x) - x, num(sym.y) - y) < tol;
  });
}
/* أوضة المدخل: أوضة بابها على وش الشقة (أو الصالة، أو أول أوضة) */
function entryRoom(){
  const rs = S.job.rooms || [];
  const doors = (S.job.symbols || []).filter(function(s){ return DOOR_KINDS[s.kind]; });
  let best = null, bestScore = -1;
  rs.forEach(function(r){
    const x0 = num(r.x), y0 = num(r.y), x1 = x0 + num(r.w), y1 = y0 + num(r.d);
    let score = 0;
    doors.forEach(function(sym){
      const x = num(sym.x), y = num(sym.y);
      const onTop = Math.abs(y - y0) < 0.2 && x > x0 - 0.2 && x < x1 + 0.2;
      const onBot = Math.abs(y - y1) < 0.2 && x > x0 - 0.2 && x < x1 + 0.2;
      const onLeft = Math.abs(x - x0) < 0.2 && y > y0 - 0.2 && y < y1 + 0.2;
      const onRight = Math.abs(x - x1) < 0.2 && y > y0 - 0.2 && y < y1 + 0.2;
      if(!(onTop || onBot || onLeft || onRight)) return;
      /* الحيطة على وش الشقة؟ مفيش أوضة على الناحية التانية */
      const probe = onTop ? {x: x, y: y0 - 0.2} : onBot ? {x: x, y: y1 + 0.2} : onLeft ? {x: x0 - 0.2, y: y} : {x: x1 + 0.2, y: y};
      let outside = true;
      rs.forEach(function(o){
        if(o === r) return;
        if(probe.x > num(o.x) && probe.x < num(o.x) + num(o.w) && probe.y > num(o.y) && probe.y < num(o.y) + num(o.d)) outside = false;
      });
      if(outside) score += 3;
    });
    if(roomKindName(r) === 'hall') score += 1;
    if(score > bestScore){ bestScore = score; best = r; }
  });
  return best || rs[0] || null;
}
function roomKindName(r){
  const n = String((r && r.name) || '');
  return /(صاله|صالون|معيشه|ريسبشن|انتريه|هول)/.test(n.replace(/[أإآ]/g,'ا').replace(/ة/g,'ه')) ? 'hall' : '';
}
export function setWalk(on){
  if(!S) return;
  S.walk = !!on;
  if(S.walk){
    const r = entryRoom();
    const b = bounds();
    if(r){
      const x0 = num(r.x), y0 = num(r.y), x1 = x0 + num(r.w), y1 = y0 + num(r.d);
      const cx = (x0 + x1) / 2, cz = (y0 + y1) / 2;
      /* الباب بتاع الأوضة دي نفسه (اللي على حيطها) */
      const door = (S.job.symbols || []).filter(function(s){
        if(!DOOR_KINDS[s.kind]) return false;
        const x = num(s.x), y = num(s.y);
        return (Math.abs(y - y0) < 0.25 || Math.abs(y - y1) < 0.25) && x > x0 - 0.3 && x < x1 + 0.3 ||
               (Math.abs(x - x0) < 0.25 || Math.abs(x - x1) < 0.25) && y > y0 - 0.3 && y < y1 + 0.3;
      })[0] || (S.job.symbols || []).filter(function(s){ return DOOR_KINDS[s.kind]; })[0] || null;
      const dxp = door ? num(door.x) : cx, dzp = door ? num(door.y) : y0;
      /* نتجاه الحيط اللي فيه الباب وندخل جوّه */
      let nx = 0, nz = 1;
      if(dzp - y0 <= Math.min(dxp - x0, x1 - dxp, y1 - dzp)){ nx = 0; nz = 1; }
      else if(y1 - dzp <= Math.min(dxp - x0, x1 - dxp)){ nx = 0; nz = -1; }
      else if(dxp - x0 <= x1 - dxp){ nx = 1; nz = 0; }
      else { nx = -1; nz = 0; }
      /* نبدأ من عند الباب بس مش لازق في حيطة ولا جوّه قطعة:
         بندوّر على أقرب مكان فاضي في الأوضة (بعيد عن الحيطة ٥٠ سم و٠٫٨٥ م عن أي قطعة) */
      const margin = 0.6;
      let best = null, bestScore = 1e9;
      for(let gx = x0 + margin; gx <= x1 - margin + 1e-6; gx += 0.25){
        for(let gz = y0 + margin; gz <= y1 - margin + 1e-6; gz += 0.25){
          let free = true;
          S.fixtures.forEach(function(f){
            if(Math.hypot(f.obj.position.x - gx, f.obj.position.z - gz) < 1.0) free = false;
          });
          if(!free) continue;
          const sc = Math.hypot(gx - dxp, gz - dzp);
          if(sc < bestScore){ bestScore = sc; best = {x: gx, z: gz}; }
        }
      }
      let px = best ? best.x : cx, pz = best ? best.z : cz;
      let vx = cx - px, vz = cz - pz;
      if(Math.abs(vx) < 0.1 && Math.abs(vz) < 0.1){ vx = -nx; vz = -nz; }
      let vlen = Math.hypot(vx, vz) || 1;
      vx = vx / vlen; vz = vz / vlen;
      S.pos.set(px, S.eye, pz);
      S.roomId = r.id;
      S.yaw = Math.atan2(vx, vz);
      S.pitch = -0.12;
    } else if(b){
      S.pos.set((b.x0 + b.x1) / 2, S.eye, (b.y0 + b.y1) / 2);
      S.yaw = Math.PI; S.pitch = -0.06;
    }
  }
  updateCam();
}

/* بيرجّع حالة الخطوة: 'ok' مشي، 'door' عدّى باب، 'wall' الحيطة سدّت.
   التطبيق بيستخدم 'wall' عشان يطلّع إشارة إنه واقف عند الحيطة. */
export function walkStep(dir){
  if(!S || !S.walk) return 'off';
  const step = 0.22;
  const fx = Math.sin(S.yaw), fz = Math.cos(S.yaw);
  const rs = S.job.rooms || [];
  const cur = rs.filter(function(r){ return r.id === S.roomId; })[0] || roomAtPoint(S.pos.x, S.pos.z) || rs[0];
  if(!cur) return 'wall';
  let nx = S.pos.x + (dir === 'f' ? fx * step : -fx * step);
  let nz = S.pos.z + (dir === 'f' ? fz * step : -fz * step);
  /* مسافة الأمان من الحيطة: بعيدة كفاية إن الشاشة ما تفضاش على حيطة مسطحة */
  const M = 0.55;
  const inside = function(r, x, y){
    return x > num(r.x) + M && x < num(r.x) + num(r.w) - M && y > num(r.y) + M && y < num(r.y) + num(r.d) - M;
  };
  if(inside(cur, nx, nz)){
    S.pos.x = nx; S.pos.z = nz; S.pos.y = S.eye;
    updateCam();
    return 'ok';
  }
  /* مكانش جوه الأوضة الحالية: يا إما باب لأوضة تانية، يا إما حيطة */
  const other = roomAtPoint(nx, nz);
  if(other && other.id !== cur.id){
    /* نقطة العبور على الحيطة المشتركة */
    const cx = Math.min(Math.max(nx, num(cur.x) + M), num(cur.x) + num(cur.w) - M);
    const cz = Math.min(Math.max(nz, num(cur.y) + M), num(cur.y) + num(cur.d) - M);
    if(doorNearPoint(cx, cz, 0.85) || doorNearPoint(nx, nz, 0.85)){
      S.pos.x = nx; S.pos.z = nz; S.pos.y = S.eye;
      S.roomId = other.id;
      updateCam();
      return 'door';
    }
    return 'wall';                       /* مفيش باب = الحيطة سد */
  }
  /* جوه الأوضة نفسها بس على الحد: بنزحلق على الحيطة بدل ما نقف */
  let sx = S.pos.x, sz = S.pos.z;
  if(inside(cur, nx, S.pos.z)) sx = nx;
  if(inside(cur, S.pos.x, nz)) sz = nz;
  const moved = (Math.abs(sx - S.pos.x) > 1e-6 || Math.abs(sz - S.pos.z) > 1e-6);
  S.pos.x = sx; S.pos.z = sz; S.pos.y = S.eye;
  updateCam();
  return moved ? 'ok' : 'wall';
}

/* ---------------------------- لمس ---------------------------- */
function bindPointer(){
  const st = S;
  const el = st.renderer.domElement;
  const pts = new Map();
  let mode = null, last = null, pinch0 = 0, r0 = 0, dragId = null, dragOff = null, moved = 0, tapWasSel = false;

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function toNdc(ev){
    const r = el.getBoundingClientRect();
    ndc.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    return ndc;
  }
  function hitFixture(ev){
    ray.setFromCamera(toNdc(ev), st.camera);
    const objs = [];
    st.fixtures.forEach(function(f){ if(f.obj) objs.push(f.obj); });
    const hits = ray.intersectObjects(objs, true);
    if(!hits.length) return null;
    let h = hits[0].object;
    while(h && h.parent && st.fixtures.every(function(f){ return f.obj !== h; })) h = h.parent;
    return st.fixtures.filter(function(f){ return f.obj === h; })[0] || null;
  }
  function floorPoint(ev){
    ray.setFromCamera(toNdc(ev), st.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(plane, p) ? p : null;
  }

  function wallPoint(ev){
    ray.setFromCamera(toNdc(ev), st.camera);
    const hits = ray.intersectObjects(st.wallsG.children, true);
    return hits.length ? hits[0].point : null;
  }

  function down(ev){
    try{ el.setPointerCapture(ev.pointerId); }catch(e){}
    pts.set(ev.pointerId, {x: ev.clientX, y: ev.clientY});
    moved = 0;
    if(pts.size === 1){
      last = {x: ev.clientX, y: ev.clientY};
      if(!st.walk){
        const f = hitFixture(ev);
        if(f){
          tapWasSel = (st.sel === f.id);
          select(f.id);
          dragId = f.id;
          const fp = floorPoint(ev);
          dragOff = fp ? {x: f.obj.position.x - fp.x, z: f.obj.position.z - fp.z} : {x: 0, z: 0};
          mode = 'drag';
          return;
        }
      }
      mode = st.walk ? 'look' : 'orbit';
    } else if(pts.size === 2){
      const a = Array.from(pts.values());
      pinch0 = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      r0 = st.cam.r;
      mode = 'pinch';
    }
  }
  function move(ev){
    if(!pts.has(ev.pointerId)) return;
    pts.set(ev.pointerId, {x: ev.clientX, y: ev.clientY});
    if(mode === 'pinch' && pts.size === 2){
      const a = Array.from(pts.values());
      const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      if(pinch0 > 6){ st.cam.r = Math.max(1.2, Math.min(90, r0 * pinch0 / d)); updateCam(); }
      return;
    }
    const dx = ev.clientX - (last ? last.x : ev.clientX);
    const dy = ev.clientY - (last ? last.y : ev.clientY);
    moved += Math.abs(dx) + Math.abs(dy);
    last = {x: ev.clientX, y: ev.clientY};
    if(mode === 'orbit'){
      st.cam.theta += dx * 0.0075;
      st.cam.phi = Math.max(0.16, Math.min(1.45, st.cam.phi - dy * 0.006));
      updateCam();
    } else if(mode === 'look'){
      st.yaw -= dx * 0.005;
      st.pitch = Math.max(-1.15, Math.min(1.15, st.pitch - dy * 0.005));
      updateCam();
    } else if(mode === 'drag' && dragId){
      const p = floorPoint(ev);
      const rec = st.byId[dragId];
      if(p && rec){
        let tx = p.x + (dragOff ? dragOff.x : 0);
        let tz = p.z + (dragOff ? dragOff.z : 0);
        if(WALL_KINDS[rec.kind]){
          const sn = wallSnap(tx, tz, 99);
          if(sn){ tx = sn.x; tz = sn.z; rec.obj.rotation.y = sn.rot; }
        }
        rec.obj.position.x = tx;
        rec.obj.position.z = tz;
        rec.sym.x = Math.round(tx * 100) / 100;
        rec.sym.y = Math.round(tz * 100) / 100;
        st.dirty = true;
      }
    }
  }
  function up(ev){
    pts.delete(ev.pointerId);
    if(pts.size) return;
    if(mode === 'drag' && dragId){
      if(moved < 8 && tapWasSel){ select(null); }
      const rec = st.byId[dragId];
      if(rec){
        if(WALL_KINDS[rec.kind]){
          const sn = wallSnap(rec.sym.x, rec.sym.y, 99);
          if(sn){
            rec.obj.position.x = sn.x; rec.obj.position.z = sn.z;
            rec.obj.rotation.y = sn.rot;
            rec.sym.x = Math.round(sn.x * 100) / 100;
            rec.sym.y = Math.round(sn.z * 100) / 100;
          }
        } else {
          rec.obj.rotation.y = -deg(num(rec.sym.r));
        }
      }
      if(st.cb.onChange) st.cb.onChange();
    } else if(mode === 'orbit' && moved < 8){
      const f = hitFixture(ev);
      if(f){
        select(st.sel === f.id ? null : f.id);
      } else if(st.sel){
        const wp = wallPoint(ev);
        if(wp) placeSelectedAt(wp); else select(null);
      } else {
        select(null);
      }
    }
    mode = null; dragId = null; dragOff = null; last = null;
  }
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

/* ---------------------------- أوامر ---------------------------- */
function clearSelMark(){
  const st = S;
  if(!st) return;
  if(st.selMark && st.selMark.parent) st.selMark.parent.remove(st.selMark);
  st.selMark = null;
  if(st.selWall && st.selWall.parent) st.selWall.parent.remove(st.selWall);
  st.selWall = null;
}

export function select(id){
  if(!S) return;
  S.sel = id || null;
  clearSelMark();
  const rec = S.sel ? S.byId[S.sel] : null;
  if(rec && rec.obj){
    const want = effSize(rec.sym, S.SYMS);
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(want.w, want.h) * 0.5, Math.max(want.w, want.h) * 0.5 + 0.04, 28),
      new THREE.MeshBasicMaterial({color: 0x0f6b46, side: THREE.DoubleSide}));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.014;
    g.add(ring);
    const hh = 0.95;
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(want.w + 0.05, hh, want.h + 0.05)),
      new THREE.LineBasicMaterial({color: 0x0f6b46, transparent: true, opacity: 0.95})
    );
    edges.position.y = hh / 2;
    g.add(edges);
    rec.obj.add(g);
    S.selMark = g;

    const w = nearestWall(num(rec.sym.x), num(rec.sym.y));
    const room = roomOf(num(rec.sym.x), num(rec.sym.y));
    if(w && room){
      const x0 = num(room.x), y0 = num(room.y), x1 = x0 + num(room.w), y1 = y0 + num(room.d);
      const T = 0.03;
      let bw = 0, bd = 0, px = 0, pz = 0;
      if(w.side === 0){ bw = x1 - x0; bd = T; px = (x0 + x1) / 2; pz = y0; }
      else if(w.side === 1){ bw = x1 - x0; bd = T; px = (x0 + x1) / 2; pz = y1; }
      else if(w.side === 2){ bw = T; bd = y1 - y0; px = x0; pz = (y0 + y1) / 2; }
      else { bw = T; bd = y1 - y0; px = x1; pz = (y0 + y1) / 2; }
      const line = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.035, bd),
        new THREE.MeshBasicMaterial({color: 0x0f6b46}));
      line.position.set(px, 0.02, pz);
      S.wallsG.add(line);
      S.selWall = line;
    }
  }
  S.dirty = true;
  if(S.cb.onSelect) S.cb.onSelect(S.sel);
}

export function placeSelectedAt(p){
  if(!S || !S.sel || !p) return false;
  const st = S, rec = st.byId[st.sel];
  if(!rec || !rec.obj) return false;
  const r = roomOf(p.x, p.z);
  if(!r) return false;
  const x0 = num(r.x), y0 = num(r.y), x1 = x0 + num(r.w), y1 = y0 + num(r.d);
  let x = Math.min(Math.max(p.x, x0 + 0.06), x1 - 0.06);
  let z = Math.min(Math.max(p.z, y0 + 0.06), y1 - 0.06);
  if(WALL_KINDS[rec.kind]){
    const sn = wallSnap(x, z, 99);
    if(sn){ x = sn.x; z = sn.z; rec.obj.rotation.y = sn.rot; }
  } else {
    rec.obj.rotation.y = -deg(num(rec.sym.r));
  }
  rec.obj.position.x = x;
  rec.obj.position.z = z;
  rec.sym.x = Math.round(x * 100) / 100;
  rec.sym.y = Math.round(z * 100) / 100;
  st.dirty = true;
  if(st.cb.onChange) st.cb.onChange();
  if(st.cb.onSelect) st.cb.onSelect(st.sel);
  return true;
}

export function rotateSel(){
  if(!S || !S.sel) return;
  const rec = S.byId[S.sel];
  if(!rec) return;
  rec.sym.r = ((num(rec.sym.r) + 90) % 360 + 360) % 360;
  const rr = WALL_KINDS[rec.kind] ? backRotation(rec.sym.x, rec.sym.y) : null;
  rec.obj.rotation.y = (rr !== null) ? rr : -deg(num(rec.sym.r));
  S.dirty = true;
  if(S.cb.onChange) S.cb.onChange();
}

export function deleteSel(){
  if(!S || !S.sel) return;
  const id = S.sel, rec = S.byId[id];
  if(rec && rec.obj.parent) rec.obj.parent.remove(rec.obj);
  S.fixtures = S.fixtures.filter(function(f){ return f.id !== id; });
  delete S.byId[id];
  const arr = S.job.symbols || [];
  const i = arr.findIndex(function(s){ return s.id === id; });
  if(i >= 0) arr.splice(i, 1);
  S.sel = null;
  S.dirty = true;
  if(S.cb.onChange) S.cb.onChange();
  if(S.cb.onSelect) S.cb.onSelect(null);
}

export function addSymbol(kind){
  if(!S) return null;
  const b = bounds();
  if(!b) return null;
  const sym = {
    id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    kind: kind,
    x: Math.round(((b.x0 + b.x1) / 2) * 100) / 100,
    y: Math.round(((b.y0 + b.y1) / 2) * 100) / 100,
    r: 0, k: 1
  };
  S.job.symbols = S.job.symbols || [];
  S.job.symbols.push(sym);
  const rec = addFixture3D(sym);
  if(!rec) return null;
  if(S.cb.onChange) S.cb.onChange();
  select(sym.id);
  return sym;
}

export function wallHeightChanged(){
  if(!S) return;
  buildScene();
  if(S.cb.onChange) S.cb.onChange();
}


/* ------- تحريك الكاميرا والقطعة بأزرار ------- */
export function orbitStep(dTheta, dPhi){
  if(!S) return;
  if(S.walk){
    S.yaw += dTheta || 0;
    S.pitch = Math.max(-1.15, Math.min(1.15, S.pitch + (dPhi || 0)));
    updateCam();
    return;
  }
  S.cam.theta += dTheta || 0;
  S.cam.phi = Math.max(0.16, Math.min(1.45, S.cam.phi + (dPhi || 0)));
  updateCam();
}

export function zoomStep(f){
  if(!S || S.walk) return;
  S.cam.r = Math.max(1.2, Math.min(30, S.cam.r * (f || 1)));
  updateCam();
}

export function rotateSelBy(sign){
  if(!S || !S.sel) return;
  const rec = S.byId[S.sel];
  if(!rec || !rec.obj) return;
  rec.sym.r = ((num(rec.sym.r) + (sign < 0 ? -90 : 90)) % 360 + 360) % 360;
  const rr = WALL_KINDS[rec.kind] ? backRotation(rec.sym.x, rec.sym.y) : null;
  rec.obj.rotation.y = (rr !== null) ? rr : -deg(num(rec.sym.r));
  S.dirty = true;
  if(S.cb.onChange) S.cb.onChange();
  if(S.cb.onSelect) S.cb.onSelect(S.sel);
}

/* زحزحة القطعة المختارة خطوة صغيرة على الحيطة */
export function nudgeSel(dir){
  if(!S || !S.sel) return;
  const rec = S.byId[S.sel];
  if(!rec || !rec.obj) return;
  const step = 0.05 * (dir < 0 ? -1 : 1);
  const w = nearestWall(num(rec.sym.x), num(rec.sym.y));
  let nx = num(rec.sym.x), nz = num(rec.sym.y);
  if(w && (w.side === 2 || w.side === 3)) nz += step; else nx += step;
  const r = roomOf(nx, nz);
  if(!r) return;
  const x0 = num(r.x), y0 = num(r.y), x1 = x0 + num(r.w), y1 = y0 + num(r.d);
  nx = Math.min(Math.max(nx, x0 + 0.06), x1 - 0.06);
  nz = Math.min(Math.max(nz, y0 + 0.06), y1 - 0.06);
  let rot = null;
  if(WALL_KINDS[rec.kind]){
    const sn = wallSnap(nx, nz, 99);
    if(sn){ nx = sn.x; nz = sn.z; rot = sn.rot; }
  }
  rec.obj.position.x = nx;
  rec.obj.position.z = nz;
  rec.obj.rotation.y = (rot !== null) ? rot : -deg(num(rec.sym.r));
  rec.sym.x = Math.round(nx * 100) / 100;
  rec.sym.y = Math.round(nz * 100) / 100;
  S.dirty = true;
  if(S.cb.onChange) S.cb.onChange();
  if(S.cb.onSelect) S.cb.onSelect(S.sel);
}

export function viewState(){
  if(!S) return null;
  return {walk: S.walk, sel: S.sel, fixtures: S.fixtures.length, radius: S.cam.r};
}

/* الحيطة اللي بين الكاميرا والغرفة تتشال — عشان تشوف اللي جوّه */
function cutaway(){
  const st = S;
  const cam = st.camera.position;
  const walk = st.walk;
  function pass(list){
    list.forEach(function(m){
      const n = m.userData.n;
      if(!n) return;
      if(walk){ m.visible = true; return; }
      const base = m.userData.c || m.position;
      const toCam = new THREE.Vector3(cam.x - base.x, 0, cam.z - base.z);
      if(toCam.lengthSq() < 1e-6) return;
      toCam.normalize();
      const arr = Array.isArray(n) ? n : [n];
      let hide = false;
      for(let i = 0; i < arr.length; i++){ if(arr[i].dot(toCam) > 0.15) hide = true; }
      m.visible = !hide;
    });
  }
  pass(st.wallsG.children);
  pass(st.openG.children);
}

/* ---------------------------- الحلقة ---------------------------- */
function loop(){
  if(!S || !S.alive) return;
  S.raf = requestAnimationFrame(loop);
  if(S.dirty){
    S.dirty = false;
    updateLabelScales();
    updateGlassNear();
    cutaway();
    S.renderer.render(S.scene, S.camera);
  }
}

/* موضع الكاميرا — بيتستخدم في الاختبارات والتشخيص */
export function camPos(){
  return S ? {x: S.pos.x, z: S.pos.z, yaw: S.yaw, room: S.roomId || ''} : null;
}
