/* اختبارات الـPIN: PBKDF2، الترحيل من النظام القديم، التأخير بعد المحاولات الغلط. */
'use strict';
const vm = require('vm');
const crypto = require('crypto');
const { bundle } = require('./extract');

const FNS = ['sha256Hex', 'utf8Bytes', 'num', 'hasNum', 'pinB64', 'pinUnB64', 'pinRand', 'pinRr', 'pinSha256', 'pinHmac',
  'pinPbkdf2Js', 'pinPbkdf2Native', 'pinKdf', 'pinLegacyHash', 'pinRec', 'pinSet', 'pinSave', 'pinCheck',
  'pinFailAll', 'pinFailGet', 'pinFailSet', 'pinWaitLeft', 'pinFailHit', 'pinFailClear', 'pinNorm', 'pinOkDigits'];
const VARS = ['PIN_MIN', 'PIN_TRIES', 'PIN_WAIT_MS', 'PIN_ITER', 'PIN_FAIL_KEY',
  'ADMIN_PIN_KEY', 'ADMIN_SALT', 'USER_PIN_KEY', 'USER_SALT', 'PIN_SHAK'];

function fakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    _map: m,
  };
}

function load() {
  const code = bundle(FNS, VARS);
  const ctx = {
    console, Math, String, Number, Array, Object, JSON, parseFloat, parseInt, isNaN, Promise,
    Uint8Array, Int32Array, TextEncoder, Date, btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    localStorage: fakeStorage(),
    crypto: crypto.webcrypto,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  ctx.PIN_ITER = 2000;   /* الاختبار مش محتاج ٢١٠ ألف لفة */
  return ctx;
}

const cases = [];
function test(name, fn) { cases.push({ name, fn }); }
function assert(cond, msg) { if (!cond) throw new Error(msg); }

test('PBKDF2 بالجافاسكريبت = PBKDF2 الأصلي (نفس المفتاح)', async (ctx) => {
  const salt = ctx.pinRand(16);
  const js = Buffer.from(ctx.pinPbkdf2Js('123456', salt, 1000));
  const native = crypto.pbkdf2Sync('123456', Buffer.from(salt), 1000, 32, 'sha256');
  assert(js.equals(native), 'ناتج PBKDF2 بالجافاسكريبت مش زي الأصلي');
});

test('حفظ PIN جديد والتحقق منه', async (ctx) => {
  const ok = await ctx.pinSave(ctx.ADMIN_PIN_KEY, '123456');
  assert(ok, 'الحفظ فشل');
  const rec = ctx.pinRec(ctx.ADMIN_PIN_KEY);
  assert(rec && rec.v === 2, 'السجل مش نسخة ٢');
  assert(rec.salt && rec.salt.length >= 20, 'مفيش ملح عشوائي');
  assert(rec.iter === ctx.PIN_ITER, 'عدد اللفات مش متسجل');
  assert(await ctx.pinCheck(ctx.ADMIN_PIN_KEY, ctx.ADMIN_SALT, '123456') === true, 'PIN صح اترفض');
  assert(await ctx.pinCheck(ctx.ADMIN_PIN_KEY, ctx.ADMIN_SALT, '123457') === false, 'PIN غلط اتقبل');
});

test('ملح عشوائي مختلف لكل جهاز (نفس الـPIN ⇒ بصمة مختلفة)', async (ctx) => {
  await ctx.pinSave(ctx.ADMIN_PIN_KEY, '123456');
  const a = ctx.pinRec(ctx.ADMIN_PIN_KEY).hash;
  ctx.localStorage._map.clear();
  await ctx.pinSave(ctx.ADMIN_PIN_KEY, '123456');
  const b = ctx.pinRec(ctx.ADMIN_PIN_KEY).hash;
  assert(a !== b, 'نفس البصمة — الملح مش عشوائي');
});

test('ترحيل الـPIN القديم (SHA-256 بملح ثابت) — ما يقفلش حد بره التطبيق', async (ctx) => {
  const legacy = ctx.sha256Hex(ctx.ADMIN_SALT + '1234');
  ctx.localStorage.setItem(ctx.ADMIN_PIN_KEY, legacy);
  assert(ctx.pinRec(ctx.ADMIN_PIN_KEY).v === 1, 'السجل القديم مش متعرف عليه');
  const ok = await ctx.pinCheck(ctx.ADMIN_PIN_KEY, ctx.ADMIN_SALT, '1234');
  assert(ok === true, 'الـPIN القديم اترفض');
  const after = ctx.pinRec(ctx.ADMIN_PIN_KEY);
  assert(after.v === 2, 'الترحيل مش حصل — لسه نسخة ١');
  assert(after.len === 4, 'طول الـPIN القديم مش متسجل');
  assert(await ctx.pinCheck(ctx.ADMIN_PIN_KEY, ctx.ADMIN_SALT, '1234') === true, 'الـPIN بعد الترحيل اترفض');
  assert(await ctx.pinCheck(ctx.ADMIN_PIN_KEY, ctx.ADMIN_SALT, '12345') === false, 'PIN غلط اتقبل بعد الترحيل');
});

test('PIN قديم غلط ما بيترحلش', async (ctx) => {
  const legacy = ctx.sha256Hex(ctx.ADMIN_SALT + '1234');
  ctx.localStorage.setItem(ctx.ADMIN_PIN_KEY, legacy);
  assert(await ctx.pinCheck(ctx.ADMIN_PIN_KEY, ctx.ADMIN_SALT, '9999') === false, 'PIN غلط اتقبل');
  assert(ctx.pinRec(ctx.ADMIN_PIN_KEY).v === 1, 'الترحيل حصل مع PIN غلط');
});

test('التأخير بعد ٥ محاولات غلط', (ctx) => {
  ctx.pinFailClear('admin');
  for (let i = 0; i < 4; i++) {
    ctx.pinFailHit('admin');
    assert(ctx.pinWaitLeft('admin') === 0, 'اتأخر قبل ٥ محاولات');
  }
  ctx.pinFailHit('admin');
  assert(ctx.pinWaitLeft('admin') > 0, 'مفيش تأخير بعد ٥ محاولات');
  assert(ctx.pinWaitLeft('admin') <= 60, 'التأخير أطول من دقيقة');
  ctx.pinFailClear('admin');
  assert(ctx.pinWaitLeft('admin') === 0, 'التأخير مش بيتشال');
});

test('التأخير لكل دور لوحده', (ctx) => {
  ctx.pinFailClear('admin'); ctx.pinFailClear('user');
  for (let i = 0; i < 5; i++) ctx.pinFailHit('admin');
  assert(ctx.pinWaitLeft('admin') > 0, 'الأدمن مش متأخر');
  assert(ctx.pinWaitLeft('user') === 0, 'الصنايعي اتأخر بسبب محاولات الأدمن');
});

test('قواعد الـPIN الجديد: ٦ أرقام على الأقل وأرقام بس', (ctx) => {
  assert(ctx.pinOkDigits('12345') === false, '٥ أرقام اتقبلوا');
  assert(ctx.pinOkDigits('123456') === true, '٦ أرقام اترفضوا');
  assert(ctx.pinOkDigits('12345a') === false, 'حروف اتقبلت');
  assert(ctx.pinOkDigits('١٢٣٤٥٦') === true, 'الأرقام العربية اترفضت');
  assert(ctx.pinNorm('١٢٣٤٥٦') === '123456', 'التحويل من العربي غلط');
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
    console.log(`pin: ${r.pass} ناجح، ${r.fail} فاشل`);
    process.exit(r.fail ? 1 : 0);
  });
}
