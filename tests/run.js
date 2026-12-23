/* بيشغّل كل الاختبارات وبيوقف بكود خطأ لو أي واحد فشل — بيتشغل قبل أي نشر. */
'use strict';
const calc = require('./calc.test');
const pin = require('./pin.test');
const zip = require('./zip.test');

(async () => {
  console.log('— معادلات الورش —');
  const c = calc.run();
  console.log('— الـPIN —');
  const p = await pin.run();
  console.log('— النسخة الاحتياطية —');
  const z = await zip.run();
  const fail = c.fail + p.fail + z.fail;
  const pass = c.pass + p.pass + z.pass;
  console.log(`\nالإجمالي: ${pass} ناجح، ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})();
