/* =====================================================================
   أسطى — 3D ورشة الألوميتال
   الوحدة بتتقف في فتحة الحيطة زي باقي الـ3D: حيطة بسماكة وارتفاع،
   الفتحة مقطوعة فيها، وجواها الإطار والدرف والزجاج بمقاساتها الحقيقية.
   three.js (MIT).
   ===================================================================== */
import * as THREE from './three.module.min.js';

let S = null;

const WALL_T = 0.12;          /* سمك الحيطة زي مخطط 3D */
const WALL_EXTRA = 0.55;      /* قد إيه حيطة حوالين الفتحة */

function num(v){ const n = parseFloat(v); return isFinite(n) ? n : 0; }
function box(w, h, d, mat){ return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); }

export function mount(host, model, cb){
  unmount();
  if(!host) return null;
  const W = Math.max(200, host.clientWidth || window.innerWidth);
  const Hh = Math.max(200, host.clientHeight || 300);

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
  const camera = new THREE.PerspectiveCamera(50, W / Hh, 0.05, 60);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d0bd, 1.0));
  const d1 = new THREE.DirectionalLight(0xfff6e6, 1.15); d1.position.set(3, 6, 4); scene.add(d1);
  const d2 = new THREE.DirectionalLight(0xe8f0ff, 0.45); d2.position.set(-4, 5, -3); scene.add(d2);

  const mats = {
    wall: new THREE.MeshStandardMaterial({color: 0xfdfaf4, roughness: 0.96, metalness: 0, side: THREE.DoubleSide}),
    floor: new THREE.MeshStandardMaterial({color: 0xf0e8d6, roughness: 1, metalness: 0}),
    cap: new THREE.MeshStandardMaterial({color: 0x0f6b46, roughness: 0.75, metalness: 0}),
    alu: new THREE.MeshStandardMaterial({color: 0x9fa8ad, roughness: 0.38, metalness: 0.55}),
    aluDark: new THREE.MeshStandardMaterial({color: 0x6f787d, roughness: 0.45, metalness: 0.5}),
    glass: new THREE.MeshStandardMaterial({color: 0xcfe6ea, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.32})
  };

  const root = new THREE.Group();
  scene.add(root);

  const st = {
    host: host, model: model, cb: cb || {}, renderer: renderer, scene: scene,
    camera: camera, root: root, mats: mats, dirty: true, raf: 0, alive: true,
    cam: {theta: -0.42, phi: 0.34, r: 4.2, ty: 0}
  };
  S = st;
  window.__alu3d = st;

  buildUnit();
  fitCamera();
  bindPointer();
  loop();
  return st;
}

export function unmount(){
  if(!S) return;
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

export function setView(theta, phi){
  if(!S) return;
  S.cam.theta = theta; S.cam.phi = phi;
  S.dirty = true;
}

/* الوحدة جوه فتحة الحيطة */
function buildUnit(){
  const st = S, m = st.model;
  const W = num(m.W), H = num(m.H);            /* الفتحة بالمتر */
  const pw = Math.max(0.02, num(m.pw));        /* عرض القطاع */
  const depth = Math.max(0.05, num(m.depth) || 0.08);
  const hz = Math.max(0.02, num(m.hz) || 0.05);
  const leaves = (m.leaves || []).map(function(l){ return {w: num(l.w), h: num(l.h)}; });
  const g = st.root;

  /* أرضية صغيرة تحت الوحدة */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W + WALL_EXTRA * 2, 1.1), st.mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0.28);
  g.add(floor);

  /* الحيطة: أربع قطع حوالين الفتحة */
  const wallH = H + WALL_EXTRA;
  const lw = WALL_EXTRA;
  function put(w, h, d, x, y, z, mat){
    const b = box(w, h, d, mat || st.mats.wall);
    b.position.set(x, y, z);
    g.add(b);
    return b;
  }
  put(lw, wallH, WALL_T, -(W / 2 + lw / 2), wallH / 2, 0);
  put(lw, wallH, WALL_T,  (W / 2 + lw / 2), wallH / 2, 0);
  put(W, WALL_EXTRA, WALL_T, 0, H + WALL_EXTRA / 2, 0);
  /* كاب أخضر على قمة الحيطة زي باقي 3D */
  put(W + lw * 2, 0.028, WALL_T + 0.006, 0, wallH + 0.014, 0, st.mats.cap);

  /* الإطار: علوي وسفلي وجانبين */
  const frameD = depth;
  put(W, pw, frameD, 0, H - pw / 2, 0, st.mats.alu);
  put(W, pw, frameD, 0, pw / 2, 0, st.mats.alu);
  put(pw, H - pw * 2, frameD, -(W / 2 - pw / 2), H / 2, 0, st.mats.alu);
  put(pw, H - pw * 2, frameD,  (W / 2 - pw / 2), H / 2, 0, st.mats.alu);

  const innerW = W - pw * 2, innerH = H - pw * 2;
  const ov = Math.max(0, num(m.ov));
  const sliding = m.type === 'win-slide' || m.type === 'door-slide';
  const hinged = m.type === 'door-hinge';
  const fixed = m.type === 'fixed';

  /* مكان كل ضلفة على العرض الصافي */
  let cursor = -innerW / 2;
  leaves.forEach(function(l, i){
    const lw2 = Math.max(0.05, l.w), lh = Math.max(0.05, l.h);
    const zOff = sliding ? (i % 2 === 0 ? -depth * 0.22 : depth * 0.22) : 0;
    /* التداخل بين الدرف: كل ضلفة بتزحف ناحية اللي قبلها بمقدار التداخل */
    const leafX = cursor + lw2 / 2;
    const leafY = lh / 2;
    if(fixed){
      /* ثابت: الزجاج جوه الإطار على طول، والوسط بين الألواح */
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.02, lw2 - pw * 2), Math.max(0.02, innerH - pw * 2)), st.mats.glass);
      gl.position.set(leafX, innerH / 2, 0);
      g.add(gl);
      if(i < leaves.length - 1){
        put(pw, innerH, frameD, leafX + lw2 / 2, innerH / 2, 0, st.mats.alu);
      }
    } else {
      /* شراعة: رأسيين + عتب علوي + وزنرة */
      put(pw, lh, depth * 0.8, leafX - lw2 / 2 + pw / 2, leafY, zOff, st.mats.aluDark);
      put(pw, lh, depth * 0.8, leafX + lw2 / 2 - pw / 2, leafY, zOff, st.mats.aluDark);
      put(lw2 - pw * 2, pw, depth * 0.8, leafX, lh - pw / 2, zOff, st.mats.aluDark);
      put(lw2 - pw * 2, hz, depth * 0.8, leafX, hz / 2, zOff, st.mats.aluDark);
      const gw = Math.max(0.02, lw2 - pw * 2);
      if(hinged){
        /* وسط (قفل) في نص الزجاج بيقسمه نصين */
        const mid = (hz + lh - pw) / 2;
        const lower = Math.max(0.02, mid - pw / 2 - hz);
        const upper = Math.max(0.02, lh - pw - (mid + pw / 2));
        const g1 = new THREE.Mesh(new THREE.PlaneGeometry(gw, lower), st.mats.glass);
        g1.position.set(leafX, hz + lower / 2, zOff);
        g.add(g1);
        const g2 = new THREE.Mesh(new THREE.PlaneGeometry(gw, upper), st.mats.glass);
        g2.position.set(leafX, mid + pw / 2 + upper / 2, zOff);
        g.add(g2);
        put(gw, pw, depth * 0.8, leafX, mid, zOff, st.mats.aluDark);
      } else {
        const gh = Math.max(0.05, lh - pw - hz);
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), st.mats.glass);
        gl.position.set(leafX, hz + gh / 2, zOff);
        g.add(gl);
      }
    }
    cursor += fixed ? (lw2 + pw) : (lw2 - (sliding ? ov : 0));
  });

  st.unitW = W; st.unitH = H;
}

function bounds(){
  const st = S;
  const w = (st.unitW || 1) + WALL_EXTRA * 2;
  const h = (st.unitH || 1) + WALL_EXTRA;
  return {w: w, h: h};
}

export function fitCamera(){
  if(!S) return;
  const b = bounds();
  const fov = S.camera.fov * Math.PI / 180;
  const dist = Math.max(b.w, b.h) / (2 * Math.tan(fov / 2)) * 1.25;
  S.cam.r = Math.max(1.2, dist);
  S.cam.ty = b.h / 2;
  updateCam();
}

function updateCam(){
  const st = S, c = st.cam;
  const x = Math.sin(c.theta) * Math.cos(c.phi) * c.r;
  const y = Math.sin(c.phi) * c.r;
  const z = Math.cos(c.theta) * Math.cos(c.phi) * c.r;
  st.camera.position.set(x, y + c.ty, z);
  st.camera.lookAt(0, c.ty, 0);
  st.dirty = true;
}

function bindPointer(){
  const st = S, cv = st.renderer.domElement;
  let down = false, lx = 0, ly = 0;
  cv.addEventListener('pointerdown', function(e){
    down = true; lx = e.clientX; ly = e.clientY;
    try{ cv.setPointerCapture(e.pointerId); }catch(err){}
  });
  cv.addEventListener('pointermove', function(e){
    if(!down) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
    st.cam.theta -= dx * 0.008;
    st.cam.phi = Math.max(0.25, Math.min(1.45, st.cam.phi - dy * 0.006));
    updateCam();
  });
  function up(){ down = false; }
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', function(e){
    e.preventDefault();
    st.cam.r = Math.max(0.8, Math.min(20, st.cam.r * (1 + (e.deltaY > 0 ? 0.08 : -0.08))));
    updateCam();
  }, {passive: false});
}

function loop(){
  if(!S || !S.alive) return;
  S.raf = requestAnimationFrame(loop);
  if(S.dirty){
    S.dirty = false;
    S.renderer.render(S.scene, S.camera);
  }
}
