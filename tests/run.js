/* بيشغّل كل الاختبارات وبيوقف بكود خطأ لو أي واحد فشل — بيتشغل قبل أي نشر. */
'use strict';
const calc = require('./calc.test');
const pin = require('./pin.test');
const zip = require('./zip.test');
const layout = require('./layout.test');
const migrate = require('./migrate.test');
const save = require('./save.test');
const fixes = require('./fixes.test');
const stageA = require('./stage-a.test');

(async () => {
  console.log('— معادلات الورش —');
  const c = calc.run();
  console.log('— الـPIN —');
  const p = await pin.run();
  console.log('— النسخة الاحتياطية —');
  const z = await zip.run();
  console.log('— رص الأوض —');
  const l = layout.run();
  console.log('— الترحيل —');
  const m = migrate.run();
  console.log('— حفظ المشروع —');
  const sv = save.run();
  console.log('— إصلاحات ١.٥٣ —');
  const fx = fixes.run();
  console.log('— المرحلة أ ١.٥٤ —');
  const sa = stageA.run();
  const fail = c.fail + p.fail + z.fail + l.fail + m.fail + sv.fail + fx.fail + sa.fail;
  const pass = c.pass + p.pass + z.pass + l.pass + m.pass + sv.pass + fx.pass + sa.pass;
  console.log(`\nالإجمالي: ${pass} ناجح، ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})();
