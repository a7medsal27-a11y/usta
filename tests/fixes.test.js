/* اختبارات إصلاحات ١.٥٣.٠ والبنود الجديدة:
   حفظ البروفايل، حضور الشاشة العامة، بنود الخامات بإيد المستخدم،
   التخطيطات لكل مهنة ونوع مكان، سجل العملاء، فلتر الرموز، ومكان الباب/الشباك. */
'use strict';
const vm = require('vm');
const { bundle, readApp } = require('./extract');

function ctx() {
  const c = {
    console, Math, String, Number, Array, Object, JSON, parseFloat, parseInt, isNaN, Date, RegExp,
    _toasts: [], _nav: '', _fail: null
  };
  c.toast = function (m) { c._toasts.push(m); };
  c.render = function () {};
  c.saveNow = function () {};
  c.closeSheet = function () {};
  c.clearFormErrs = function () {};
  c.failForm = function (f, el, msg) { c._fail = msg; return false; };
  c.uid = function () { return 'id' + Math.random().toString(36).slice(2, 7); };
  vm.createContext(c);
  return c;
}
function run(C, names, vars) {
  vm.runInContext(bundle(names || [], vars || []), C);
}
function form(fields) {
  const f = {};
  Object.keys(fields).forEach(function (k) {
    const v = fields[k];
    f[k] = (v && typeof v === 'object') ? v : { value: v };
  });
  return f;
}

function runTests() {
  let pass = 0, fail = 0;
  function ok(name, cond, extra) {
    if (cond) { pass++; console.log('  ✔ ' + name); }
    else { fail++; console.log('  ✘ ' + name + (extra !== undefined ? ' — ' + extra : '')); }
  }

  /* ===== ١. حفظ البروفايل: الفورم للأدمن مالوش خانة مهنة ===== */
  let C = ctx();
  run(C, ['saveProfile', 'fval', 'canonTrade'], ['TRADE_ALIAS']);
  C.TRADE_ALIAS = { 'سباك': 'سباكة', 'كهربا': 'كهرباء' };
  C.DB = { profile: { name: 'أحمد', trade: 'كهرباء', phone: '01000000000' } };
  let threw = false;
  try {
    C.saveProfile({ preventDefault: function () {}, target: form({ name: 'أحمد صلاح', phone: '01090042450' }) });
  } catch (e) { threw = true; }
  ok('حفظ البروفايل من فورم الأدمن (من غير خانة مهنة) ما بيرميش استثناء', !threw);
  ok('الاسم والتليفون اتحفظوا', C.DB.profile.name === 'أحمد صلاح' && C.DB.profile.phone === '01090042450', JSON.stringify(C.DB.profile));
  ok('المهنة القديمة فضلت زي ما هي', C.DB.profile.trade === 'كهرباء', C.DB.profile.trade);

  C.saveProfile({ preventDefault: function () {}, target: form({ name: 'أحمد', phone: '0100', trade: 'سباك' }) });
  ok('لو خانة المهنة موجودة بتتحفظ بالاسم القانوني', C.DB.profile.trade === 'سباكة', C.DB.profile.trade);

  C._fail = null;
  C.saveProfile({ preventDefault: function () {}, target: form({ name: '   ', phone: '0100' }) });
  ok('من غير اسم ما بيحفظش وبيطلّع رسالة', C.DB.profile.name === 'أحمد' && /اسمك/.test(C._fail || ''), C._fail);

  /* ===== ٢. حضور الشاشة العامة (j فاضية) بيتحسب زي حضور المشروع ===== */
  C = ctx();
  run(C, ['workerDays', 'attCountsFor', 'attVal'], ['DB']);
  C.DB = {
    att: {
      '2026-12-24|w1': { s: 'full', j: '' },
      '2026-12-23|w1': { s: 'full', j: 'j1' },
      '2026-12-22|w1': { s: 'half', j: 'j1' },
      '2026-12-21|w2': { s: 'full', j: '' }
    }
  };
  C.tradeJobIds = function () { return ['j1']; };
  ok('يوميات العامل بتحسب الحضور العام + حضور المشروع', C.workerDays('w1') === 2.5, C.workerDays('w1'));
  ok('حضور المشروع لوحده بيتحسب صح', C.workerDays('w1', 'j1') === 1.5, C.workerDays('w1', 'j1'));
  ok('الحضور العام مش بيتحسب لمشروع معين', C.workerDays('w2', 'j1') === 0, C.workerDays('w2', 'j1'));

  /* ===== ٣. بنود الخامات بإيد المستخدم ===== */
  C = ctx();
  run(C, ['customCostLines', 'costLines', 'jobCost', 'num'], ['DB']);
  C.costAutoLines = function () { return [{ k: 'cement', label: 'أسمنت', total: 100 }]; };
  const jobWith = { custom: [
    { id: 'c1', label: 'نقل مخلفات', unit: 'نقلة', qty: 2, price: 150 },
    { id: 'c2', label: 'سقالة', unit: 'يوم', qty: 3, price: null }
  ] };
  const lines = C.costLines(jobWith);
  ok('البنود المحسوبة لسه موجودة', lines.length === 3, lines.length);
  ok('البند بإيد المستخدم داخل بالكمية والسعر', lines[1].total === 300, JSON.stringify(lines[1]));
  ok('بند من غير سعر مالوش إجمالي', lines[2].total === null, JSON.stringify(lines[2]));
  ok('الإجمالي بيجمع البنود المحسوبة واليدوية', C.jobCost(jobWith) === 400, C.jobCost(jobWith));
  ok('مشروع من غير بنود يدوية ما بيتغيرش', C.jobCost({ custom: [] }) === 100);

  /* ===== ٤. التخطيطات لكل مهنة ونوع مكان ===== */
  C = ctx();
  run(C, ['layoutsFor', 'layoutPlaces', 'layoutsOfPlace', 'hasLayouts', 'placeName', 'canonTrade'], ['LAYOUTS', 'PLACE_TYPES', 'TRADE_ALIAS']);
  C.TRADE_ALIAS = {};
  const bathPl = C.layoutPlaces('سباكة');
  ok('السباكة عندها حمام ومطبخ', bathPl.indexOf('bath') >= 0 && bathPl.indexOf('kitchen') >= 0, bathPl.join(','));
  ok('كل تخطيط في السباكة له نوع مكان', C.layoutsFor('سباكة').every(function (L) { return !!L.place; }));
  ok('الكهرباء عندها أوضة وصالة', C.layoutPlaces('كهرباء').indexOf('room') >= 0 && C.layoutPlaces('كهرباء').indexOf('hall') >= 0);
  ok('النقاشة عندها شقة كاملة', C.layoutPlaces('محارة وجبس ونقاشة').indexOf('flat') >= 0, C.layoutPlaces('محارة وجبس ونقاشة').join(','));
  ok('مهنة ملهاش تخطيطات = false (عشان تطلع رسالة)', C.hasLayouts('ألوميتال') === false);
  ok('السباكة ملهاش تخطيط أوضة', C.layoutsOfPlace('سباكة', 'room').length === 0);
  ok('كل تخطيط مقاساته أرقام موجبة', C.layoutsFor('نجارة').every(function (L) { return L.w > 0 && L.d > 0 && L.items.length > 0; }));

  /* ===== ٥. سجل العملاء ===== */
  C = ctx();
  run(C, ['clientList', 'clientKeyOf', 'clientKey', 'clientsOf', 'clientByKey', 'num'], ['DB']);
  C.DB = {
    clients: [{ id: 'cl1', name: 'أ. سيد', phone: '0111', note: 'بيدفع بعد الاستلام' }],
    jobs: [
      { id: 'j1', clientName: 'أ. سيد', phone: '0111', price: 1000, payments: [], done: false },
      { id: 'j2', clientName: 'أ. هدى', phone: '0122', price: 500, payments: [], done: false }
    ]
  };
  C.jobsOf = function () { return C.DB.jobs; };
  C.normJob = function () {};
  C.jobPaid = function (j) { return (j.payments || []).reduce(function (s, p) { return s + p.amount; }, 0); };
  const cl = C.clientList();
  ok('العميل المضاف بإيد والمشاريع بيتجمعوا في قايمة واحدة', cl.length === 2, cl.length);
  const seed = cl.filter(function (c) { return c.phone === '0111'; })[0];
  ok('العميل عنده مشروعه', seed && seed.jobs.length === 1, seed && seed.jobs.length);
  ok('الملاحظة محفوظة', seed && seed.note === 'بيدفع بعد الاستلام', seed && seed.note);
  ok('العميل الطالع من مشروع بيتعرف', cl.some(function (c) { return c.phone === '0122' && c.jobs.length === 1; }));

  /* تعديل عميل بيحدّث مشاريعه */
  C.saveNow = function () {};
  run(C, ['saveClient', 'fval', 'clientKeyOf', 'num'], ['DB']);
  C.DB = {
    clients: [{ id: 'cl1', name: 'أ. سيد', phone: '0111' }],
    jobs: [{ id: 'j1', clientName: 'أ. سيد', phone: '0111' }]
  };
  C.clientByKey = function (k) { return C.clientList().filter(function (c) { return c.key === k; })[0]; };
  C.saveClient({ preventDefault: function () {}, target: form({ name: 'أ. سيد محمود', phone: '0111', note: '' }) }, 'أ. سيد|0111');
  ok('تعديل العميل بيحدّث اسمه في المشاريع', C.DB.jobs[0].clientName === 'أ. سيد محمود', C.DB.jobs[0].clientName);
  ok('وسجل العملاء اتحدّث', C.DB.clients[0].name === 'أ. سيد محمود', C.DB.clients[0].name);

  /* ===== ٦. فلتر الرموز لكل مهنة ===== */
  C = ctx();
  run(C, ['symsFor', 'groupsFor', 'tradeFams', 'canonTrade'], ['SYM_DEFS', 'SYM_GROUPS', 'TRADE_ALIAS']);
  C.TRADE_ALIAS = { 'نقاشة': 'محارة وجبس ونقاشة', 'محارة': 'محارة وجبس ونقاشة', 'دهانات': 'محارة وجبس ونقاشة' };
  const src = readApp();
  const symBlock = src.slice(src.indexOf('var SYMS = {};'), src.indexOf('var SYM_GROUPS'));
  vm.runInContext(symBlock, C);
  const sb = C.symsFor('سباكة', 'تركيبات');
  const el = C.symsFor('كهرباء', 'تركيبات');
  ok('السباكة بتشوف رموزها + باب وشباك', sb.indexOf('toilet') >= 0 && sb.indexOf('door') >= 0 && sb.indexOf('window') >= 0, sb.join(','));
  ok('السباكة مش بتشوف رموز الكهرباء', sb.indexOf('socket') < 0 && sb.indexOf('light') < 0, sb.join(','));
  ok('الكهرباء مش بتشوف رموز السباكة', el.indexOf('toilet') < 0 && el.indexOf('sink') < 0, el.join(','));
  ok('أدوات الرسم (ملاحظة/سهم) مش وسط رموز المهنة', sb.indexOf('note') < 0 && el.indexOf('dim') < 0);
  ok('أدوات الرسم ليها تاب لوحدها', C.groupsFor('سباكة').indexOf('أدوات المخطط') >= 0, C.groupsFor('سباكة').join(','));
  ok('الباب والشباك موجودين لكل المهن', ['سباكة', 'كهرباء', 'نجارة', 'سيراميك', 'ألوميتال'].every(function (t) {
    const g = C.groupsFor(t);
    const tr = C.symsFor(t, 'تركيبات');
    return g.indexOf('تركيبات') >= 0 && tr.indexOf('door') >= 0 && tr.indexOf('window') >= 0;
  }));
  ok('النقاشة بتشوف رموز المحارة (كانت ضايعة)', C.groupsFor('محارة وجبس ونقاشة').indexOf('إنشائي') >= 0 &&
    C.symsFor('محارة وجبس ونقاشة', 'إنشائي').indexOf('column') >= 0, C.groupsFor('محارة وجبس ونقاشة').join(','));
  ok('مهنة ألوميتال عندها باب وشباك بس', C.symsFor('ألوميتال', 'تركيبات').join(',') === 'door,window', C.symsFor('ألوميتال', 'تركيبات').join(','));

  /* ===== ٧. الباب والشباك على الحيطة دايماً ===== */
  C = ctx();
  run(C, ['snapOpeningToWall', 'openingWallFor', 'openingOff', 'openingPos', 'openingLen', 'roomOfPointIn', 'r2', 'num'],
    ['DB', 'DOOR_KINDS2', 'WIN_KINDS2']);
  C.DOOR_KINDS2 = { door: 1, dooropen: 1 };
  C.WIN_KINDS2 = { window: 1, windowopen: 1 };
  const j = { rooms: [{ id: 'r1', name: 'حمام', x: 0, y: 0, w: 3.4, d: 2.8, h: 2.8 }], symbols: [] };
  const door = { id: 's1', kind: 'door', x: 1.7, y: 1.4, r: 0 };
  const snapped = C.snapOpeningToWall(j, door);
  const onWall = door.y === 0 || door.y === 2.8 || door.x === 0 || door.x === 3.4;
  ok('الباب في نص الأوضة بيتقفل على أقرب حيطة', snapped === true && onWall, JSON.stringify({ x: door.x, y: door.y }));
  ok('الحيطة والمسافة بيتسجلوا على الرمز', !!door.wall && door.wall.room === 'r1' && door.wall.off >= 0.25, JSON.stringify(door.wall));
  const info = { room: j.rooms[0], side: door.wall.side, off: door.wall.off, len: C.openingLen(j.rooms[0], door.wall.side) };
  const back = C.openingPos(info.room, info.side, info.off);
  ok('المسافة من أول الحيطة بترجّع نفس المكان', Math.abs(back.x - door.x) < 0.02 && Math.abs(back.y - door.y) < 0.02, JSON.stringify(back));
  const win = { id: 's2', kind: 'window', x: 1.9, y: 0.6, r: 0 };
  C.snapOpeningToWall(j, win);
  ok('الشباك بيتقفل على الحيطة برضه', win.y === 0 || win.y === 2.8 || win.x === 0 || win.x === 3.4, JSON.stringify({ x: win.x, y: win.y }));
  const far = { id: 's3', kind: 'door', x: 20, y: 20, r: 0 };
  C.snapOpeningToWall(j, far);
  ok('باب بعيد عن أي أوضة بيلزق في أقرب حيطة', far.x === 0 || far.x === 3.4 || far.y === 0 || far.y === 2.8, JSON.stringify({ x: far.x, y: far.y }));

  return { pass, fail };
}

module.exports = { run: runTests };
