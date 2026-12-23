/* اختبارات معادلات الورش الخمسة — بالأمثلة اللي في التقرير.
   بتشتغل على نفس دوال index.html المنشور (بتتقرا منه مباشرة). */
'use strict';
const vm = require('vm');
const { bundle } = require('./extract');

const FNS = ['num', 'hasNum', 'wsN', 'wsCeil', 'wsUnitTxt', 'wsRoll', 'wsRod', 'wsRodRow', 'wsCemApply',
  'wsPlumbCalc', 'wsElecCalc', 'wsCerCalc', 'wsPlastCalc', 'wsPaintCalc'];
const VARS = ['WS_PLURAL', 'WS_TILE', 'WS_TRADES'];

function load() {
  let code = bundle(FNS, VARS);
  /* WS_TRADES بينده على كل دوال الورش — بنحط بدائل للورش اللي مش تحت الاختبار هنا */
  const referenced = Array.from(code.matchAll(/calc:\s*([A-Za-z_$][\w$]*)/g)).map((m) => m[1]);
  const stubs = Array.from(new Set(referenced))
    .filter((n) => FNS.indexOf(n) < 0 && !/^(function|Math|Date)$/.test(n))
    .map((n) => 'function ' + n + '(){ return {rows:[],totals:[],warn:[]}; }')
    .join('\n');
  code = stubs + '\n' + code;
  const ctx = {
    console, Math, String, Number, Array, Object, JSON, parseFloat, parseInt, isNaN, Infinity,
    Uint8Array, Int32Array, TextEncoder, RegExp, Date,
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return ctx;
}

function ratesFor(ctx, k, st) {
  const T = ctx.WS_TRADES.find((t) => t.k === k);
  if (!T) throw new Error('trade not found: ' + k);
  const map = {};
  T.rates.forEach((r) => { map[r.k] = (typeof r.def === 'function') ? r.def(st || {}) : r.def; });
  return (key) => map[key];
}

function row(res, name) {
  const r = (res.rows || []).find((x) => x.name === name);
  if (!r) throw new Error('row not found: ' + name + ' — rows: ' + (res.rows || []).map((x) => x.name).join(' | '));
  return r;
}

function total(res, k) {
  const t = (res.totals || []).find((x) => x.k === k);
  if (!t) throw new Error('total not found: ' + k);
  return t;
}

const cases = [];
function test(name, fn) { cases.push({ name, fn }); }

test('سباكة: ٢ حمام + مطبخ + غسالة ⇒ تغذية ٢٣ نقطة', (ctx) => {
  const st = { bath: 2, kitchen: 1, washer: 1, heater: 1, central: 'no', run: 0 };
  const res = ctx.wsCemApply(ctx.wsPlumbCalc(st, ratesFor(ctx, 'plumb', st), {}, {}), st);
  const feed = row(res, 'نقاط التغذية');
  if (feed.qty !== 23) throw new Error('تغذية = ' + feed.qty + ' بدل ٢٣');
  if (feed.unit !== 'نقطة') throw new Error('الوحدة غلط: ' + feed.unit);
  const drain = row(res, 'نقاط الصرف');
  if (drain.qty !== 13) throw new Error('صرف = ' + drain.qty + ' بدل ١٣ (٢×٥ + ٢ + ١)');
});

test('دهانات: ٣٩٩٫٧ م² بـ٣ أوجه ⇒ معجون ٨٩٩ كجم', (ctx) => {
  const st = { area: 399.7, coats: 3, kind: 'plastic', sealer: 'yes' };
  const res = ctx.wsCemApply(ctx.wsPaintCalc(st, ratesFor(ctx, 'paint', st), {}, {}), st);
  const putty = row(res, 'معجون (3 أوجه)');
  if (!/899/.test(putty.expr)) throw new Error('الكيلو مش ٨٩٩: ' + putty.expr);
  if (putty.qty !== 60) throw new Error('شكاير المعجون = ' + putty.qty + ' بدل ٦٠ (٨٩٩٫٣٢٥ ÷ ١٥)');
  if (total(res, 'putty').qty !== 60) throw new Error('إجمالي المعجون مش متطابق');
});

test('كهربا: شقة ١٢٠ م² بـ٦٠ نقطة ⇒ ١١ دايرة + رئيسي = ١٢ قاطع', (ctx) => {
  const st = { lamp: 24, switch: 8, sock: 20, acsock: 3, hsock: 1, data: 4 };
  const res = ctx.wsCemApply(ctx.wsElecCalc(st, ratesFor(ctx, 'elec', st), { floor: 120 }, {}), st);
  const pts = row(res, 'النقاط');
  if (pts.qty !== 60) throw new Error('النقاط = ' + pts.qty + ' بدل ٦٠');
  const circuits = row(res, 'الدواير');
  if (circuits.qty !== 11) throw new Error('الدواير = ' + circuits.qty + ' بدل ١١');
  const brk = row(res, 'القواطع');
  if (brk.qty !== 12) throw new Error('القواطع = ' + brk.qty + ' بدل ١٢');
  if (total(res, 'breakers').qty !== 12) throw new Error('إجمالي القواطع مش ١٢');
  const panel = row(res, 'اللوحة');
  if (panel.qty !== 18) throw new Error('اللوحة لشقة ١٢٠ م² المفروض ١٨ خط، طلعت ' + panel.qty);
});

test('سيراميك: أرضية ٢٠ م² ببلاط ٦٠×٦٠ ⇒ ٦٠ بلاطة', (ctx) => {
  const st = { area: 20, tile: '60x60', lay: 'straight', skirt: 'no', fix: 'cement', cemUnit: 'bag' };
  const res = ctx.wsCemApply(ctx.wsCerCalc(st, ratesFor(ctx, 'cer', st), {}, {}), st);
  const tiles = row(res, 'عدد البلاطات');
  if (tiles.qty !== 60) throw new Error('البلاطات = ' + tiles.qty + ' بدل ٦٠ (٢٠ ÷ ٠٫٣٦ + ٧٪)');
});

test('محارة: ٤٥٠ م² بسمك ٢ سم ⇒ ٦٨ شيكارة أسمنت', (ctx) => {
  const st = { wall: 450, ceil: 0, thick: 2, tartsha: 'no', cemUnit: 'bag', mix: '1:4' };
  const res = ctx.wsCemApply(ctx.wsPlastCalc(st, ratesFor(ctx, 'plast', st), {}, {}), st);
  const bags = row(res, 'أسمنت');
  if (bags.qty !== 68) throw new Error('الشكاير = ' + bags.qty + ' بدل ٦٨ (٤٥٠×٠٫٠٢×١٫٢٥×٣٠٠ ÷ ٥٠)');
  if (total(res, 'cement').qty !== 68) throw new Error('إجمالي الأسمنت مش ٦٨');
});

test('كل ورشة بترجع إجماليات بأسماء الخامات المعروفة', (ctx) => {
  const st = { bath: 1, kitchen: 1, washer: 1, heater: 1, central: 'no', run: 0 };
  const res = ctx.wsPlumbCalc(st, ratesFor(ctx, 'plumb', st), {}, {});
  const keys = res.totals.map((t) => t.k);
  ['ppr20', 'ppr25', 'ppr32', 'drain110', 'drain50', 'fit', 'solder', 'labor'].forEach((k) => {
    if (keys.indexOf(k) < 0) throw new Error('إجمالي ناقص: ' + k);
  });
});

function run() {
  const ctx = load();
  let pass = 0;
  const fails = [];
  cases.forEach((c) => {
    try { c.fn(ctx); pass++; console.log('  ✔ ' + c.name); }
    catch (e) { fails.push({ name: c.name, err: e.message }); console.log('  ✘ ' + c.name + ' — ' + e.message); }
  });
  return { pass, fail: fails.length, fails };
}

module.exports = { run };
if (require.main === module) {
  const r = run();
  console.log(`calc: ${r.pass} ناجح، ${r.fail} فاشل`);
  process.exit(r.fail ? 1 : 0);
}
