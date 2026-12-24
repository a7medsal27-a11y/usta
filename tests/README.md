# اختبارات أسطى

بتشتغل على الكود اللي في `index.html` نفسه — بتقرا الدوال منه، مش نسخة تانية.

```bash
node tests/run.js          # الكل
node tests/calc.test.js    # معادلات الورش الخمسة
node tests/pin.test.js     # الـPIN والترحيل والتأخير
node tests/zip.test.js     # النسخة الاحتياطية والدمج
node tests/layout.test.js  # رص الأوض كشقة واحدة
node tests/migrate.test.js # ترحيل مشروع قديم من غير ما بياناته تتغير
```

لازم كلها تعدي قبل أي نشر. لو فشل اختبار، الكود مش بيتنشر.
