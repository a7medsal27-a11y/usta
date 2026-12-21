# أسطى — تطبيق أندرويد (TWA)

الـAPK بيتبني على GitHub Actions، مش على أي جهاز: `android/ci-build.sh`.

- التطبيق ده **Trusted Web Activity**: بيشغّل نفس الموقع (https://a7medsal27-a11y.github.io/usta/) جوه محرك كروم نفسه، فالكاميرا والـ3D وWebXR شغالين زي المتصفح، ومفيش شريط متصفح.
- التحديثات: أي تعديل في الموقع بيوصله أول ما يفتح التطبيق. الـAPK نفسه بيتغير بس لو الأيقونة أو الاسم أو الصلاحيات اتغيرت.
- التوقيع: مفتاح في GitHub Secrets (`USTA_KEYSTORE_B64`). لازم يفضل نفسه، وإلا التحديث مش هيتسطّب فوق القديم.
- Digital Asset Links: `https://a7medsal27-a11y.github.io/.well-known/assetlinks.json` (ريبو `a7medsal27-a11y.github.io`)، والبصمة لازم تطابق شهادة التوقيع.
