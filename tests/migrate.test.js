/* اختبار الترحيل: مشروع قديم (من 1.48 وأقدم) لازم يفضل سليم بعد التحديث —
   نفس الأوض ومقاساتها، والفلوس زي ما هي، والباب والشباك يتضافوا لو مش موجودين. */
'use strict';
const vm = require('vm');
const { bundle } = require('./extract');

const FNS = ['num', 'm2', 'r2', 'roomArea', 'roomsArea', 'roomPerimeter', 'jobPaid', 'jobDue', 'normJob',
  'ensureRoomOpenings', 'roomNearSymbol', 'roomOfPointIn', 'uid', 'canonTrade', 'wsN'];
const VARS = ['DOOR_KINDS2', 'WIN_KINDS2', 'TRADE_ALIAS', 'DB'];

function load() {
  const ctx = { console, Math, String, Number, Array, Object, JSON, parseFloat, parseInt, isNaN, Infinity, Date, _n: 0 };
  ctx.uid = function(){ return 'u' + (++ctx._n); };
  vm.createContext(ctx);
  vm.runInContext(bundle(FNS, VARS), ctx);
  return ctx;
}

function run() {
  const C = load();
  let pass = 0, fail = 0;
  function ok(name, cond, extra) {
    if (cond) { pass++; console.log('  ✔ ' + name); }
    else { fail++; console.log('  ✘ ' + name + (extra ? ' — ' + extra : '')); }
  }

  /* مشروع بشكل 1.48: مدفوع رقم واحد، مفيش رموز، أوض بمقاساتها */
  const legacy = {
    id: 'old1', title: 'شقة قديمة', clientName: 'أ. محمد', phone: '01000000000', trade: 'سباكة',
    price: 30000, paid: 5000, done: false, createdAt: 1,
    rooms: [
      { id: 'r1', name: 'حمام', w: 2, d: 2.8, h: 2.8, x: 0, y: 0 },
      { id: 'r2', name: 'مطبخ', w: 3, d: 3.5, h: 2.8, x: 2.3, y: 0 }
    ]
  };
  const before = JSON.stringify(legacy.rooms.map(function(r){ return [r.id, r.name, r.w, r.d, r.h]; }));
  C.normJob(legacy);

  ok('الأوض والمقاسات زي ما هي', JSON.stringify(legacy.rooms.map(function(r){ return [r.id, r.name, r.w, r.d, r.h]; })) === before);
  ok('الاسم والتليفون والسعر زي ما هم', legacy.title === 'شقة قديمة' && legacy.phone === '01000000000' && C.num(legacy.price) === 30000);
  ok('المدفوع القديم لسه بيتحسب', C.jobPaid(legacy) === 5000, String(C.jobPaid(legacy)));
  ok('المتبقي صح', C.jobDue(legacy) === 25000, String(C.jobDue(legacy)));
  ok('مساحة الأوض زي ما هي', Math.round(C.roomsArea(legacy)) === Math.round(5.6 + 10.5), String(C.roomsArea(legacy)));
  ok('الباب والشباك اتضافوا للمشروع القديم', (legacy.symbols || []).length >= 4, String((legacy.symbols || []).length));
  ok('المشروع القديم مبقاش فيه أرض ولا بيانات غريبة', legacy.land === undefined || legacy.land === null);

  /* تشغيل الترحيل مرتين ما يضاعفش الرموز */
  const n1 = (legacy.symbols || []).length;
  C.normJob(legacy);
  ok('الترحيل مرتين ما بيضاعفش الرموز', (legacy.symbols || []).length === n1, n1 + ' -> ' + (legacy.symbols || []).length);

  /* مشروع من غير أوض خالص ما بيكسرش */
  const empty = { id: 'old2', title: 'مشروع فاضي', rooms: [] };
  C.normJob(empty);
  ok('مشروع من غير أوض ما بيكسرش', Array.isArray(empty.rooms) && (empty.symbols || []).length === 0);

  return { pass: pass, fail: fail };
}
module.exports = { run };
