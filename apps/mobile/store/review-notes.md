# Mağaza inceleme notu (App Store Connect → App Review Information)

> Bu dosyada GERÇEK hesap bilgisi YOK. Kullanıcı adı, şifre ve PIN'i
> App Store Connect / Play Console'daki inceleme alanına elle yazın;
> repoya yazmayın (CI'da gitleaks var).

## İnceleyiciye not (İngilizce — App Store Connect "Notes" alanına)

İZ is a study-tracking app used by private tutors/coaches, their students
and the students' parents. Teachers can create an account in the app; student
and parent accounts are created by their teacher.

Teachers can buy an auto-renewable subscription (5, 10 or 20 students,
monthly or yearly) with In-App Purchase: "Daha" (More) → "Planım" (My plan).
"Satın alımı geri yükle" on the same screen restores purchases. Students and
parents never see prices or plans. New teacher accounts start with a free
7-day trial that needs no payment details. The same subscription also works
in our web panel.

Sign-in has two tabs on the login screen:

- **Teacher ("Öğretmen")**: e-mail + password.
- **Student / Parent ("Öğrenci / Veli")**: username + 6-digit PIN issued by
  the teacher.

Demo accounts (all in a test workspace with sample data):

| Role | Tab | Username / e-mail | Password / PIN |
|---|---|---|---|
| Teacher | Öğretmen | `<öğretmen e-postası>` | `<şifre>` |
| Student | Öğrenci / Veli | `<öğrenci kullanıcı adı>` | `<6 haneli PIN>` |
| Parent | Öğrenci / Veli | `<veli kullanıcı adı>` | `<6 haneli PIN>` |

What to try:

1. Teacher: "Bugün" (today), "Öğrenciler" (students) → open a student →
   "Ödev ver" (assign homework from a book), "Onaylar" (approve submitted
   work), "Giriş bilgileri" (issue a student/parent login).
2. Student: "Ödevler" → "Hepsini bitirdim" (submit work), "Hatalar" →
   "Hata ekle" (add a mistake with a photo from the library).
3. Parent: weekly summary, book progress, lesson payments (view only; the
   parent can report a payment made to the teacher outside the app).

Lesson payments shown to parents are fees for real-world private lessons
between the parent and the teacher (Guideline 3.1.3(d)/(e)); the app does
not process those payments.

Account deletion: Profile/Account → "Hesabımı sil" (in-app request).

## Hazırlık listesi (göndermeden önce)

- [x] Test çalışma alanında **iki aşamalı doğrulaması KAPALI** bir öğretmen
      hesabı (inceleyici doğrulayıcı kodu üretemez). Bugünkü test hesabı A'da
      MFA açık; B (`burak@…`) uygun.
- [x] Bu öğretmenden bir öğrenci ve bir veli girişi oluşturun
      (Öğrenci sayfası → Giriş bilgileri). PIN yalnız o an görünür.
- [x] Örnek veri: en az bir kitap ataması, açık bir ödev, bir onay bekleyen
      teslim, bir hata kaydı.
- [x] Vercel'de `STUDENT_LOGIN_SECRET` ve `STUDENT_LOGIN_EMAIL_DOMAIN`
      (canlıda doğrulandı, 17.12.2026).
- [x] EAS ortam değişkenleri (`production`, 17.12.2026'da doğrulandı): `EXPO_PUBLIC_SUPABASE_URL`,
      `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_URL`,
      `EXPO_PUBLIC_EAS_PROJECT_ID`, `EXPO_PUBLIC_SENTRY_DSN`.
- [ ] Mağaza metni: `store.config.json` (App Store, `npx eas-cli metadata:push`)
      ve `store/play-listing.tr.json` (Play Console'a elle).
- [ ] Telif satırı (`store.config.json` → `copyright`) şirket/şahıs adıyla.
- [ ] App Privacy / Data Safety formları: `store/privacy-answers.md`.

> Demo hesaplar (17.12.2026, Burak test alanı): öğretmen = test hesabı B;
> öğrenci "Demo Öğrenci" ve veli "Demo Veli" kullanıcı adı + PIN ile.
> PIN'ler repoda DEĞİL; App Store Connect'e elle girilir.
