# Maestro akışları (mobile-app-plan §16, P2)

Üç rolün ilk açılış → tanıtım → giriş → ana sekme akışı; P3: `teacher-students.yaml`; P5: `parent-tour.yaml` (salt okunur, veri yazmaz); (öğrenci ekle/düzenle/arşivle — **veri yazar**, `--exclude-tags writes-data` ile atlanır). Hesap bilgisi
repoda YOK; ortam değişkeniyle verilir ve yalnız **test hesapları**
kullanılır (staging Supabase gelene kadar üretimde gerçek hesapla
çalıştırmayın).

```sh
# Kurulum (bir kez): https://maestro.dev → resmi kurulum yönergesi
maestro test .maestro/ \
  -e APP_ID=com.matematiginmuhendisi.iz.dev \
  -e TEACHER_EMAIL=… -e TEACHER_PASSWORD=… \
  -e STUDENT_USERNAME=… -e STUDENT_PIN=… \
  -e PARENT_USERNAME=… -e PARENT_PIN=…
```

Ayrıntı ekranında sekme çubuğu yoktur; geri dönmek için `ortak/geri.yaml`
kullanılır (iki platformda da çalışır).

`clearState: true` her akışta uygulama verisini siler (tanıtım yeniden
görünür). iOS Keychain'deki oturum `clearKeychain: true` ile silinir.
