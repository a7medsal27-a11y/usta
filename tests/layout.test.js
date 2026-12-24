/* اختبارات رص الأوض كشقة واحدة — بتشتغل على دوال index.html نفسه.
   بيتأكد إن: مفيش تراكب، الشقة كلها متلزقة في بعض، الحمام والمطبخ على حيطة خارجية،
   الحيطة بين أوضتين خط واحد مش مكرر، والأرض لما تبقى صغيرة بيقول مش داخلة. */
'use strict';
const vm = require('vm');
const { bundle } = require('./extract');

const FNS = ['num', 'm2', 'r2', 'roomKindOf', 'layoutOrder', 'boxesOverlap', 'sharedEdgeLen',
  'freeSides', 'bboxOf', 'rectOnLandEdge', 'rectOkIn', 'spotScore', 'layoutCandidates',
  'layoutBlock', 'applyLayoutMoves', 'layoutApartment', 'layoutMsg', 'roomsArea',
  'landPts', 'landArea', 'landBounds', 'landInPoly', 'landSegX', 'rectInLand',
  'landRectPts', 'rectPts4', 'roomOfPointIn', 'wallLinesOf', 'roomSidesInfo', 'retargetOpenings', 'sidePoint', 'roomSwap', 'reflowAround', 'ensureRoomOpenings', 'roomNearSymbol'];
const VARS = ['LAYOUT_RANK', 'DOOR_KINDS2', 'WIN_KINDS2'];

function load() {
  const ctx = { console, Math, String, Number, Array, Object, JSON, parseFloat, parseInt, isNaN, Infinity, Date, uid: function(){ return 'u' + (++ctx._n); }, _n: 0 };
  vm.createContext(ctx);
  vm.runInContext(bundle(FNS, VARS), ctx);
  return ctx;
}

function mk(rooms, land) {
  return { rooms: rooms.map((r, i) => Object.assign({ id: 'r' + i, h: 2.8, x: 0, y: 0 }, r)), symbols: [], land: land || null };
}
const FLAT = [
  { name: 'حمام', w: 2.00, d: 2.80 },
  { name: 'مطبخ', w: 3.00, d: 3.50 },
  { name: 'طرقة', w: 1.20, d: 1.50 },
  { name: 'صالة', w: 5.50, d: 3.80 },
  { name: 'غرفة', w: 5.00, d: 4.00 },
  { name: 'غرفة', w: 4.00, d: 4.00 },
  { name: 'غرفة', w: 4.00, d: 4.00 }
];

function run() {
  const C = load();
  let pass = 0, fail = 0;
  function ok(name, cond, extra) {
    if (cond) { pass++; console.log('  ✔ ' + name); }
    else { fail++; console.log('  ✘ ' + name + (extra ? ' — ' + extra : '')); }
  }

  /* 1) من غير أرض خالص: كله بيترص، مفيش تراكب، والشقة متلزقة */
  const j1 = mk(FLAT, null);
  const res1 = C.layoutApartment(j1);
  ok('من غير أرض: كل الأوض اترصّت', res1.unplaced.length === 0, res1.unplaced.join(','));
  let clash = false;
  for (let i = 0; i < j1.rooms.length; i++) {
    for (let k = i + 1; k < j1.rooms.length; k++) {
      const a = j1.rooms[i], b = j1.rooms[k];
      if (C.boxesOverlap({ x: C.num(a.x), y: C.num(a.y), w: C.num(a.w), d: C.num(a.d) },
        { x: C.num(b.x), y: C.num(b.y), w: C.num(b.w), d: C.num(b.d) })) clash = true;
    }
  }
  ok('من غير أرض: مفيش أوض فوق بعض', !clash);
  let touching = true;
  j1.rooms.forEach((r) => {
    const rect = { x: C.num(r.x), y: C.num(r.y), w: C.num(r.w), d: C.num(r.d) };
    const placed = j1.rooms.filter((o) => o !== r).map((o) => ({ rect: { x: C.num(o.x), y: C.num(o.y), w: C.num(o.w), d: C.num(o.d) } }));
    if (C.freeSides(rect, placed) === 4) touching = false;
  });
  ok('من غير أرض: مفيش أوضة سايبة لوحدها', touching);

  /* 2) الحمام والمطبخ على حيطة خارجية */
  ['حمام', 'مطبخ'].forEach((nm) => {
    const r = j1.rooms.filter((x) => x.name === nm)[0];
    const rect = { x: C.num(r.x), y: C.num(r.y), w: C.num(r.w), d: C.num(r.d) };
    const placed = j1.rooms.filter((o) => o !== r).map((o) => ({ rect: { x: C.num(o.x), y: C.num(o.y), w: C.num(o.w), d: C.num(o.d) } }));
    ok(nm + ' على حيطة خارجية', C.freeSides(rect, placed) > 0);
  });

  /* 3) الحيطة المشتركة خط واحد */
  const lines = C.wallLinesOf(j1.rooms);
  let dup = 0;
  for (let i = 0; i < lines.length; i++) {
    for (let k = i + 1; k < lines.length; k++) {
      const a = lines[i], b = lines[k];
      if (a.axis !== b.axis || Math.abs(a.fixed - b.fixed) > 0.02) continue;
      if (Math.min(a.a1, b.a1) - Math.max(a.a0, b.a0) > 0.02) dup++;
    }
  }
  ok('الحيط بين الأوض مشترك مش مكرر', dup === 0, dup + ' خط مكرر');

  /* 4) أرض كبيرة: كله جوه الأرض */
  const land = { pts: C.landRectPts(14, 14) };
  const j2 = mk(FLAT, land);
  const res2 = C.layoutApartment(j2);
  const outside = j2.rooms.filter((r) => !C.rectInLand(j2, C.num(r.x), C.num(r.y), C.num(r.w), C.num(r.d))).length;
  ok('أرض ١٤×١٤: كل الأوض جواها', res2.unplaced.length === 0 && outside === 0, res2.unplaced.join(',') + ' خارج:' + outside);

  /* 5) أرض صغيرة: بيقول بالعربي بدل ما يخرج بره الحد */
  const small = { pts: C.landRectPts(6, 5) };
  const j3 = mk(FLAT, small);
  const res3 = C.layoutApartment(j3);
  ok('أرض ٦×٥: بيقول الأوض مش داخلة', res3.fits === false);
  const msg = C.layoutMsg(res3);
  ok('رسالة الأرض الصغيرة بالعربي وفيها المقاسات', /مش بتدخل في الأرض/.test(msg) && /م²/.test(msg), msg);

  /* 6) المكان اللي ملقاش مكان بيتحط لوحده مش فوق حد */
  let stageClash = false;
  for (let i = 0; i < j3.rooms.length; i++) {
    for (let k = i + 1; k < j3.rooms.length; k++) {
      const a = j3.rooms[i], b = j3.rooms[k];
      if (C.boxesOverlap({ x: C.num(a.x), y: C.num(a.y), w: C.num(a.w), d: C.num(a.d) },
        { x: C.num(b.x), y: C.num(b.y), w: C.num(b.w), d: C.num(b.d) })) stageClash = true;
    }
  }
  ok('الأرض الصغيرة: مفيش تراكب حتى في الأوض اللي ملقيتش مكان', !stageClash);

  /* 7) الباب على حيطة مشتركة والشباك على حيطة خارجية (بعد ما الأوض تترص) */
  const j4 = mk(FLAT, null);
  j4.symbols = [];
  C.layoutApartment(j4);
  j4.rooms.forEach(function(r){
    j4.symbols.push({id:'d' + r.id, kind:'door', x:C.num(r.x) + C.num(r.w) / 2, y:C.num(r.y), auto:1});
    j4.symbols.push({id:'w' + r.id, kind:'window', x:C.num(r.x) + C.num(r.w) / 2, y:C.num(r.y) + C.num(r.d), auto:1});
  });
  C.retargetOpenings(j4);
  function onEdge(r, p){
    const x0 = C.num(r.x), y0 = C.num(r.y), x1 = x0 + C.num(r.w), y1 = y0 + C.num(r.d);
    const near = function(a, b){ return Math.abs(a - b) < 0.03; };
    const inX = p.x > x0 - 0.03 && p.x < x1 + 0.03, inY = p.y > y0 - 0.03 && p.y < y1 + 0.03;
    return ((near(p.y, y0) || near(p.y, y1)) && inX) || ((near(p.x, x0) || near(p.x, x1)) && inY);
  }
  let badDoor = 0, badWin = 0;
  j4.symbols.forEach(function(s){
    const hits = j4.rooms.filter(function(r){ return onEdge(r, s); }).length;
    const r0 = C.roomOfPointIn(j4, s.x, s.y);
    const hasFree = r0 ? C.roomSidesInfo(j4, r0).some(function(sd){ return sd.free; }) : false;
    if(s.kind === 'door' && hits < 2) badDoor++;
    /* الأوضة اللي متحاصرة بين أوض ملهاش حيطة خارجية، فشباكها بيفضل مكانه */
    if(s.kind === 'window' && hits !== 1 && hasFree) badWin++;
  });
  ok('الأبواب على حيوط مشتركة مش على وش الشقة', badDoor === 0, badDoor + ' باب غلط');
  ok('الشبابيك على حيوط خارجية', badWin === 0, badWin + ' شباك غلط');

  /* 8) أوضه أحمد بالظبط: كل أوضة ليها باب وشباك */
  const j5 = mk(FLAT, null);
  j5.symbols = [];
  C.layoutApartment(j5);
  C.ensureRoomOpenings(j5);
  let noDoor = 0, noWin = 0;
  j5.rooms.forEach(function(r){
    if(!C.roomNearSymbol(j5, r, { door: 1, dooropen: 1 })) noDoor++;
    if(!C.roomNearSymbol(j5, r, { window: 1, windowopen: 1 })) noWin++;
  });
  ok('كل أوضة ليها باب', noDoor === 0, noDoor + ' أوضة من غير باب');
  ok('كل أوضة ليها شباك', noWin === 0, noWin + ' أوضة من غير شباك');

  /* 9) التبديل: كل رمز بيمشي مع أوضته */
  const j6 = mk(FLAT, null);
  j6.symbols = [];
  C.layoutApartment(j6);
  j6.rooms.forEach(function(r){
    j6.symbols.push({id:'m' + r.id, kind:'bed2', x:C.num(r.x) + C.num(r.w) / 2, y:C.num(r.y) + C.num(r.d) / 2});
  });
  const swapTarget = [{x:j6.rooms[3].x, y:j6.rooms[3].y}, {x:j6.rooms[0].x, y:j6.rooms[0].y}];
  C.roomSwap(j6, j6.rooms[0].id, j6.rooms[3].id);
  let moved = 0;
  j6.symbols.forEach(function(s){
    const r = C.roomOfPointIn(j6, s.x, s.y);
    if(!r || 'm' + r.id !== s.id) moved++;
  });
  ok('التبديل: الرموز بتمشي مع أوضتها', moved === 0, moved + ' رمز اتلخبط');
  /* لو المقاسين مختلفين، الأوضة الكبيرة بتاخد مكان الصغيرة والاتنين بيفضلوا متلزقين */
  const aNow = {x:C.num(j6.rooms[0].x), y:C.num(j6.rooms[0].y)};
  const bNow = {x:C.num(j6.rooms[3].x), y:C.num(j6.rooms[3].y)};
  const aMoved = Math.hypot(aNow.x - swapTarget[0].x, aNow.y - swapTarget[0].y) < 0.01;
  const bMoved = Math.hypot(bNow.x - swapTarget[1].x, bNow.y - swapTarget[1].y) < 0.01;
  ok('التبديل: الأوضتين بدلوا أماكنهم', aMoved || bMoved,
     JSON.stringify([aNow, bNow, swapTarget]));
  let clash2 = 0;
  for(let i = 0; i < j6.rooms.length; i++){
    for(let k = i + 1; k < j6.rooms.length; k++){
      const a = j6.rooms[i], b = j6.rooms[k];
      if(C.boxesOverlap({x:C.num(a.x), y:C.num(a.y), w:C.num(a.w), d:C.num(a.d)},
        {x:C.num(b.x), y:C.num(b.y), w:C.num(b.w), d:C.num(b.d)})) clash2++;
    }
  }
  ok('التبديل: مفيش تراكب', clash2 === 0, clash2 + ' تراكب');

  return { pass: pass, fail: fail };
}

module.exports = { run };
