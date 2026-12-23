/* اختبارات النسخة الاحتياطية: بناء وقراءة الـZIP، فحص التلف، وفحص المحتوى قبل الاسترجاع، والدمج. */
'use strict';
const vm = require('vm');
const { bundle } = require('./extract');

const FNS = ['crcTable', 'crc32', 'zipBuild', 'zipParse', 'backupCheckData', 'backupCheckPhoto',
  'mergeBackup', 'num', 'hasNum', 'photoMetaIndex'];
const VARS = ['CRC_T', 'ZIP_MAX_FILES', 'ZIP_MAX_BYTES', 'PHOTO_MAX_BYTES'];

function load() {
  const code = bundle(FNS, VARS);
  const ctx = {
    console, Math, String, Number, Array, Object, JSON, parseFloat, isNaN, Promise,
    Uint8Array, Uint32Array, Int32Array, DataView, TextEncoder, TextDecoder, Blob, Date, RegExp,
    DB: null,
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  ctx.ZIP_MAX_FILES = 5000; ctx.ZIP_MAX_BYTES = 400 * 1024 * 1024; ctx.PHOTO_MAX_BYTES = 15 * 1024 * 1024;
  return ctx;
}

const enc = new TextEncoder();
function jpegBytes(n) {
  const b = new Uint8Array(n);
  b[0] = 0xFF; b[1] = 0xD8; b[2] = 0xFF; b[3] = 0xE0;
  for (let i = 4; i < n; i++) b[i] = (i * 37) & 255;
  return b;
}
async function toBuf(blob) { return await blob.arrayBuffer(); }
function ab(buf) { return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength); }

const cases = [];
function test(name, fn) { cases.push({ name, fn }); }
function assert(c, m) { if (!c) throw new Error(m); }
function throws(fn, re, msg) {
  try { fn(); } catch (e) { assert(re.test(e.message), msg + ' — رسالة غلط: ' + e.message); return; }
  throw new Error(msg + ' — مفيش خطأ أصلاً');
}

test('ZIP: بناء وقراءة ملف فيه بيانات وصورة', async (ctx) => {
  const json = enc.encode(JSON.stringify({ app: 'usta', db: { jobs: [] } }));
  const img = jpegBytes(2048);
  const blob = ctx.zipBuild([{ name: 'usta.json', data: json }, { name: 'photos/p1.jpg', data: img }]);
  const entries = ctx.zipParse(await toBuf(blob));
  assert(entries.length === 2, 'عدد الملفات غلط: ' + entries.length);
  assert(entries[0].name === 'usta.json', 'اسم أول ملف غلط');
  assert(Buffer.from(entries[1].data).equals(Buffer.from(img)), 'الصورة رجعت مختلفة');
});

test('ZIP: بايت بايظ في البيانات بيتكشف (CRC)', async (ctx) => {
  const json = enc.encode(JSON.stringify({ app: 'usta', db: { jobs: [] } }));
  const blob = ctx.zipBuild([{ name: 'usta.json', data: json }]);
  const buf = Buffer.from(await toBuf(blob));
  buf[45] ^= 0xFF;   /* جوه بيانات الملف (بعد رأس ٣٠ بايت + اسم ٩ بايت) */
  throws(() => ctx.zipParse(ab(buf)), /تالف/, 'التلف مش اتكشف');
});

test('ZIP: ملف مقطوع بيترفض', async (ctx) => {
  const json = enc.encode('{"app":"usta"}');
  const blob = ctx.zipBuild([{ name: 'usta.json', data: json }]);
  const buf = Buffer.from(await toBuf(blob));
  throws(() => ctx.zipParse(ab(buf.subarray(0, buf.length - 10))), /ZIP|مقطوع|تالف/, 'الملف المقطوع عدى');
});

test('ZIP: اسم ملف فيه .. بيترفض', async (ctx) => {
  const blob = ctx.zipBuild([{ name: '../evil.json', data: enc.encode('{}') }]);
  const bad = await toBuf(blob);
  throws(() => ctx.zipParse(bad), /غريب/, 'مسار خارج المجلد عدى');
});

test('ZIP: ملف مضغوط (method 8) بيترفض', async (ctx) => {
  const blob = ctx.zipBuild([{ name: 'usta.json', data: enc.encode('{"a":1}') }]);
  const buf = Buffer.from(await toBuf(blob));
  buf.writeUInt16LE(8, 8);    /* local header method */
  /* مركز الدليل: بنلاقي توقيعه ونعدّل الطريقة */
  for (let i = 0; i < buf.length - 4; i++) {
    if (buf.readUInt32LE(i) === 0x02014b50) { buf.writeUInt16LE(8, i + 10); break; }
  }
  throws(() => ctx.zipParse(ab(buf)), /مضغوط/, 'المضغوط عدى');
});

test('فحص البيانات: ملف سليم بيعدي', (ctx) => {
  const ok = ctx.backupCheckData({ app: 'usta', db: { jobs: [{ id: 'j1', rooms: [{ id: 'r1', w: 3, d: 2 }] }], workers: [] } });
  assert(ok.ok, 'ملف سليم اترفض: ' + ok.problems.join('، '));
});

test('فحص البيانات: من غير مشاريع بيترفض', (ctx) => {
  const bad = ctx.backupCheckData({ app: 'usta', db: { workers: [] } });
  assert(!bad.ok, 'ملف من غير مشاريع عدى');
});

test('فحص البيانات: مشروع من غير id بيترفض', (ctx) => {
  const bad = ctx.backupCheckData({ app: 'usta', db: { jobs: [{ title: 'من غير رقم' }] } });
  assert(!bad.ok, 'مشروع من غير id عدى');
});

test('فحص البيانات: workers مش قايمة بيترفض', (ctx) => {
  const bad = ctx.backupCheckData({ app: 'usta', db: { jobs: [], workers: 'x' } });
  assert(!bad.ok, 'workers الغلط عدى');
});

test('فحص الصور: JPG بحجم منطقي بيعدي، والفاضي/الغلط بيترفض', (ctx) => {
  const good = ctx.backupCheckPhoto({ name: 'photos/p1.jpg', data: jpegBytes(4096) });
  assert(good.ok && good.id === 'p1', 'صورة سليمة اترفضت');
  const empty = ctx.backupCheckPhoto({ name: 'photos/p2.jpg', data: new Uint8Array(10) });
  assert(!empty.ok, 'صورة فاضية عدت');
  const png = ctx.backupCheckPhoto({ name: 'photos/p3.jpg', data: new Uint8Array(4096) });
  assert(!png.ok, 'ملف مش JPG عدى');
  const weird = ctx.backupCheckPhoto({ name: 'photos/../../etc.jpg', data: jpegBytes(4096) });
  assert(!weird.ok, 'اسم صورة فيه .. عدى');
});

test('الدمج: بيضيف الجديد وما بيكتبش فوق الموجود', (ctx) => {
  ctx.DB = { jobs: [{ id: 'j1', title: 'الاسم القديم', clientName: 'عميل قديم', payments: [{ id: 'p1', amount: 100 }], notes: [{ id: 'n1', text: 'نوتة قديمة' }] }], workers: [], templates: [], accounts: [], att: {}, prices: {} };
  const st = ctx.mergeBackup({
    jobs: [
      { id: 'j1', title: 'اسم جديد', clientName: 'عميل جديد', address: 'عنوان جديد', payments: [{ id: 'p2', amount: 50 }], notes: [{ id: 'n2', text: 'نوتة جديدة' }] },
      { id: 'j2', title: 'مشروع جديد' },
    ],
    workers: [{ id: 'w1', name: 'عامل' }],
  });
  const j1 = ctx.DB.jobs.find((j) => j.id === 'j1');
  assert(j1.title === 'الاسم القديم', 'الاسم القديم اتكتب عليه');
  assert(j1.clientName === 'عميل قديم', 'اسم العميل القديم اتكتب عليه');
  assert(j1.address === 'عنوان جديد', 'الحقل الفاضي ما اتملاش');
  assert(j1.payments.length === 2, 'الدفعة الجديدة ما اتضافتش');
  assert(j1.notes.length === 2, 'النوتة الجديدة ما اتضافتش');
  assert(ctx.DB.jobs.length === 2, 'المشروع الجديد ما اتضافش');
  assert(st.jobs === 1 && st.jobsMerged === 1, 'عدّاد الدمج غلط');
  assert(ctx.DB.workers.length === 1, 'العامل ما اتضافش');
});

test('الدمج: نفس الدفعة مرتين ما بتتكررش', (ctx) => {
  ctx.DB = { jobs: [{ id: 'j1', payments: [{ id: 'p1', amount: 100 }], notes: [] }], workers: [], templates: [], accounts: [], att: {}, prices: {} };
  ctx.mergeBackup({ jobs: [{ id: 'j1', payments: [{ id: 'p1', amount: 100 }], notes: [] }] });
  assert(ctx.DB.jobs[0].payments.length === 1, 'الدفعة اتكررت');
});

async function run() {
  const ctx = load();
  let pass = 0; const fails = [];
  for (const c of cases) {
    try { await c.fn(ctx); pass++; console.log('  ✔ ' + c.name); }
    catch (e) { fails.push({ name: c.name, err: e.message }); console.log('  ✘ ' + c.name + ' — ' + e.message); }
  }
  return { pass, fail: fails.length, fails };
}

module.exports = { run };
if (require.main === module) {
  run().then((r) => {
    console.log(`zip: ${r.pass} ناجح، ${r.fail} فاشل`);
    process.exit(r.fail ? 1 : 0);
  });
}
