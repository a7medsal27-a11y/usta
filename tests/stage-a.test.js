/* اختبارات المرحلة أ (١.٥٤.٠):
   التابات الميتة، الرمز بالدوسة جوّه المكان، رموز المقاولات والألوميتال،
   معادلات التكييف والنجارة والسيراميك والألوميتال، والإصلاحات الصغيرة. */
'use strict';
const vm = require('vm');
const { bundle, readApp } = require('./extract');

function ctx() {
  const c = { console, Math, String, Number, Array, Object, JSON, parseFloat, parseInt, isNaN, Date, RegExp, setTimeout };
  vm.createContext(c);
  return c;
}
function run(C, names, vars) {
  vm.runInContext(bundle(names || [], vars || []), C);
  /* SYMS مبني من SYM_DEFS في حلقة — بنبنيه هنا بنفس الطريقة */
  if (C.SYM_DEFS && C.SYMS && !Object.keys(C.SYMS).length) {
    vm.runInContext("SYM_DEFS.forEach(function(d){ SYMS[d[0]] = {name:d[1], trade:d[2], group:d[3], w:d[4], h:d[5], g:'', all:!!d[7]}; });", C);
  }
}

const AREA_FNS = ['num', 'm1', 'm2', 'symDims', 'symSize', 'openingsOf', 'unionFloorArea', 'wallRuns', 'wallAreaOf', 'jobAreas'];
const AREA_VARS = ['DOOR_KINDS2', 'WIN_KINDS2', 'SYM_DEFS', 'SYMS'];

function runTests() {
  let pass = 0, fail = 0;
  function ok(name, cond, extra) {
    if (cond) { pass++; console.log('  ✔ ' + name); }
    else { fail++; console.log('  ✘ ' + name + (extra !== undefined ? ' — ' + extra : '')); }
  }

  /* ===== ١) التاب المختار بيفضل مفتوح ===== */
  let C = ctx();
  run(C, ['stGroupAfterRender']);
  ok('التاب بيفضل مفتوح لو نفس المهنة والتاب موجود',
    C.stGroupAfterRender('سباكة', 'سباكة', 'أدوات', ['تركيبات', 'أدوات']) === 'أدوات');
  ok('التاب بيتصفّر لو المهنة اتغيّرت',
    C.stGroupAfterRender('سباكة', 'كهرباء', 'أدوات', ['تركيبات', 'أدوات']) === null);
  ok('التاب بيتصفّر لو بقى مش موجود في المجموعات',
    C.stGroupAfterRender('سباكة', 'سباكة', 'إنشائي', ['تركيبات', 'أدوات']) === null);
  ok('مفيش تاب مختار = مفيش كسر', C.stGroupAfterRender('سباكة', 'سباكة', null, ['أدوات']) === null);

  /* ===== ٢) الدوسة جوّه المكان بتحط الرمز جوّه ===== */
  C = ctx();
  run(C, ['num', 'symDims', 'symSize', 'stInnerRect', 'roomOfPointIn', 'stClampInRoom'], ['SYMS', 'SYM_DEFS']);
  const rm = { id: 'r1', name: 'حمام', x: 0, y: 0, w: 3.4, d: 2.8, h: 2.8 };
  const jj = { rooms: [rm], symbols: [] };
  const ir = C.stInnerRect(rm);
  const near = C.stClampInRoom(jj, 0.05, 0.05, 'sink', { w: 0, h: 0 });
  const sz = C.symSize('sink', 0, 1, null);
  ok('الدوسة على الحيطة بتحط الحوض جوّه الأوضة بالكامل',
    near.x - sz.w / 2 >= ir.x0 - 0.001 && near.y - sz.h / 2 >= ir.y0 - 0.001, JSON.stringify(near));
  ok('الدوسة في نص الأوضة ما بتتحركش', (function () {
    const mid = C.stClampInRoom(jj, 1.7, 1.4, 'sink', { w: 0, h: 0 });
    return Math.abs(mid.x - 1.7) < 0.001 && Math.abs(mid.y - 1.4) < 0.001;
  })());
  ok('الدوسة برّه أي أوضة ما بتلزقش في حاجة', (function () {
    const out = C.stClampInRoom(jj, 9, 9, 'sink', { w: 0, h: 0 });
    return out.x === 9 && out.y === 9;
  })());

  /* ===== ٣) رموز كل مهنة: تاب مفتوح وفيه رموز ===== */
  C = ctx();
  run(C, ['canonTrade', 'tradeFams', 'groupsFor', 'symsFor'],
    ['SYM_DEFS', 'SYMS', 'SYM_GROUPS', 'TRADE_PICK', 'TRADE_ALIAS']);
  const emptyTabs = [];
  C.TRADE_PICK.forEach(function (t) {
    const gs = C.groupsFor(t);
    if (!gs.length) { emptyTabs.push(t + ':مفيش تابات'); return; }
    gs.forEach(function (g) {
      if (!C.symsFor(t, g).length) emptyTabs.push(t + '/' + g);
    });
  });
  ok('كل مهنة عندها تاب مفتوح وفيه رموز', emptyTabs.length === 0, emptyTabs.join(' | '));
  const conTabs = C.groupsFor('مقاولات');
  ok('مقاولات عندها تاب إنشائي', conTabs.indexOf('إنشائي') >= 0, conTabs.join(','));
  const conStruct = C.symsFor('مقاولات', 'إنشائي');
  ok('التاب الإنشائي للمقاولات فيه ٥ رموز على الأقل', conStruct.length >= 5, conStruct.join(','));
  ok('رموز المحارة الإنشائية ظاهرة للمقاولات', conStruct.indexOf('column') >= 0 && conStruct.indexOf('dooropen') >= 0);
  const conOwn = conStruct.indexOf('footing') >= 0 && conStruct.indexOf('stairs') >= 0;
  ok('مقاولات عندها رموزها (قاعدة/لبشة وسلالم)', conOwn, conStruct.join(','));
  const alu = C.symsFor('ألوميتال', 'تركيبات');
  ok('ألوميتال عندها ٥ رموز على الأقل', alu.length >= 5, alu.join(','));
  ok('ألوميتال فيها شباك سحاب وباب مفصلي', alu.indexOf('winslide') >= 0 && alu.indexOf('doorhinge') >= 0, alu.join(','));

  /* ===== ٣ب) ١.٥٤.١: كل مهنة تشوف رموزها بس ===== */
  const allTrades = C.TRADE_PICK.slice();
  const leaks = [];
  allTrades.forEach(function (t) {
    C.groupsFor(t).forEach(function (g) {
      C.symsFor(t, g).forEach(function (k) {
        const s = C.SYMS[k];
        if (s.all) leaks.push(t + '/' + g + ':all:' + k);
      });
    });
  });
  ok('مفيش باب ولا شباك في شريط أي مهنة', leaks.length === 0, leaks.join(' | '));
  const toolsMissing = allTrades.filter(function (t) {
    const g = C.groupsFor(t);
    return g.indexOf('أدوات المخطط') < 0 || C.symsFor(t, 'أدوات المخطط').indexOf('note') < 0 ||
      C.symsFor(t, 'أدوات المخطط').indexOf('dim') < 0;
  });
  ok('أدوات الرسم (ملاحظة وسهم) متاحة في كل المهن', toolsMissing.length === 0, toolsMissing.join(','));
  const sinkTrades = allTrades.filter(function (t) { return C.symsFor(t, 'تركيبات').indexOf('sink') >= 0; });
  ok('الحوض بيظهر للسباكة بس', sinkTrades.length === 1 && sinkTrades[0] === 'سباكة', sinkTrades.join(','));
  const colTrades = allTrades.filter(function (t) {
    return C.groupsFor(t).some(function (g) { return C.symsFor(t, g).indexOf('column') >= 0; });
  });
  ok('العمود بيظهر للمحارة والمقاولات بس', colTrades.length === 2 &&
    colTrades.indexOf('محارة وجبس ونقاشة') >= 0 && colTrades.indexOf('مقاولات') >= 0, colTrades.join(','));
  ok('تاب إنشائي لسه بيطلع للمحارة', C.groupsFor('محارة وجبس ونقاشة').indexOf('إنشائي') >= 0,
    C.groupsFor('محارة وجبس ونقاشة').join(','));
  ok('رموز ألوميتال مش ظاهرة في مهنة تانية', allTrades.filter(function (t) {
    return t !== 'ألوميتال' && C.groupsFor(t).some(function (g) { return C.symsFor(t, g).indexOf('winslide') >= 0; });
  }).length === 0);
  ok('النجارة عندها رموزها من غير تاب تركيبات فاضي', C.groupsFor('نجارة').every(function (g) {
    return C.symsFor('نجارة', g).length > 0;
  }), C.groupsFor('نجارة').join(','));

  /* ===== ٣ج) ١.٥٤.١: سحب الباب/الشباك على الحيطة ===== */
  C = ctx();
  run(C, ['openingWallFor', 'snapOpeningToWall', 'openingOff', 'openingPos', 'openingLen', 'r2', 'num', 'roomOfPointIn'],
    ['DOOR_KINDS2', 'WIN_KINDS2']);
  const roomA = { id: 'r1', name: 'أوضة', x: 0, y: 0, w: 4, d: 3, h: 2.8 };
  const jA = { rooms: [roomA], symbols: [] };
  const dr = { id: 'd1', kind: 'door', x: 1.2, y: 3, r: 0, k: 1 };
  jA.symbols.push(dr);
  C.snapOpeningToWall(jA, dr);
  ok('الباب بيتلزق على الحيطة السفلية عند ١٫٢', dr.wall && dr.wall.side === 'b' && Math.abs(dr.wall.off - 1.2) < 0.02,
    JSON.stringify(dr.wall));
  /* (أ) سحب ناحية الركنة الشمال */
  dr.x = 0.4; dr.y = 3.05;
  C.snapOpeningToWall(jA, dr);
  ok('السحب ناحية الركنة بيقلل الـoff', dr.wall.side === 'b' && dr.wall.off < 1.2 && dr.wall.off >= 0.25,
    JSON.stringify(dr.wall));
  ok('الباب بيمشي مع الصباع على نفس الحيطة', Math.abs(dr.x - 0.4) < 0.02 && Math.abs(dr.y - 3) < 0.001, dr.x + ',' + dr.y);
  /* (ب) سحب على الحيطة الشمال */
  dr.x = 0.05; dr.y = 1.5;
  C.snapOpeningToWall(jA, dr);
  ok('السحب على حيطة تانية بيغيّر الـside', dr.wall.side === 'l', JSON.stringify(dr.wall));
  ok('الـoff بيتحسب من الحيطة الجديدة', Math.abs(dr.wall.off - 1.5) < 0.02, dr.wall.off);
  ok('الباب وقف على الحيطة الشمال بالظبط', dr.x === 0 && Math.abs(dr.y - 1.5) < 0.02, dr.x + ',' + dr.y);
  /* (د) مش بيقف في نص الأوضة أبدًا */
  const mid = { id: 'd2', kind: 'door', x: 2, y: 1.5, r: 0, k: 1 };
  C.snapOpeningToWall(jA, mid);
  ok('الباب ما بيقفش في نص الأوضة', mid.x === 0 || mid.x === 4 || mid.y === 0 || mid.y === 3, mid.x + ',' + mid.y);
  /* (ج) الحفظ وإعادة التحميل */
  const saved = JSON.parse(JSON.stringify(jA));
  const dr2 = saved.symbols.filter(function (x) { return x.id === 'd1'; })[0];
  const back = C.openingPos(saved.rooms[0], dr2.wall.side, dr2.wall.off);
  ok('الحفظ وإعادة التحميل بيرجّعوا نفس المكان', Math.abs(back.x - dr.x) < 0.02 && Math.abs(back.y - dr.y) < 0.02,
    JSON.stringify(back) + ' / ' + dr.x + ',' + dr.y);
  /* الرقم من الشيت لسه شغال وبنفس الحدود */
  const posA = C.openingPos(roomA, 'b', 1.2);
  ok('رقم الشيت (١٫٢) لسه بيحط الباب صح', posA.x === 1.2 && posA.y === 3, JSON.stringify(posA));
  const posEdge = C.openingPos(roomA, 'b', 0.02);
  ok('الحد ٠٫٢٥ من الركنة لسه شغال', posEdge.x === 0.25, JSON.stringify(posEdge));
  /* الأوضة الصغيرة ما بتكسرش */
  const tiny = { id: 'r2', x: 0, y: 0, w: 0.4, d: 0.4, h: 2.8 };
  const tinyW = C.openingWallFor({ rooms: [tiny] }, 0.2, 0.2);
  ok('أوضة أصغر من نص متر ما بتكسرش السحب', !!tinyW && tinyW.side, JSON.stringify(tinyW));

  /* ===== ٣د) ١.٥٤.١: الشاشة الكاملة بترجّع الحالة زي ما كانت ===== */
  C = ctx();
  run(C, ['stFsRemember', 'stFsApply']);
  const plan0 = { zoom: 1.7, tx: -0.35, ty: 0.12, vb: { x: -1.2, y: -0.8, w: 6.4, h: 4.2 } };
  const saved0 = C.stFsRemember(plan0);
  ok('الشاشة الكاملة بتحفظ الزووم والتمركز والـviewBox',
    saved0.zoom === 1.7 && saved0.tx === -0.35 && saved0.ty === 0.12 &&
    saved0.vb.w === 6.4 && saved0.vb.x === -1.2, JSON.stringify(saved0));
  const plan1 = { zoom: 1, tx: 0, ty: 0, vb: { x: 0, y: 0, w: 3, h: 2 } };
  C.stFsApply(plan1, saved0);
  ok('الخروج بيرجّع نفس الزووم والتمركز',
    plan1.zoom === 1.7 && plan1.tx === -0.35 && plan1.ty === 0.12, JSON.stringify(plan1));
  C.stFsApply(plan1, saved0);
  ok('تنضيف تاني مش بيغيّر حاجة', plan1.zoom === 1.7 && plan1.tx === -0.35 && plan1.ty === 0.12);
  ok('حفظ من غير vb ما بيكسرش', (function () {
    const sv = C.stFsRemember({ zoom: 2 });
    return sv.zoom === 2 && sv.tx === 0 && sv.vb === null;
  })());
  ok('apply من غير حفظ ما بيكسرش', C.stFsApply({ zoom: 1 }, null).zoom === 1);

  /* ===== ٣هـ) ١.٥٤.٢: تعديل مقاس الحيطة من المخطط ===== */
  C = ctx();
  run(C, ['stWallSet', 'wallLenOf', 'wallSideTxt', 'parseLen', 'num', 'r2', 'm2', 'm1', 'roomArea', 'roomPerimeter']);
  const wr = { id: 'r1', name: 'حمام', x: 0, y: 0, w: 3.45, d: 2.8, h: 2.8 };
  ok('حيطة فوق/تحت بتقيس العرض', C.wallLenOf(wr, 'b') === 3.45 && C.wallLenOf(wr, 't') === 3.45);
  ok('حيطة شمال/يمين بتقيس الطول', C.wallLenOf(wr, 'l') === 2.8 && C.wallLenOf(wr, 'r') === 2.8);
  ok('اسم الحيطة بالعربي', C.wallSideTxt('b') === 'اللي تحت' && C.wallSideTxt('l') === 'الشمال');
  const before = C.roomArea(wr), beforePer = C.roomPerimeter(wr);
  ok('تعديل الحيطة اللي تحت بيغيّر العرض', C.stWallSet(wr, 'b', 3.75) && wr.w === 3.75 && wr.d === 2.8);
  ok('المساحة والمحيط بيتحدّثوا بعد التعديل', C.roomArea(wr) > before && C.roomPerimeter(wr) > beforePer,
    C.roomArea(wr) + ' / ' + before);
  ok('تعديل الحيطة اليمين بيغيّر الطول', C.stWallSet(wr, 'r', 3.1) && wr.d === 3.1 && wr.w === 3.75);
  ok('المقاس بيتقرّب لخانتين', C.stWallSet(wr, 'b', '3.456') && wr.w === 3.46, wr.w);
  ok('مقاس صفر أو نص مرفوض', C.stWallSet(wr, 'b', 0) === false && C.stWallSet(wr, 'b', '') === false);
  ok('الحد الأدنى ٠٫٣ م', C.stWallSet(wr, 'b', 0.05) && wr.w === 0.3, wr.w);
  ok('الأوضة بتتعلم كمتعدّلة', wr.touched === 1);

  /* شريحة الرقم على المخطط: ليها data-wall وبتتلوّن لما تتختار */
  C = ctx();
  run(C, ['stDim', 'num', 'm2'], ['PLAN']);
  C.PLAN = {};
  const chipPlain = C.stDim(0, 0, 3.45, 0, '3.45 م', 'h', -0.13, { room: 'r1', side: 't', sel: false });
  ok('شريحة المقاس ليها data-wall', chipPlain.indexOf('data-wall="r1:t"') >= 0);
  ok('الشريحة مش متعلمة بتبقى بلون الورق', chipPlain.indexOf('#FBFAF6') >= 0 && chipPlain.indexOf('#C97A2B') < 0);
  const chipSel = C.stDim(0, 0, 3.45, 0, '3.45 م', 'h', -0.13, { room: 'r1', side: 't', sel: true });
  ok('الشريحة المتعلمة بتبقى برتقالي', chipSel.indexOf('#C97A2B') >= 0);
  const chipV = C.stDim(0, 0, 0, 2.8, '2.80 م', 'v', -0.13, { room: 'r1', side: 'l', sel: true });
  ok('شريحة الحيطة الرأسية متلفوفة بدوران', chipV.indexOf('rotate(-90') >= 0 && chipV.indexOf('data-wall="r1:l"') >= 0);

  /* ===== ٣و) ١.٥٤.٢: صف الإضافة السريع ===== */
  C = ctx();
  run(C, ['stQuickAdd'], ['PLAN', 'ICON', 'SYMS']);
  C.PLAN = {};
  const qa = C.stQuickAdd({ id: 'j1' });
  ok('الصف فيه غرفة', qa.indexOf('غرفة +') >= 0 && qa.indexOf("openManualRooms('j1')") >= 0);
  ok('الصف فيه باب وشباك ومياه',
    qa.indexOf("stQuickSym('door')") >= 0 && qa.indexOf("stQuickSym('window')") >= 0 && qa.indexOf("stQuickSym('water')") >= 0);
  ok('تسميات الصف قصيرة (بتدخل كلها في ٣٩٠ من غير سحب)',
    qa.indexOf('نقطة مياه') < 0 && qa.indexOf('غرفة مستطيلة') < 0 && (qa.match(/<button/g) || []).length === 5);
  ok('غرفة L موجودة ومعطّلة ومكتوب قريبًا', /غرفة L <small>قريبًا<\/small>/.test(qa) && qa.indexOf('disabled') >= 0);
  C.PLAN = { sel: 'window' };
  ok('الرمز المختار بيتعلّم في الصف', C.stQuickAdd({ id: 'j1' }).indexOf('class="on" onclick="stQuickSym(\'window\')"') >= 0);

  /* ===== ٣ز) التنضيف على الخروج من الشاشة الكاملة ===== */
  const src2 = readApp();
  ok('exitFullscreen بيلقط الـpromise بدل ما يسيبها', /exitFullscreen \(document\.exitFullscreen/.test(src2) === false &&
    /if\(ex && ex\.catch\) ex\.catch\(function\(\)\{\}\);/.test(src2));

  /* ===== ٤-٧) معادلات البنود ===== */
  C = ctx();
  run(C, AREA_FNS.concat(['tradeItems']), AREA_VARS.concat(['TRADE_ITEMS', 'TRADE_MAP']));
  const room47 = { id: 'r1', name: 'شقة', x: 0, y: 0, w: 6.7, d: 7.0, h: 2.8 };
  const job47 = { rooms: [room47], symbols: [{ id: 's1', kind: 'door', x: 3.3, y: 0 }, { id: 's2', kind: 'window', x: 0, y: 3.5 }] };
  const a47 = C.jobAreas(job47);
  function item(trade, k) {
    return C.tradeItems(trade).filter(function (x) { return x.k === k; })[0];
  }

  /* التكييف: الناتج = عدد الوحدات × ٤ م، والليبل زي الرقم */
  const acUnits = Math.max(1, Math.ceil(a47.floor / 25));
  const copper = item('تكييف', 'copper').calc(a47);
  const insul = item('تكييف', 'insul').calc(a47);
  ok('نحاس التكييف = عدد الوحدات × ٤ م', copper.v === acUnits * 4, copper.v + ' / ' + (acUnits * 4));
  ok('عزل التكييف زي النحاس', insul.v === copper.v, insul.v + ' / ' + copper.v);
  ok('ليبل النحاس فيه نفس الرقم', String(copper.f).indexOf(String(acUnits * 4)) >= 0, copper.f);
  const drainp = item('تكييف', 'drainp').calc(a47);
  ok('خرطوم الصرف = عدد الوحدات × ٣ م', drainp.v === acUnits * 3, drainp.v);

  /* النجارة: تقدير أقل من ٢٫٢ م²/م² ومكتوب عليه تقدير */
  const wood = item('نجارة', 'wood').calc(a47);
  const oldWood = Math.ceil(a47.floor * 2.2 / 2.9768);
  ok('ألواح النجارة أقل من التقدير القديم', wood.v < oldWood, wood.v + ' / ' + oldWood);
  ok('ألواح النجارة مكتوب عليها تقدير', /تقدير/.test(wood.f), wood.f);
  ok('ألواح النجارة رقم واقعي لشقة ٤٧ م² (أقل من ٢٠ لوح)', wood.v <= 20, wood.v);

  /* السيراميك: وزرة بمحيط الأوض الحقيقي + بلاط حوائط ناقص الفتحات */
  const skirt = item('سيراميك', 'skirt').calc(a47);
  ok('الوزرة = محيط الأوض الفعلي', Math.abs(skirt.v - a47.per) < 0.02, skirt.v + ' / ' + a47.per);
  ok('الوزرة مش ٤×جذر المساحة', Math.abs(skirt.v - (4 * Math.sqrt(a47.floor) - 0.9)) > 0.2, skirt.v);
  const tilewall = item('سيراميك', 'tilewall').calc(a47);
  ok('بلاط الحوائط = الحوائط − الفتحات', Math.abs(tilewall.v - Math.ceil(a47.wallNet)) < 0.001, tilewall.v + ' / ' + a47.wallNet);
  ok('مساحة الفتحات جاية من الباب والشباك على المخطط', a47.openN === 2 && a47.open > 0, JSON.stringify({ n: a47.openN, a: a47.open }));

  /* الألوميتال: من الفتحات، ولو مفيش فتحات بيقول كده */
  const alum = item('ألوميتال', 'alum').calc(a47);
  ok('قطاعات الألوميتال من محيط الفتحات', alum.v === Math.ceil(a47.openM * 1.1), alum.v + ' / ' + (a47.openM * 1.1));
  ok('ليبل الألوميتال بيقول تقدير من الفتحات', /فتحة/.test(alum.f) && /تقدير/.test(alum.f), alum.f);
  const jobNoOpen = { rooms: [room47], symbols: [] };
  const aNo = C.jobAreas(jobNoOpen);
  ok('من غير فتحات الألومنيوم بيبقى صفر مش رقم من المساحة',
    item('ألوميتال', 'alum').calc(aNo).v === 0, item('ألوميتال', 'alum').calc(aNo).v);
  ok('الألوميتال بيطلب يرسم الفتحات', /مفيش فتحات/.test(item('ألوميتال', 'alum').calc(aNo).f));

  /* ===== ٨) الإصلاحات الصغيرة (على المصدر) ===== */
  const src = readApp();
  ok('«حاتط» اتصلحت لـ«حائط»', src.indexOf('حاتط') < 0 && src.indexOf('حائط / نقطة') > 0);
  ok('ارتفاع المكان بيتقرّب لخانتين في الخانة', /Math\.round\(\(num\(r\.h\)\|\|2\.8\)\*100\)\/100/.test(src));
  ok('كتابة السعر بتحافظ على مكان الصفحة', /KEEP_SCROLL/.test(src) && /window\.scrollTo\(0, KEEP_SCROLL\)/.test(src));
  ok('التقرير فيه مخطط المشروع', /function repPlanSvg/.test(src) && /html \+= repPlanSvg\(j\)/.test(src));
  ok('صور الشغل ليها حالة فاضية بدل التحميل', /مفيش صور محمّلة للمشروع ده/.test(src));
  ok('المشروع من مهنة تانية بيفتح من اللينك', /DB\.jobs\.filter\(function\(x\)\{ return x\.id===id; \}\)/.test(src));

  /* المخطط في التقرير بيرجع SVG للمشروع اللي فيه أوض */
  C = ctx();
  run(C, ['repPlanSvg', 'planBounds', 'landBounds', 'landPts', 'num', 'm2', 'm1', 'symDims', 'symSize',
          'stSymbolsSvg', 'stPlaceLabel', 'stLabelBox', 'stLabelFits', 'stLabelClamp', 'stTextDy', 'stDenseRoom',
          'stInnerRect', 'roomOfPointIn', 'stRoomOf', 'stSideOf', 'stClampInRoom', 'stSegHitBox', 'stObstHit',
          'stLabelOverlap', 'stSymDraw', 'stDoorSvg', 'stWindowSvg', 'planRoomsSvg', 'roomOutsideLand',
          'roomClashName', 'stRoomBounds', 'roomArea', 'roomPerimeter', 'stDim', 'esc', 'stTapeSvg', 'symArt'],
    ['SYMS', 'SYM_DEFS', 'DOOR_KINDS2', 'WIN_KINDS2', 'ST_OBST', 'PLAN', 'ICON']);
  C.PLAN = { station: true };
  C.ST_OBST = [];
  const repSvg = C.repPlanSvg({ rooms: [rm], symbols: [] });
  ok('مخطط التقرير بيطلع SVG فيه الأوضة', /<svg class="repplan"/.test(repSvg) && /<rect/.test(repSvg), repSvg.slice(0, 80));
  ok('مخطط التقرير فاضي لو مفيش أوض', C.repPlanSvg({ rooms: [] }) === '');

  return { pass, fail };
}

module.exports = { run: runTests };
