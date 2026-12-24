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
  'landRectPts', 'rectPts4', 'roomOfPointIn', 'wallLinesOf'];
const VARS = ['LAYOUT_RANK'];

function load() {
  const ctx = { console, Math, String, Number, Array, Object, JSON, parseFloat, parseInt, isNaN, Infinity, Date };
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

  return { pass: pass, fail: fail };
}

module.exports = { run };
