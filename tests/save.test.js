/* اختبار حفظ المشروع: الفورم بيتغير مع الوقت، والكود لازم يتحمّل أي خانة مش موجودة.
   السيناريو اللي كسر 1.51.0: فورم الخطوة ١ من غير خانة المقدّم (deposit). */
'use strict';
const vm = require('vm');
const { bundle } = require('./extract');

const FNS = ['saveNew', 'saveStep2', 'fval', 'saveGuard', 'readNum', 'num', 'uid', 'canonTrade', 'money'];
const VARS = ['DB', 'TRADE_ALIAS'];

function form(fields) {
  const f = {};
  Object.keys(fields).forEach(function (k) {
    const v = fields[k];
    f[k] = (v && typeof v === 'object') ? v : { value: v };
  });
  return f;
}

function load() {
  const ctx = {
    console, Math, String, Number, Array, Object, JSON, parseFloat, parseInt, isNaN, Date, RegExp,
    DB: { jobs: [] }, TRADE_ALIAS: {}, _toasts: [], _errs: [], _nav: '', _fail: null
  };
  ctx.uid = function () { return 'id' + (ctx.DB.jobs.length + 1) + '_' + Math.random().toString(36).slice(2, 6); };
  vm.createContext(ctx);
  vm.runInContext(bundle(FNS, VARS), ctx);
  /* الـbundle بيعرّف DB = null، فبنحط البيانات بعده */
  ctx.DB = { jobs: [] };
  ctx.TRADE_ALIAS = {};
  /* البدائل اللي بتلمس الشاشة */
  ctx.toast = function (m) { ctx._toasts.push(m); };
  ctx.go = function (h) { ctx._nav = h; };
  ctx.saveNow = function () {};
  ctx.clearFormErrs = function () {};
  ctx.failForm = function (form2, el, msg) { ctx._fail = msg; return false; };
  ctx.activeTrade = function () { return 'سباكة'; };
  ctx.landRectPts = function (w, d) { return [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }]; };
  ctx.job = function (id) { return ctx.DB.jobs.filter(function (j) { return j.id === id; })[0]; };
  return ctx;
}

function run() {
  let pass = 0, fail = 0;
  function ok(name, cond, extra) {
    if (cond) { pass++; console.log('  ✔ ' + name); }
    else { fail++; console.log('  ✘ ' + name + (extra ? ' — ' + extra : '')); }
  }

  /* ١. الخطوة ١ بالظبط زي الفورم الحقيقي: اسم، عميل، تليفون، مهنة — مفيش مقدّم */
  let C = load();
  const step1 = form({ title: 'شقة تجربة', clientName: 'أ. تجربة', phone: '01090042450', trade: 'سباكة' });
  const r1 = C.saveNew({ preventDefault: function () {}, target: step1 });
  ok('مشروع جديد من غير خانة مقدّم بيتحفظ', C.DB.jobs.length === 1, 'jobs=' + C.DB.jobs.length);
  ok('بيرجع false عشان الفورم ميعملش submit', r1 === false);
  ok('بينقل لخطوة ٢', /^#\/new2\//.test(C._nav), C._nav);
  ok('الاسم والتليفون والمهنة اتحفظوا', C.DB.jobs[0] && C.DB.jobs[0].title === 'شقة تجربة' && C.DB.jobs[0].phone === '01090042450' && C.DB.jobs[0].trade === 'سباكة');
  ok('مفيش أي دفعة اتضافت من غير مقدّم', (C.DB.jobs[0].payments || []).length === 0);

  /* ٢. الخطوة ٢: السعر والتواريخ — وباقي الخانات مش موجودة خالص */
  const id = C.DB.jobs[0].id;
  const step2 = form({ price: '45000', startDate: '2026-12-01', endDate: '2026-12-20' });
  const r2 = C.saveStep2({ preventDefault: function () {}, target: step2 }, id);
  ok('الخطوة ٢ بتحفظ من غير باقي الخانات', r2 === false && C.DB.jobs[0].price === 45000, JSON.stringify(C.DB.jobs[0] && C.DB.jobs[0].price));
  ok('التواريخ الجديدة اتحفظت', C.DB.jobs[0].startDate === '2026-12-01' && C.DB.jobs[0].endDate === '2026-12-20');

  /* ٣. فورم فاضي تمامًا (كل الخانات مش موجودة) مايكسرش الحفظ */
  C = load();
  const empty1 = form({ title: 'مشروع فاضي', phone: '01000000000' });
  let threw = false;
  try { C.saveNew({ preventDefault: function () {}, target: empty1 }); } catch (e) { threw = true; }
  ok('خطوة ١ بخانات ناقصة ما بترميش استثناء', !threw);
  ok('وبتتحفظ برضه', C.DB.jobs.length === 1);
  const id2 = C.DB.jobs[0].id;
  threw = false;
  try { C.saveStep2({ preventDefault: function () {}, target: form({}) }, id2); } catch (e) { threw = true; }
  ok('خطوة ٢ فاضية تمامًا ما بترميش استثناء', !threw);
  ok('وبتسيب المشروع سليم', C.DB.jobs[0].id === id2 && C.DB.jobs[0].startDate === '');

  /* ٤. التحقق القديم لسه شغال: من غير اسم مفيش مشروع */
  C = load();
  C.saveNew({ preventDefault: function () {}, target: form({ phone: '01000000000' }) });
  ok('من غير اسم المشروع ما بيتحفظش', C.DB.jobs.length === 0, 'jobs=' + C.DB.jobs.length);
  ok('وفيه رسالة للمستخدم', /اسم المكان/.test(C._fail || ''), C._fail);

  /* ٥. أي استثناء في الحفظ بيطلع رسالة مش بيسكت */
  C = load();
  const res = C.saveGuard(function () { throw new Error('الذاكرة مليانة'); });
  ok('الاستثناء بيرجع false', res === false);
  ok('وفيه رسالة «ماتحفظش» فيها السبب', /ماتحفظش/.test(C._toasts.join(' ')) && /الذاكرة مليانة/.test(C._toasts.join(' ')), C._toasts.join(' | '));

  return { pass, fail };
}

module.exports = { run };
