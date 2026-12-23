# Koçluk Takip Sistemi — Uygulama Dokümantasyonu

> Özel ders öğretmenleri için Excel'in yerini alan, rol tabanlı ve mobil uyumlu bir SaaS web uygulaması. Öğretmen–öğrenci–veli üçgeninde kitap, test ve ödev takibini tek platformda toplar.

---

## 1. Uygulama Ne İşe Yarar?

Bir özel ders öğretmeni tipik olarak 15–20 öğrenciyi ayrı ayrı Excel dosyalarında takip eder: hangi kitabı işliyorlar, hangi testleri çözdüler, bu haftanın ödevi ne, veliye ne bildirilecek. Bu süreç zahmetli ve hataya açıktır.

Bu uygulama o defteri dijitalleştirir:

- **Öğretmen** kitap havuzu oluşturur, öğrenci ekler, kitap atar, ödev verir ve tüm sınıfın ilerlemesini tek ekrandan izler.
- **Öğrenci** kendi paneline girer, verilen ödevleri görür, çözdüğü testleri "tamamladım" olarak işaretler.
- **Veli** salt-okunur bir özet panelden çocuğunun ilerlemesini ve ödev durumunu takip eder.

Herkes davet linkiyle sisteme katılır; kimse birbirinin verisini göremez.

---

## 2. Roller ve Yetkiler

| Rol | Ne Yapar | Erişim |
|-----|----------|--------|
| **Owner / Teacher** | Kitap havuzu, öğrenci, dönem, ödev yönetimi; tüm ilerlemeyi görür | Tam yetki (çalışma alanı sahibi) |
| **Assistant** | (Şema hazır) Öğretmene yardımcı rol | Sınırlı yönetim |
| **Student** | Ödevlerini görür, test tamamlama işaretler / geri alır | Sadece kendi verisi |
| **Parent** | Çocuğunun özetini görür | Salt-okunur |

Roller `workspace_members` tablosunda tutulur. Öğretmen kayıt olduğunda kendisi için iki üyelik satırı oluşur (`owner` + `teacher`).

---

## 3. Temel Kavramlar (Veri Modeli)

Uygulama **çalışma alanı (workspace)** merkezlidir — her öğretmenin izole bir alanı vardır ve tüm veriler `workspace_id` ile ayrılır.

```
Workspace (çalışma alanı)
├── Academic Term (eğitim dönemi: örn. "2025-2026 Güz")
├── Students (öğrenciler)  ──┐
├── Books (kitap havuzu)     │
│   ├── Sections (üniteler)  │
│   └── Tests (testler)      │
├── Student Book Assignments (öğrenciye kitap atama) ◄─┘
├── Homework Batches (ödev paketleri)
│   └── Homework Items (paket içindeki tekil testler)
├── Test Completions (test tamamlama kayıtları)
├── Parent–Student Links (veli-öğrenci bağı)
└── Invitations (davet linkleri)
```

### Kilit tablolar
- **books → book_sections → book_tests**: Bir kitap ünitelere, üniteler tekil birimlere ayrılır. İlerleme takibinin en küçük birimi bir "birim"dir: test takipli kitapta bir test, **sayfa takipli kitapta tek bir fiziksel sayfa** (R4/022). Sayfa = satır olduğu için aynı sayfa iki kez sayılamaz ve bölüm yüzdesi (43/56 = %77) doğrudan satır sayımından çıkar.
- **student_book_targets**: Bir kitap atamasının tek aktif hedefi — başlangıç/bitiş tarihi + kapsam (`whole_book` / `sections` / `units`). Plan matematiği kitabın tamamı yerine bu kapsamdan beslenir.
- **video_watch_marks**: Kitap veya bölüm videosunun "izledim" işareti. Video plan temposuna **dahil değildir** ve öğretmen onayı gerektirmez.
- **student_book_assignments**: Bir kitabı bir öğrenciye, bir döneme bağlar (başlangıç/hedef bitiş tarihiyle).
- **homework_batches / homework_items**: Öğretmen bir "ödev paketi" oluşturur (son teslim tarihli), içine birden çok test koyar. Öğrenci her testi tek tek tamamlar.
- **test_completions**: Bir testin tamamlanmasının kalıcı kaydı. `source` alanı ödevden mi manuel mi geldiğini tutar. Kısmi benzersiz indeks sayesinde bir (atama, test) çiftinin yalnızca **tek bir aktif tamamlaması** olabilir; geri alma (`reverted`) desteklenir.

### Sınav türleri ve kitap havuzu
Öğrenciler `TYT / AYT` ile etiketlenir. Kitaplar R4'ten itibaren **seviye / sınav türü** (`9-12. Sınıf, TYT, AYT, TYT+AYT, LGS, ALES, DGS`) taşır; eski `exam_type` kolonu geriye dönük uyum için korunur ve `derive_exam_type` ile bundan türetilir.

Kitap havuzu **dönemden bağımsızdır** (021): `books.academic_term_id` opsiyoneldir, dönem bağı yalnızca öğrenciye atama anında (`student_book_assignments`) anlamlıdır. Aynı kitabın 2025 ve 2026 baskısı ayrı kayıtlardır (`edition_year`); `duplicate_book_as_edition` eski kaydı ezmeden yeni baskı üretir.

---

## 4. Özellikler (Ekran Ekran)

### Öğretmen Paneli
- **Dashboard** — Tüm öğrencilerin genel bakış tablosu, risk durumu göstergesiyle.
- **Eğitim dönemleri (Terms)** — Dönem oluşturma/yönetme (taslak / aktif / tamamlandı / arşiv).
- **Kitap havuzu** — Arama + ders / seviye-sınav / yayın / baskı yılı / takip türü filtreleriyle 100+ kaynağı taşıyan kalıcı kütüphane; tek işlemde bölüm + birim yapısıyla kitap oluşturma (`create_book_with_sections_and_tests` RPC). `/teacher/books/export` ile CSV/JSON yedek.
- **Kitap detay / düzenleme** — Kitabın bölüm/birim ağacı, meta veri düzenleme, sayfa kitaplarında "Bölüm + sf. 1-56" girişi (`create_page_section`), yeni baskı oluşturma.
- **Kitap Haritası** — Test kitaplarında bölüm × test matrisi; sayfa kitaplarında bölüm bazlı tablo (Kapsam / Tamamlanan / Ödevde-Onay / Kalan / %). Kalan aralıklar onaylı sayfalardan otomatik türetilir.
- **Hedef** — Öğrenci-kitap başına tek aktif hedef: tarih aralığı + kapsam (tüm kitap / seçili bölümler). Kapsam değişince plan matematiği yeniden hesaplanır.
- **Öğrenci listesi** — Risk durumu rozetleriyle öğrenciler.
- **Öğrenci oluşturma / detay** — Sekmeli görünüm: Kitaplar / Ödevler / Veliler.
- **Kitap atama** — Öğrenciye dönem bazlı kitap atama dialoğu.
- **Haftalık Plan / Ödev oluşturma (HomeworkBuilder)** — Atanmış kitaplardan test veya sayfa aralığı (`1-36, 42-48`) seçip son teslim tarihli ödev paketi kurma; taslak otomatik kaydedilir. "Ödev metnini kopyala" test + sayfa + video görevlerini tek, sıkıştırılmış WhatsApp mesajına çevirir (`1,2,3,4,5. Test → 1-5. Test`).
- **Davet oluşturma** — Öğrenci veya veli için tek kullanımlık, süreli, e-postaya bağlı davet linki.
- **Öğrenci ilerleme raporu** — `/teacher/students/[id]/report`, mevcut görünümlerden üretilen yazdırılabilir/PDF rapor.

### Öğrenci Paneli
- Kişisel ödev listesi; her test için **"Tamamladım / Geri Al"** aksiyonu.
- Atanmış kitaplarda salt okunur Kitap Haritası, tempo şeridi ve ilerleme görünümü.
- Video kaynakları: bağlantı + öğretmen onayı gerektirmeyen **"İzledim"** işareti.

### Veli Paneli
- Çocuğun ilerleme ve ödev durumunun salt-okunur zengin özeti.

### Davet Akışı
- `/invite/[token]` — Davet linkini kabul etme sayfası; kayıt/giriş sonrası ilgili role otomatik bağlama.

### Pazarlama / Demo
- Landing sayfası (hero, özellikler, nasıl çalışır, istatistikler, footer).
- `/demo` — Öğretmen/öğrenci/veli panellerini sekmeli canlı önizleyen interaktif demo.

---

## 5. Raporlama Görünümleri (DB Views)

Ağır sorgular veritabanı görünümlerine taşınmıştır:

- **student_book_progress_view** — Öğrenci başına kitap ilerlemesi (% tamamlanma).
- **student_weekly_homework_summary_view** — Haftalık ödev özeti.
- **teacher_student_overview_view** — Öğretmen dashboard'unun beslediği genel bakış.

### İş mantığı RPC fonksiyonları
`create_teacher_workspace`, `create_book_with_sections_and_tests`, `assign_book_to_student`, `create_homework_batch`, `mark_homework_item_completed`, `revert_homework_item_completion`, `accept_invitation` — Çok adımlı işlemler atomik olsun ve RLS'i güvenli aşsın diye sunucu tarafı fonksiyonlara alınmıştır.

---

## 6. Teknik Mimari

| Katman | Teknoloji |
|--------|-----------|
| Framework | Next.js 15.5 (App Router) + React 18 + TypeScript |
| Stil | Tailwind CSS v4 + shadcn/ui (base-nova, `@base-ui/react` primitifleri) |
| Backend / DB | Supabase (Auth + PostgreSQL + RLS + RPC) |
| Formlar | react-hook-form + Zod v4 + `@hookform/resolvers` v5 |
| UI yardımcıları | lucide-react (ikon), sonner (toast), TanStack Query |
| Deploy | Vercel |

### Mimari ilkeler
- **Server Actions** ile mutasyonlar (`actions.ts` dosyaları); tüm girdiler sunucuda **Zod ile** doğrulanır (`lib/validation.ts`).
- **Row Level Security (RLS)** her tabloda; veri izolasyonu `workspace_id` üzerinden. Öğrenci/veli okuma izni `is_student_self` ve `is_parent_of_student` yardımcılarıyla verilir.
- **Saf mantık modülleri** (`lib/`): `plan-pace` (tempo/plan çizgisi), `plan-scope` (hedef kapsamı), `page-ranges` (aralık birleşimi/farkı), `share-text` (WhatsApp metni), `homework-status` (durum türetme), `book-map` (harita yükleyici). Her biri tek sorumluluk taşır ve birim testlidir; UI katmanı kendi kopyasını üretmez.
- **Middleware** (`middleware.ts`) ile rota koruması; `/api/health` gibi public rotalar hariç.
- Ham veritabanı hataları kullanıcıya sızmaz — Türkçe'ye çevrilir (`lib/auth-errors.ts`).
- Hata gözlemlenebilirliği: `lib/observability.ts` `reportError` dikişi + error boundary'ler.

### Dosya yapısı
```
app/(auth)/          login, register, actions
app/(dashboard)/
  teacher/           dashboard, terms, books, students, report
  student/           panel, homework-list, actions
  parent/            salt-okunur panel
app/invite/[token]/  davet kabul
app/demo/            interaktif demo
app/api/health/      health check
components/          teacher | student | parent | shared | ui | marketing
lib/                 workspace, invite, validation, auth-errors, observability, supabase/
supabase/migrations/ 001–077
```

---

## 7. Güvenlik ve Kalite

- **Güvenlik:** Sunucu tarafı Zod doğrulaması, RLS izolasyonu, ID doğrulama, davetlerin e-postaya bağlanması (`008`), hata mesajı sızıntısının kapatılması, savunmacı sorgu limitleri.
- **Testler:** Vitest v3 ile `tests/` altında birim testleri; Playwright ile `e2e/smoke.spec.ts` uçtan uca duman testi (prod build'e karşı geçiyor).
- **CI:** GitHub Actions — `typecheck` + `test` + `build`.
- **Erişilebilirlik/Mobil:** Sidebar a11y (aria-current/expanded, Escape ile mobil menü kapatma), mobil uyumlu düzen.

### Komutlar
```bash
npm run dev        # geliştirme sunucusu
npm run build      # üretim derlemesi
npm run typecheck  # tsc --noEmit
npm run test       # vitest run
npm run e2e        # playwright
```

---

## 8. Mevcut Durum

MVP ve MVP sonrası kalite fazları (P1–P4) **tamamlandı**: kimlik doğrulama, üç rolün panelleri, kitap/ödev/test takibi, davet akışı, ilerleme raporu, testler ve CI kuruludur.

R2–R7 revizyonları uygulanmıştır: durum etiketleri (R2), Kitap Haritası + haftalık plan çalışma masası (R3), kitap havuzu ölçekleme + sayfa bazlı takip + hedef kapsamı + video + WhatsApp çıktısı (R4), öğrenci kaynak planı + müfredat akışı + koruma havuzu (R5), gerçek kullanım ve kaynak yönetimi (R6), kitap havuzu yapısı + tek Kitap Haritası (R7). 77 veritabanı migration'ı çalıştırılmıştır (001–077; 074–077 R7 / Site Testi 04–05).

### R7 — Kitap Havuzu yapısı ve tek Kitap Haritası

**Kaynak → Parça → Bölüm (042).** MÖF, Kondisyon, AllStar gibi fasiküllü kaynaklar artık ayrı kitap açılmadan tek kaynağın altında durur: `book_parts` tablosu + `book_sections.part_id`. Parça bir **gruplama katmanıdır**, takip birimi değildir — öğrencide tek plan ve tek toplam ilerleme yüzdesi korunur. R6-17'nin serbest metin `group_label`/`theme_label` alanları UI'dan kaldırıldı; kolonlar ve verileri **duruyor** (kör otomasyonla dönüştürülmedi), düzenleme ekranında "eski etiket" ipucu olarak görünür.

**Kaynak Türü ve Kaynak Yapısı (042).** `books.resource_type` (Soru Bankası, Video Destekli Defter, Kamp Kitabı, …) yalnız sınıflama, filtre ve kart etiketidir; hiçbir hesaba girmez ve aynı türden ikinci kitabı engellemez. `books.structure_kind` = `single` | `multi`.

**Takip türü beşe çıktı:** `test | page | section | step | trial`. Yeni tür ≠ yeni tablo — her birim yine bir `book_tests` satırıdır (022); değişen yalnız birimin adıdır (`lib/unit-labels.ts`).

**Video Desteği → Video Kullanımı.** Soru bankasının çözüm videosu ile VDD'nin ders akışı ayrıldı: `none | solution_videos | video_course | mixed`. Eski `book`/`section` değerleri geçerli kalır ve listede "(eski)" olarak görünür.

**0 ilerlemeli kaynakta yapı kilidi açıldı.** Tek ölçüt `book_has_progress()`: kaynakta ödev veya aktif tamamlama kaydı yoksa takip türü (`set_book_tracking_mode`) ve bölüm sayfa aralığı (`set_section_page_range`) düzeltilebilir. İlerleme başladıysa yapısal alanlar kilitli kalır, isim/açıklama/video düzenlenebilir. Yeni Kitap formunda **Enter artık kaydetmez**.

**Müfredat eşleştirmesi (043).** Bölüm birden fazla konuya bağlanabilir (`book_section_topics`); liste kitabın ders + seviye/sınav bilgisine göre filtrelenir ve aranabilir çoklu seçimle sunulur (`components/shared/topic-multi-select.tsx`). `book_sections.topic_id` **birincil eşleme** olarak korunur ve listenin ilk elemanıyla senkron tutulur — R5.3 müfredat sinyali bozulmadan çalışır. Eşleme zorunlu değildir ve bölümün tamamlanması konuyu otomatik "öğrenildi" yapmaz.

**Tek Kitap Haritası (R6-03 güncellemesi).** Ödev verme ve yönetim aynı akademik verinin farklı işlemleridir; ikisi `/teacher/students/[id]/homework/new` yüzeyinde birleşti. Harita `manage` modunda çalışır (altı durum da seçilebilir), altındaki işlem çubuğunda **Ödeve Ekle / Tamamlandı Olarak İşle / Onayla / Tamamlanmayı Geri Al** vardır ve her düğme kaç öğeye uygulanacağını söyler. Kritik ayrım: **seçim tek başına veri durumunu değiştirmez** — harita seçimi (`mapSelection`) ile plan sepeti (`basketIds`) ayrı kümelerdir. Yayından sonra aynı haritada kalınır. Kitap detayındaki Kaynak Haritası salt görünüme indi ve "Bu kitapta çalış" ile bu yüzeye yönlendirir.

**WhatsApp çıktısı (R7-01…04).** Teslim tarihi "31 Ağustos 2026 Pazartesi (7 gün sonra)" (Bugün/Yarın destekli, R6-02'nin yerel gün semantiğiyle); kitap başlıkları miktar taşır ("345 Matematik (1 test)"); hiyerarşi öğrenci → tarih → kitap + miktar → çalışma → not → hatırlatma. Haftalık plan sepeti `lg` kırılımından itibaren sticky ve kendi içinde kayar; "Planı Yayınla" uzun listede erişilebilir kalır.

### R6 denetimi (R7 sonrası)

R6 Teknik Teslim Dokümanı'nın 18 maddesi R7 sonrası kod üzerinde yeniden denetlendi. 12 madde (R6-01, 02, 04, 05, 07, 08, 09, 10, 11, 12, 14, 15, 16) uygulanmış durumda; **R6-03 ve R6-17 R7 ile değiştirildi** (tek Kitap Haritası ve `book_parts` — R7 dokümanı R6-03'ün yerine geçtiğini açıkça yazar). **R6-13 (kitap kapağı) kullanıcı kararıyla kapsam dışıdır** ve bu denetimde de kapsam dışı bırakıldı.

Denetimde çıkan beş boşluk kapatıldı:

- **R6-06 öğrenci tarafı** — `lib/homework-detail.ts` öğretmen ve velide kullanılıyordu ama öğrencinin kendi ödev listesi kendi gruplamasını kurup 71 sayfayı 71 satıra açıyordu. Artık aynı merkezî formatter'dan tek satırlık aralık özeti üretiliyor ("Polinomlar → 3-5. Test · Üslü Sayılar → sf. 6-26, 61-81"); kalem satırları ve tek tek "Tamamladım" davranışı korundu.
- **R6-18 kabul #95** — sepet kalıcılığının hiç testi yoktu. Taslak şeması `lib/validation.ts`'e (`weeklyPlanDraftSchema`), sepet→yayın dönüşümü `lib/weekly-plan.ts`'e (`resolveBasketItems`, `toHomeworkItems`) taşındı ve test edildi. Silinmiş kitaptan kalan hayalet id artık yayına gitmiyor, tekrarlı id tek kalem üretiyor.
- **R6-18 kabul #94** — reddetme notunun görünürlük sözleşmesi teste eklendi (not yalnız "İade Edildi" durumunda görünür). Notun yazılması/temizlenmesi DB tarafındadır (`014`/`020`) ve manuel kabul adımıdır.
- **Yeni baskı kopyalama (044)** — `duplicate_book_as_edition` 021'den beri güncellenmemişti; öğretim programı, Kaynak Türü/Yapısı, Parça hiyerarşisi, müfredat eşlemeleri ve bölümlerin sayfa kapsamı kopyalanmıyordu. Hepsi kopyalanıyor; öğrenci ilerlemesi hâlâ kopyalanmıyor.
- **Müfredat filtresi kaçışı** — kitabın ders/seviyesine uyan kapsam yoksa konu listesi boş kalıyor ve eşleme imkânsız hâle geliyordu. Artık tüm konulara düşülüyor ve kullanıcıya bildiriliyor (R6-15'in "filtre kısıtlamaz" ilkesi).

### UI referans uyarlaması — Müfredat Akışı ve Koruma Havuzu

Her iki ekran da kurallarını kullanıcıya anlatmak zorunda ("son temas ne sayılır?", "sıralama neye göre?", "renk ne demek?") ve bu bilgiler altta tek bir uzun paragraf olarak duruyordu. İkisi de aynı kalıba bağlandı:

- **Renk açıklaması** (`components/shared/legend.tsx`) tablonun üstünde; renk tek başına anlam taşımaz, her örnek noktanın yanında adı yazar. Koruma Havuzunda banda gün aralığı da eklendi (30+ / 14-29 / 0-13).
- **Detay paneli** (`components/shared/detail-panel.tsx`) — listede bir satır seçilince masaüstünde sağda sticky kart, `lg` altında alttan drawer. Seçim yalnız görünüm durumudur; kayıt havuzdan/akıştan çıkarsa panel kendiliğinden kapanır.
- **Açıklama kartları** (`components/shared/explainer-cards.tsx`) alt paragrafın yerine geçti; kurallar madde madde, olumlu/olumsuz ayrımı ikon tonuyla.
- **Müfredat Akışı zaman çizelgesi** (`components/shared/flow-timeline.tsx`) — konuların birbirine göre nerede durduğunu gösteren hafta ızgarası. SALT GÖRÜNÜMDÜR: sürükleme yoktur, çünkü taşıma zincirleme kaydırma yapar ve piksel sürüklemesi yanlış beklenti yaratır.
- **Koruma Havuzu ders sekmeleri** elle yazılmış nav+Link yerine `components/shared/link-tabs.tsx`; sekmeler gerçek bağlantı olduğu için paylaşılabilir ve geri tuşuyla gezilebilir. Havuz özetine "Ortalama temas süresi" eklendi (`summarizePool` zaten hesaplıyordu, ekranda yoktu).

R7'den sonra çağrılmayan iki sunucu eylemi (`setSectionGroupingAction`, `setSectionTopicAction`) kaldırıldı; karşılık gelen RPC'ler geri alma yolu için veritabanında kaldı.

### UI referans uyarlaması — Kaynak Planı

- **İki yüzde yan yana** (§3.2). Kart tek ilerleme barı gösterip kitap kapsamını dipnota atıyordu; bu "plan bitti = kitap bitti" yanılgısını besliyordu. Artık Plan ve Kitap kapsamı iki ayrı barla, kendi sayılarıyla yan yana duruyor. Tekrar eden "Plan kapsamı" hücresi kaldırıldı, yerine "Seçili kapsam" geldi.
- **Durum rozeti** — kaynak durumu düz metindi, artık grup kovasıyla aynı indirgemeden gelen renkli rozet (Aktif / Bekliyor / Hedefi tamamlanan).
- **Açıklama kartları** alt paragrafın yerine: "İki yüzde neden farklı?", "Neler plana girmez?", "Tempo ve hedefler".
- **Kaynak Ekle** ekranın kendi başlığına taşındı; eksik kaynak burada fark ediliyor, öğretmen genel bakışa dönmek zorunda kalmıyor. Atanabilir kitap sorgusu iki ekranda kopyalanmasın diye `lib/assignable-books.ts`'e çıkarıldı (öğrenci genel bakışı da artık oradan besleniyor).

### Kitap Haritası lejantı — bölüm işaretleri

Bölüm başlığındaki ● müfredat sinyali (R5.3 §5.2) ve "Plan dışı" etiketi hiçbir yerde tanımlanmıyordu: kullanıcı işareti görüyor ama karşılığını bilmiyordu. `BookMapLegend` artık isteğe bağlı `book` alır ve bu iki işareti, **yalnız o kitapta gerçekten çiziliyorlarsa**, test durumlarından ayırıcı bir çizgiyle ayrılmış olarak açıklar. Sinyalin görünümü iki haritada farklı olduğu için lejant örneği de farklıdır: test haritasında ●, sayfa haritasında kalın bölüm adı.

### Kitap Haritası bölüm satırı menüsü

Bölüm satırında bugüne kadar hiçbir eylem yoktu: öğretmen haritaya bakarken "bu konuyu ders olarak işledim" demek için Koruma Havuzu ekranına gidip konuyu listede yeniden bulmak zorundaydı. Eylemler zaten vardı, erişim yeri yoktu. `components/shared/section-row-menu.tsx` üç eylem taşır:

- **Aktif tut ⇄ Koruma havuzuna al** — tek toggle. Ayrı bir "havuza al" RPC'si YOKTUR; havuz temaslardan türetilir, konuyu havuzun görüş alanına sokmak `student_topic_overrides` satırını silmek demektir (041 §6.5). Bayrağın yönü `lib/topic-overrides.ts` ile yüklenir.
- **Ders işlendi olarak işaretle** — `add_topic_contact(kind='lesson')`. Koruma havuzu sıralamasını değiştirdiği ve bu ekranda geri alma yolu olmadığı için onay sorulur.
- **Not ekle** — öğrenciye özel BÖLÜM notu için tablo yok; not öğrencinin akademik notlarına `"{kitap} / {bölüm} — "` ön ekiyle yazılır. Ön ek de 2000 karakter sınırından düşülür.

**Menüde bilinçli olarak olmayan:** "Plana dahil et / Plan dışı bırak". Hedef kapsamı bölüm id listesi olarak replace semantiğiyle saklanıyor; tek bölümü açıp kapamak "tüm kitap" hedefini önce listeye çevirmeyi ya da birim listesi hedefinde karşılığı olmayan bir dönüşümü gerektirirdi. Kapsam düzenlemesi Hedefler kartında tek yerde kalır.

Menü `readOnly`ye BAĞLANMADI: `readOnly` "hücre seçilemez" demektir (ödev atama tek yüzeyde, R7), oysa menüdeki eylemler konu bazlıdır ve öğretmenin salt okunur Kaynak Haritasında da anlamlıdır. Görünürlüğü `studentId` prop'u belirler; öğrenci ve veli sayfaları bu alanı geçmez. Konusu eşlenmemiş bölümde (`topic_id` nullable, 040) konu bazlı iki eylem devre dışıdır ve nedeni menüde yazar.

### Müfredat Akışı — beş durum, satır menüsü, sürükleme

**Durum kümesi 3'ten 5'e çıktı** ve iki katmana ayrıldı. Ayrım kasıtlıdır:

- `deriveFlowStatus(item, today)` SAF ve kalem bazında kalır; yalnız `passed` / `current` / `later` döndürür. `lib/curriculum-signal.ts` onu Kitap Haritasındaki müfredat sinyali için kullanıyor ve orada liste bağlamı yok — sinyal yalnız `current`e baktığı için yeni durumlar o davranışı **değiştirmez**.
- `deriveFlowStatuses(items, today, activeTopicIds)` liste düzeyinde iki yükseltme yapar: konuda **açık çalışma** varsa `in_progress` (tarihten bağımsız — öğrenci planın önünde olabilir), başlamamış konulardan **sıradaki ilki** `soon`. Öncelik `passed` > `in_progress` > tarih. "Yaklaşan" için hafta eşiği kullanılmadı: 40 haftalık akışta "önümüzdeki 4 hafta" bazen hiçbir satırı, bazen üçünü yakalar; "sıradaki konu" her akışta tam olarak bir sonrakini gösterir.

`upcoming` → `later` olarak yeniden adlandırıldı, etiketler referansa göre güncellendi (Tamamlandı / İşleniyor / Zamanı Geldi / Yaklaşan / Sonrasında). `passed_at` alanı ve `setPassed` fonksiyon adı **değişmedi** — veri sözleşmesine dokunulmadı.

**"İşleniyor" verisi** `lib/open-work.ts` ile gelir; sorgu Koruma Havuzu ile ORTAK. İki ekran "bu konuda açık çalışma var mı?" sorusuna farklı yanıt veremez: havuzda "aktif çalışmada" sayılan konu akışta da "İşleniyor" görünür.

**Böl ve Birleştir** (`splitItem`, `mergeWithNext`) eklendi. İkisi de toplam zaman aralığını korur, bu yüzden **devam bloklarını kaydırmazlar** — bölme/birleştirme zincirleme etki yaratmaz. Bölmede ikinci parça `id: null` ile eklenir ve adı aynı kalır; kayıtta `upsert_topic` aynı topic id'yi döndürür ve aynı konu iki satır olur. 039 migration'ı `(student_id, scope_id, topic_id)` unique kısıtını tam da bunun için koymamıştı. `passed` yalnız ilk parçada kalır; birleştirmede ise ancak ikisi de tamamlanmışsa korunur.

**Çizelgede sürükleme.** `flow-timeline.tsx` önce bilinçli olarak sürüklemesizdi; gerekçe "zincirleme kaydırma var, piksel sürüklemesi yanlış beklenti yaratır" idi. Gerekçe geçersiz kılınmadı, **karşılandı**: sürüklerken zincirleme sonucun kendisi canlı çizilir ve alt şeritte "+3 hafta — devam blokları da kayıyor" yazar. Gövde taşır, sağ kenar süreyi değiştirir; ikisi de hafta sütununa snap eder. Sonuç yalnız bırakınca uygulanır ve "Akışı Kaydet" ile kaydedilir. Sürükleme **tek yol değildir**: aynı işlemler satır menüsünde durur, klavye kullanıcısı onlarla çalışır. Kaydedilmemiş blok sürüklenemez.

**Satır menüsü** dört ikon düğmenin yerine geçti (İleri/Geri taşı · Böl · Birleştir · Konu ekle öncesine/sonrasına · Tamamlandı yap · Konuyu çıkar). Böl ve Birleştir eklenince satırda altı düğme olacaktı; menü ayrıca her komutun adını yazar. **Durum kolonu kaldırıldı**, durum noktası konu adının başına geldi. Başlık şeridine "Toplam süre" kartı, sağ kolona beş durumun hafta toplamını veren "Akış özeti" kartı eklendi; detay paneline "Bu hafta" ve "İlerleme" satırları geldi.

`tests/curriculum-flow.test.ts` 20'den 44 teste çıktı: MA-05…MA-11 kabulleri değişmeden geçiyor (yeniden adlandırmanın regresyon güvencesi), yeni durum türetmesi ile Böl/Birleştir sınır değerleriyle test edildi.

### Davet sistemi — yaşam döngüsü ve güvenlik (045)

Davet akışı çalışıyordu ama üç boşluğu vardı; ikisi güvenlik.

**1. Veli daveti hiçbir kimliğe bağlı değildi.** `invite-actions.ts` veli için `invited_email: null` yazıyordu ve `024`'teki e-posta doğrulaması `invited_email IS NOT NULL` koşuluna bağlı olduğu için veli davetinde hiç çalışmıyordu: linki eline geçiren herkes kendi e-postasıyla hesap açıp öğrencinin verisine `parent` olarak erişebiliyordu.

Öğretmen çoğu zaman veli e-postasını bilmediği için alan **zorunlu yapılmadı**; girilirse davet o adrese kilitlenir. Girilmediğinde tek koruma penceredir, bu yüzden **veli daveti 48 saat**, öğrenci daveti (zaten öğrencinin kayıtlı e-postasına kilitli) 7 gün geçerlidir. Dialog hangi durumda olduğunu açıkça yazar: "yalnız belirtilen e-posta ile kullanılabilir" ya da "herhangi bir e-postayla kullanılabilir — yalnız doğru kişiye gönderin".

**2. İptal (revoke) uygulanmamıştı.** `'revoked'` statüsü 001'den beri CHECK'te ve `/invite/[token]` sayfasında mesajı hazırdı ama bu değeri yazan tek satır kod yoktu — yanlış kişiye giden link 7 gün geri alınamıyordu. Artık `revokeInviteAction` var ve **yeni davet eskisini otomatik iptal eder**; 045'teki partial unique index (`(student_id, role) WHERE status='pending'`) bunu veritabanı düzeyinde de zorunlu kılar. Migration, index'ten önce mevcut çoklu `pending` kayıtları temizler (her çift için en yenisi kalır).

**3. Bekleyen davetler görünmüyordu.** `invitations` tablosunu okuyan hiçbir öğretmen ekranı yoktu; "davet gönderdim mi, kaç tane açık, kabul edildi mi?" sorusunun arayüzde cevabı yoktu. Öğrenci detayındaki Veliler sekmesine davet listesi eklendi: rol, kilitli olup olmadığı, gönderim tarihi, kalan süre, durum rozeti ve iptal düğmesi.

**PII sızıntısı kapatıldı.** `get_invitation_by_token` filtresizdi ve kullanılmış/süresi dolmuş bir link bile öğrencinin tam adını anonim çağırana döndürüyordu. `024` bunu bilinçli olarak düzeltmemiş ve gerekçesini yazmıştı (ekran `status` alanına bakıp mesaj ayrımı yapıyor). O itiraz **karşılandı**: `status`, `role` ve `expires_at` her zaman döner, yalnız kimlik alanları davet gerçekten kullanılabilir durumdayken dolu gelir.

**Görünen durum türetmesi** `lib/invite-status.ts`'te ve testlidir. Gerekçe: `expired` statüsünü yazan tek yer `accept_invitation`'dır ve o da ancak biri linki açmayı denediğinde çalışır — süresi dolmuş davetler tabloda `pending` durur, liste bunu kendi başına anlamak zorundadır.

**Kabul akışı hata mesajı.** Hesabı olan davetli yanlış şifre girdiğinde "E-posta veya şifre hatalı." görüyor ve davetin mi bozuk olduğunu yoksa şifresini mi yanlış yazdığını anlayamıyordu. Artık ayrı mesaj ve şifre sıfırlama bağlantısı gösterilir.

Ölü klasör `app/(auth)/invite/[token]/` silindi (boştu, kullanılmıyordu).

### Öğrenci ekranları — Akışım ve Tekrar (046)

Denetimde tuhaf bir asimetri çıktı: **öğrenci kendi velisinden az bilgi görüyordu.** Veli haftalık özeti ve plan/tempo kartlarını görebiliyor, öğrenci ise yalnız "bu hafta ne yapacağım"ı görüyordu; müfredat akışı, koruma havuzu ve kaynak planının hiçbirinin öğrenci karşılığı yoktu.

**046 — RLS.** 038/039/041'de kurulan tablolar `FOR ALL` + teacher-only politikayla açılmıştı; o gün yalnız öğretmen ekranları vardı. Migration mevcut politikalara **dokunmadan** yalnızca SELECT veren ayrı politikalar ekler (permissive politikalar OR'lanır). Kapsam bilinçli olarak dar: yalnız `SELECT`, yalnız kendi satırları, **veliye verilmez**. `topics` ve `academic_scopes` erişimi de öğrencinin kendi akışında ya da kendi kitaplarında geçen kayıtlarla sınırlandı — çalışma alanının tüm müfredat sözlüğü açılmadı.

**`/student/curriculum` — "Akışım".** Öğretmen ekranıyla **aynı veri, aynı türetme** (`deriveFlowStatuses` + `lib/open-work.ts`): iki ekranın birinde "İşleniyor" diğerinde "Zamanı Geldi" demesi kabul edilemez. `FlowTimeline`'a `onChange` verilmez → sürükleme kapalı; satır menüsü ve süre kontrolü hiç render edilmez. Akış eğitmenin planıdır (R5.2 §4.4); arayüz RLS'in çizdiği sınırın aynısını çizer.

**`/student/review` — "Tekrar".** Koruma Havuzunun öğrenci sürümü: aynı satırlar, aynı `buildProtectionPool`, farklı dil. Bant etiketleri "Öncelikli / Takipte / Normal" yerine "Uzun süredir dokunmadın / Yaklaşıyor / Yeni çalıştın"; "radar" metaforu "unutmamak için" diye anlatılır. Bant **eşik değildir** ve öğrencide de değildir — hiçbir şeyi tetiklemez, "bunu yapmak zorundasın" demez. Tek eylem, konunun çalışıldığı kitabın haritasına gitmektir.

**`lib/protection-pool-rows.ts`.** Havuz satırlarını kuran ~80 satırlık blok öğretmen sayfasından `lib/`'e taşındı; iki ekran aynı yerden beslenir. Öğretmen sayfası 197 satırdan 66 satıra indi.

**Mevcut öğrenci ekranlarının açıkları da kapatıldı:** haftalık özet öğrenci ana ekranına eklendi (veli panelinin kullandığı görünümün aynısı); hiç kitap atanmamışsa ekran sessizce boş kalıyordu, artık `EmptyState` var; mobilde etiketi gizlenen tarih alanına `aria-label` eklendi; öğrenci segmentine kendi `loading.tsx`'i geldi.

**Sayaç adları role duyarlı oldu.** Durum etiketleri (`testStateLabel`) role göre çevriliyordu ama sayaç adları çevrilmiyordu: öğrenci kendi kitap sayfasında "Öğrenciden Beklenen" ve "Onay Bekleyen" yazan, öğretmen ağzından kurulmuş cümleler görüyordu. `counterLabel(key, audience)` eklendi ve `StatusAudience`'a **`'parent'`** katıldı — veli ne öğretmene emir veren ne de öğrenciye seslenen bir üçüncü kişidir; önceden veli ekranı `audience="student"` ile çağrılıyor ve veliye "Yapılacak" deniyormuş gibi okunuyordu.

### Veli paneli — sadeleştirme (bekleme listesi maddesi kapandı)

Veli **salt okunur kalır**; hiçbir server action eklenmedi ve RLS'te veliye yazma hakkı verilmedi.

**Tempo göstergeleri sadeleşti.** Veli bugüne kadar öğretmenle BİREBİR aynı `PlanTempoCard`'ı görüyordu: başlangıç temposu, gerekli tempo, kalan hafta, hedef tarih, yüzde. Oysa veli bu sayılarla bir karar vermiyor — ödev atamıyor, hedef değiştirmiyor. Sorusu tek: "iyi gidiyor mu, gitmiyorsa ne kadar geride?" `ParentTempoRow` **aynı hesabı** (`calculatePlanTempo`) kullanır ama çıktı tek cümleye iner: "Hedefe göre iyi gidiyor · 4 test/hafta yeterli" ya da "Hedefe yetişmek için 9 test/hafta gerekiyor". Kart yığını yerine kitap başına bir satır.

**Çoklu çocuk.** `parent_student_links` N öğrenciye izin veriyor ama arayüz hepsini alt alta diziyordu; üç çocuklu bir velide sayfa taranamaz hâle geliyor ve her çocuk için üç sorgu birden çalışıyordu. Artık tek çocuğun detayı gösterilir, geçiş `LinkTabs` ile yapılır ve seçim `?student=` ile URL'de tutulur (paylaşılabilir, geri tuşuyla gezilebilir). **Tek çocukta sekme hiç çizilmez.**

*Not: plan `StudentSwitcher`'ı bağlamayı öngörüyordu; o bileşen `/teacher/students/<id>` yolunu yeniden yazmak üzere kurulmuş ve veli rotasına uymuyor. `LinkTabs` zaten "URL tabanlı seçim" kalıbının kendisi ve diğer üç ekranda kullanılıyor — ikinci bir mod eklemek yerine o kullanıldı.*

**Video paneli artık durum gösteriyor.** İzlenenler kümesi `new Set()` olarak geçiliyordu, yani liste durumsuzdu. Veli `video_watch_marks` üzerinde zaten SELECT hakkına sahip (023); işaretler gerçekten yükleniyor ve **salt okunur** gösteriliyor ("İzlendi" / "Henüz izlenmedi"). İşaretleme yalnız öğrencinin eylemi olarak kalır.

**Dil.** Veli ekranları `audience="student"` ile çağrılıyor ve veliye "Yapılacak" deniyormuş gibi okunuyordu; artık `audience="parent"`. Gecikme uyarısındaki "Öğretmeninizle iletişime geçin" düz metni öğretmenin adıyla anlamlı bir cümleye dönüştü. Ekranın nasıl okunacağını anlatan açıklama kartları eklendi (diğer üç ekranla aynı kalıp).

### R7-03 — Alt Bölüm ve Test Aralığı (047, 048)

Gerçek vaka: 3D TYT Matematik'te **01. Bölüm tek başına ~200 sayfa** ve içinde Temel Kavramlar, Üslü Sayılar, Problemler gibi ~30 ayrı ödev birimi var. Test numarası bölüm içinde 1-96 ilerliyor ama TÜMEVARIM bloklarında yeniden 1'den başlıyor. "Bölüm + Test Sayısı" modeli bunu temsil edemiyordu: öğretmen **"Üslü Sayılar Test 44-48"** ödevi veremiyordu.

**Hiyerarşi:** `Kaynak → Parça? → Bölüm → Alt Bölüm? → test`. Alt Bölüm opsiyoneldir; alt bölümü olmayan kitaplar bugünkü gibi çalışır.

**Test adedi girilmez**, `Son - İlk + 1` olarak hesaplanır. `test_start/test_end` yalnız bilgi değil **üretim girdisidir**: `book_tests.order_index = n`, `title = n || '. Test'` bu aralıktan üretilir. Böylece `order_index` bu kayıtlarda "kitapta yazan test numarası" anlamını kazandı; bugüne kadar hem sıra hem numara olarak çift anlamlıydı.

**Neden ayrı tablo değil, `book_sections.parent_section_id`:** belirleyici olan `book_tests` üzerindeki `UNIQUE (section_id, order_index)` kısıtıdır. Şartname "aynı basılı numara farklı alt bölümlerde kullanılabilir, sistem bunu çakışma görmez" diyor; alt bölüm kendi `section_id`'si olduğu için TÜMEVARIM I Test 1 ile Temel Kavramlar Test 1 **zaten ayrı satırlardır**. Ayrıca alt bölüm, bölümün sahip olduğu her şeye ihtiyaç duyar (topic_id, çoklu müfredat eşlemesi, sayfa aralığı, not, parça) — ayrı tabloda hepsi yeniden yazılırdı. Sonuç: `book_tests.section_id` hâlâ yaprağı gösterir ve `homework_items`, `test_completions`, `plan-scope`, `plan-pace`, `weekly-plan`, `bulk-actions` **hiç değişmedi**.

**Ağaç TEK yerde düzleşir.** `lib/book-structure.ts` içindeki `orderLeafSections` haritaya her zaman yaprak listesi verir; kapsayıcı bölümler satır olarak dönmez, adları `parentTitle`'da başlığa taşınır. "Bölümler düzdür" varsayımı taşıyan onlarca tüketiciye bu sayede dokunulmadı.

**Kitap Haritası:** satır artık en alt takip birimidir, Bölüm adı üstünde ayırıcı başlıktır (Parça ile aynı desen; ikisi de varsa parça üstte). Sütun başlığı **düzeltildi** — "1.Test" yazıyordu ve artık yanlış: numara yerel olduğu için tek bir başlık "Üslü Sayılar 44'ten başlar" ile "TÜMEVARIM I 1'den başlar"ı birden doğru gösteremez. Başlık sıra numarasına indi, basılı numara satır etiketindeki aralıkta ve hücrenin kendi başlığında duruyor.

**048:** `duplicate_book_as_edition` bölümleri artık **iki geçişte** kopyalar (önce üst düzey, sonra `v_section_map` ile alt bölümler) ve test aralığını taşır. 044'ün kendisi bu fonksiyonun güncellenmesi unutulduğunda ne olduğunun kayıtlı örneğiydi; aynı hata tekrarlanmadı.

**Testler:** `tests/book-structure.test.ts` 17 test. Şartnamenin kendi kontrol sayıları fixture olarak duruyor — **Bölüm 1 = 104**, kitap toplamı **177**. Alt bölümü olmayan kitabın listesinin birebir aynı kaldığı da burada kanıtlanıyor.

**R7-03 sınırı** korundu: yeni otomasyon, kaynak önerisi, konu eşiği veya pedagojik sınıflandırma eklenmedi. Bire Bir ÖSYM ve TÜMEVARIM için ayrı kaynak türü/kategori **açılmadı** — bunlar yalnızca alt bölüm adlarıdır.

### Faz 1 — Güvenlik kapanışı (049, 050)

Satış öncesi denetimde çıkan P0 ve P1 güvenlik bulguları kapatıldı.

**049 — View'ların RLS baypası (P0).** Depodaki sekiz view'ın hiçbirinde `security_invoker` yoktu ve hiçbirinde GRANT/REVOKE tanımı yoktu. View'lar PostgreSQL'de varsayılan olarak *sahibinin* haklarıyla çalışır ve alttaki tabloların RLS'ini atlar; Supabase de `public` şemasına varsayılan SELECT izni verir. Sonuç: tarayıcıda zaten görünen anon anahtarıyla `teacher_student_overview_view` çağıran biri **tüm workspace'lerin** öğrenci adlarını, sınav türlerini ve ilerlemelerini okuyabiliyordu. 003, 026 ve 046'daki RLS çalışması bu yolla tamamen aşılıyordu.

İki katman birden uygulandı: `security_invoker = on` (view artık çağıranın haklarıyla çalışır) ve `REVOKE anon` + `GRANT authenticated` (oturum açmamış istemci kapıda kesilir). İkincisi savunmanın ikinci katmanıdır — yarın bir tabloya gevşek politika yazılırsa anon yine de giremez.

**Zorunlu yan düzeltme:** `topic_contacts`'a öğrenci self-SELECT politikası eklendi. Öğrencinin Tekrar ekranı bugüne kadar çalışıyordu **çünkü view RLS'i baypas ediyordu** — yani sızıntı, eksik bir politikayı örtüyordu. 046 bu tabloyu "zaten view üzerinden geliyor" gerekçesiyle açmamıştı; o gerekçe view kapanınca geçersiz kaldı.

`tests/tenant-isolation.test.ts` bu açığı otomatik yakalar: anon anahtarla sekiz view ve `students` tablosu sorgulanır, satır dönerse test kırılır. Canlı kimlik bilgisi yoksa atlanır — CI kırılmasın ama anahtar tanımlandığı anda korumaya başlasın. **Yeni bir view eklendiğinde testteki listeye de eklenmelidir**, aksi hâlde aynı açık sessizce geri gelir.

**050 — Hız sınırı (P1).** Giriş, kayıt, şifre sıfırlama ve davet kabulünde uygulama katmanında hiçbir savunma yoktu. Sayaç veritabanında tutulur; bellekte tutmak sunucusuz ortamda işe yaramazdı çünkü her örnek kendi sayacını sıfırdan başlatır. Sayma ve sınır kararı tek atomik adımda yapılır — "sor, sonra artır" iki eşzamanlı denemenin ikisinin de geçmesine izin verirdi. IP ve e-posta tabloya **ham gitmez**, SHA-256 özeti tutulur. Sayaç altyapısı bozulursa istek **engellenmez**, loglanır: kimsenin giriş yapamaması hız sınırının olmamasından kötü bir arızadır.

**Diğer sertleştirmeler.** Güvenlik başlıkları eklendi (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS; `poweredByHeader` kapatıldı). CSP **bilinçli olarak eklenmedi**: doğru CSP nonce ile middleware'de kurulur ve rapor modunda izlenmeden zorlayıcıya çevrilmemelidir. `next` sürümü hattın en güncel yamasına pinlendi (15.5.25) — pinlemenin amacı gözetimsiz sürüklenmeyi durdurmak, açık bir sürümde kalmak değil; `npm audit` 14 açıktan 2'ye indi. React tip paketleri çalışma zamanıyla aynı majora indirildi. `.env.example`'daki iki sahte sır silindi.

### Faz 2 — Mühendislik hijyeni

**ESLint kuruldu.** Bu katman hiç yoktu: config dosyası, script ve CI adımı bulunmuyordu; 80'den fazla bileşenlik bir kod tabanında `react-hooks/exhaustive-deps` ve `@next/next/*` kuralları hiç çalışmamıştı. Kural seçimi bilinçli olarak dar tutuldu — lint ilk açılırken sıkı kurallar yüzlerce uyarı üretir, uyarılar görmezden gelinir ve lint fiilen yine çalışmamış olur.

İlk koşu **gerçek bir bug** ortaya çıkardı: `homework-builder`'daki sepet memo'su `videoTasksByBookId`'yi kullanıyor ama bağımlılığa almamıştı; öğretmen bir kitabın video tercihini değiştirdiğinde sepet, seçim değişene kadar eski hatırlatmayı gösteriyordu. İki yanlış pozitif gerekçesiyle susturuldu (kitap yedeği bir dosya indirme ucudur, `next/link` indirmeyi bozar; sidebar'daki ref temizliği kasıtlı olarak canlı değeri okur).

**Sağlık kontrolü veritabanına bağlandı.** Önceden sabit `{status:'ok'}` dönüyordu — Supabase tamamen düşse bile yeşil kalıyordu. İlk yazılan yoklama da yanlıştı: kilitli bir tabloyu sorgulayıp izin hatasının kodunu tahmin etmeye dayanıyordu ve canlıda sağlıklı durumda "degraded" verdi. Doğrusu, sağlıklı durumda **hatasız** dönen bir sorgudur.

**Hata raporlama server action'lara ulaştı.** `reportError` yalnız iki hata sınırında çağrılıyordu; server action hataları kullanıcıya çevrilip dönüyor, iz hiçbir yere kaydolmuyordu. Raporlama üç çeviri fonksiyonuna kondu — uygulamanın tek hata boğaz noktası, 84 çağrı. Alternatif 19 ayrı dosyaya elle log eklemekti; biri unutulunca sessizce kör kalırdı.

**Segment hata sınırları** eklendi (teacher, student, parent, auth, invite). Sınır yalnız kökte ve `(dashboard)` düzeyindeydi; tek bir alt bileşen hatası tüm paneli düşürüyor, kullanıcı kenar çubuğunu bile kaybediyordu.

**CI beş adıma çıktı**: lint, typecheck, test, güvenlik taraması, derleme — artı ayrı bir uçtan uca işi. E2E bugüne kadar CI'da **hiç koşmamıştı**; `playwright.config.ts`'teki CI dalları ölü koddu. Node sürümü `.nvmrc` ve `engines` ile sabitlendi, Dependabot eklendi.

*Bilinçli ve geçici bir taviz:* `npm audit` eşiği `critical`. Bugün tek bir bilinen `high` açık var (postcss, next üzerinden) ve yalnız Next 16 majör yükseltmesiyle kapanıyor. Eşiği `high` bırakmak boru hattını ilk günden kalıcı kırmızıya çevirirdi — kalıcı kırmızı boru hattı da görmezden gelinir. **Next 16 yükseltmesinden sonra eşik `high`a çıkarılmalı.**

### Faz 3 — Çok kiracılığı tamamlama (051)

**Aktif çalışma alanı seçilebilir oldu.** Tüm okuma yolu `profiles.default_workspace_id` üzerinden geçiyordu ve bunu değiştirecek hiçbir arayüz yoktu. Dahası `accept_invitation` bu alanı yalnız **boşken** yazıyor: zaten bir kurumu olan bir öğretmen ikinci bir kuruma davet edildiğinde o kurumun verisini hiç göremiyor, **üstelik hata da almıyordu**. Sessiz başarısızlık, kullanıcının bildireceği türden bile değil.

Aktif workspace artık bir çerezde; `default_workspace_id` yalnız varsayılan. Çerez **kullanıcı tarafından değiştirilebilir** kabul edilir: içindeki değer bir yetki değil bir tercihtir ve her okumada üyelik doğrulanır (`resolveActiveWorkspaceId`, testli). Karar tek yerde verilir — middleware ile sunucu bileşenlerinin ayrı mantık kullanması bu kod tabanında zaten bir kez soruna yol açtı. Modül bilinçli olarak **saftır** ve `next/headers` içe aktarmaz; middleware Edge'de koşuyor. Seçici tek çalışma alanında hiç çizilmez.

**Askıya alma çalışır hâle geldi.** `workspaces.status` alanı 001'den beri `'suspended'` kabul ediyordu ama hiçbir yerde okunmuyordu — `getTeacherContext` workspace'i `select('id, name')` ile çekiyor, status sorguya bile girmiyordu. Kontrol `is_workspace_member` ve `has_workspace_role` içine kondu: **uygulama katmanına değil**, çünkü uygulama atlanabilir — PostgREST üzerinden doğrudan sorgu yapan bir istemci uygulamayı hiç görmez.

**`assistant` rolü kaldırıldı.** Şemada vardı ama fiilen kırıktı: middleware onu `/teacher` alanına alıyor, `getTeacherContext` reddedip `/login`'e atıyordu. `can_read_student` onu öğrenci verisine yetkili sayıyor ama hiçbir ekran ona açılmıyordu — bu ikilik ileride yanlış tarafa çözülebilirdi. Mevcut üyelikler silinmedi, `inactive` yapıldı.

**E-posta doğrulaması için akış hazırlandı.** Doğrulama açıldığında `signUp` oturum döndürmez, yani `create_teacher_workspace`'in `auth.uid()` kontrolü (024) başarısız olur ve workspace kurulamaz. Ad ve çalışma alanı adı artık kullanıcı üst verisine yazılıyor; kullanıcı e-postasını doğrulayıp ilk kez girdiğinde workspace **o anda** kuruluyor. Doğrulama kapalıyken davranış aynen korunur. Kayıt ekranına "e-postanızı doğrulayın" durumu eklendi.

*Davetlileri muaf tutma fikrinden vazgeçildi:* Supabase'in doğrulama ayarı proje geneli ve muafiyet, kullanıcıyı admin API ile önceden onaylı oluşturmayı — yani Faz 1'de sildiğimiz **servis anahtarını geri getirmeyi** gerektiriyordu. RLS'i tamamen atlayan bir anahtarı sunucu ortamına sokmak, davetliye bir ek adım kazandırmaya değmez.

**Denetim kaydı eklendi.** "Bu ödevi kim onayladı, bu daveti kim iptal etti?" sorularının cevabı yoktu; `created_by_profile_id` yalnız altı tabloda, `updated_by` hiçbirinde yoktu. Tek, **ekleme-only** bir olay tablosu: `UPDATE` ve `DELETE` politikası yok — değiştirilebilen bir denetim kaydı denetim kaydı değildir. Yalnız geri alınamaz eylemler kaydedilir (onay, iade, arşivleme, davet oluşturma/iptal); her tıklamayı yazmak tabloyu okunamaz ve pahalı yapardı. Yazma **asla patlamaz**: denetim satırı yazılamadı diye ödev onayı geri alınmamalı.

Ayrıca 002'deki yardımcı fonksiyonların `search_path` sabitlemesi tanımların kendisine yazıldı — 024 bunu toplu bir `ALTER` ile yapmıştı ama sıfırdan kurulan bir ortamda 002 yeniden uygulanırsa koruma sessizce kaybolurdu.

### Faz 4 — Ticarileşme altyapısı (052, 053, 054)

Ödeme entegrasyonu **bilinçli olarak yok**: sağlayıcı seçimi henüz doğrulanmadı ve yanlış sağlayıcıyla başlamak sonradan taşınması en pahalı karardır. Buradaki her şey sağlayıcıdan bağımsızdır.

**052 — Plan, kota, deneme.** `plan` etiket, `student_limit` uygulanan sayıdır; ikisi bilinçli olarak ayrı: bir müşteriyle 40 öğrenci üzerinde anlaşıldığında plan adı değişmeden limiti tek satırlık `UPDATE` ile değişebilmeli. Sayılar `lib/plans.ts` ile pazarlama sayfasında aynı (10 / 30 / sınırsız) ve test bunu kilitliyor — vitrin ile ürünün ayrışması, müşteriye verilen sözün sessizce bozulmasıdır.

Kota **veritabanı tetikleyicisiyle** zorlanıyor, uygulama katmanında değil. Bu oturumun dersi tam olarak buydu (049): uygulama katmanındaki kontrol, PostgREST'e doğrudan istek atan istemci tarafından atlanır. Faturalama bir sayıya dayanıyorsa o sayı veritabanında korunmalı. Yalnız **aktif** öğrenci sayılır — arşivlenen kotadan düşer, yoksa öğretmen arşivlemekten kaçınır ve hem veri şişer hem fatura yanlış çıkar.

Deneme süresi (14 gün) **sorgu anında** değerlendirilir, zamanlanmış iş yoktur: bir cron'un gecikmesi, kapanması gereken kiracıyı açık bırakırdı. **Mevcut kiracılar korundu** — bugün var olan çalışma alanları `institution` + sınırsız olarak devralındı; ürünü kota kavramı yokken kullanmaya başlayanlara geriye dönük tavan koymak, bir sabah 12 öğrencisi olan öğretmenin 11'incisini kaybetmesi demek olurdu.

**`/erisim` sayfası.** Askıya alınan ya da denemesi dolan çalışma alanı RLS gereği kendi üyelerine bile görünmez olur; bu sayfa olmasaydı kullanıcı hiçbir açıklama görmeden `/login`'e düşer ve doğru şifreyle tekrar tekrar denerdi. **Dil role göre değişir**: deneme dolumu öğrenciyi ve veliyi de kilitliyor ama ödemeyle ilgileri yok — onlara "plan seçin" denmiyor. Bu, karar alınırken belirtilen tavizin uygulamadaki karşılığıdır.

**Kurulum adımları.** Kayıt bir çalışma alanı açıyor ama başka hiçbir şey oluşturmuyordu; yeni kullanıcı bütün sayaçları sıfır olan bir panele bakıyordu. Üç adımlı kart (dönem → kitap → öğrenci) eklendi; sıra **gerçek bir bağımlılık** olduğu için numaralandırma süs değil bilgidir. Tamamlanınca kart tamamen kaybolur.

**053 — Veri silme talebi.** Gizlilik metni "30 gün içinde silinir" diyor; bu söz bir mekanizmayla karşılanmazsa metin yanlış beyandır. Talep 30 günlük bekleme penceresiyle açılır ve iptal edilebilir — silme geri alınamaz ve hesabı ele geçirilmiş biri tarafından da tetiklenebilir. **Silmenin yürütülmesi bilinçli olarak otomatik değil**: test edilmemiş bir yıkım aracını üretime koymak yerine önce talep akışı ve görünürlük kuruldu.

**054 — Kullanım telemetrisi.** "Hangi özellik ne kadar kullanılıyor?" sorusu yanıtsızdı; yol haritası sezgiyle çiziliyordu. Üçüncü taraf analitik **kullanılmadı**: gizlilik metni takip çerezi olmadığını taahhüt ediyor ve ürün reşit olmayan öğrenci verisi işliyor. Olay değil **günlük sayaç** tutulur ve **kimin** kullandığı yazılmaz — kullanıcı bazlı davranış takibi bu ürünün işi değil.

**Hukuki metinler** (`/gizlilik`, `/kosullar`) taslak olarak eklendi ve footer'a bağlandı. Sayılar koddan okunuyor. **Hukuki incelemeden geçmemiştir**; yayına çıkmadan önce bir hukukçu tarafından gözden geçirilmeli.

Ayrıca vitrindeki iki bayat ifade düzeltildi: "yardımcı hesaplar" (assistant rolü 051'de kaldırıldı) ve kayıt ekranındaki "15–20 öğrenciye kadar ücretsiz" (gerçek limit 10; artık deneme süresi koddan okunuyor).

### Faz 5 — Toplu kitap içe aktarma (055)

Öğretmenin ürüne girerken ödediği en büyük bedel buydu: 3D TYT gibi bir kitabın ~60 alt bölümü tek tek, ayrı formlarla açılıyordu. İlk kurulumun yarım kalmasının bir numaralı sebebi.

**Dosya değil metin.** CSV ya da Excel yüklemek dosya ayrıştırma, kodlama (Türkçe karakter), sütun eşleme ve hata raporlama demek. Öğretmenin elindeki şey ise zaten kitabın içindekiler sayfası — yazabilir ya da PDF'ten kopyalayabilir. Öğrenilecek hiçbir format olmadan aynı iş görülüyor.

**Kural tek cümle:** satırın sonunda test aralığı varsa alt bölüm, yoksa bölüm başlığıdır. Girinti, numaralandırma, ayraç, nokta dolgusu — hepsi serbest ve temizleniyor. İki tuzak özellikle kapatıldı: `01. Bölüm` başta sayı taşıdığı için aralık sanılmıyor, `Bölüm 2` ise sonda sayı taşımasına rağmen 1 testlik alt bölüme çevrilmiyor — aksi hâlde numaralı bölüm başlıkları sessizce test üretirdi.

**Ayrıştırıcı hoşgörülü, veritabanı katı.** 60 satırlık bir yapıştırmada tek bozuk satır yüzünden her şeyi reddetmek öğretmeni en baştan başlatır; sorunlu satırlar numarasıyla raporlanıp gerisi geçiyor. Ama veritabanında iş **atomik**: 60 ayrı çağrı 60 ayrı işlemdir ve 43'üncüde ağ koparsa kitap yarım kalır. Tek RPC ya hepsini açar ya hiçbirini.

**Silmez, ekler.** İçe aktarma dolu bir kitabı sıfırlasaydı, yanlış metni yapıştıran öğretmen aylarca işlediği yapıyı ve ona bağlı tüm ilerlemeyi tek tıkla kaybederdi. Yeni bölümler mevcutların ardına ekleniyor.

Doğrulama kuralları `add_book_subsection` (047) ile **birebir aynı**: ikinci bir giriş yolu, ikinci bir kural kümesi demek olmamalı. Ayrıştırma istemcide çalışıyor çünkü öğretmen yazmadan önce sonucu görmeli, ama sunucu istemciye güvenmiyor ve aynı doğrulamayı tekrar yapıyor.

### Faz 5 — Öğrenci mobil dokunmatik hedefleri

Bekleme listesindeki iki maddeden biri **zaten kapatılmıştı**: "reddedilen ödevde geri bildirim metni yok" denetim raporunda duruyordu ama iki iade yolunun ikisinde de gerekçe alanı var, RPC notu `teacher_note`'a yazıyor ve öğrenci uyarı kutusunda görüyor (R2 Ek Revizyon §3). Liste güncel değildi; yeni kod yazılmadı.

Gerçek mobil sorun başkaydı: öğrencinin birincil eylemleri `size="xs"` (28px) ve `size="sm"` (32px). Masaüstünde doğru görünüyor, ama öğrencinin bu ekranı kullandığı yer telefon — 28 piksellik hedefe parmakla basmak yanlış satırı işaretlemeye yol açıyor.

**Düğme büyütülmedi.** `h-11` yapmak listeyi uzatır, ekrana sığan ödev sayısını düşürür ve masaüstünde orantısız durur. Bunun yerine görünen boyut korunup dokunulabilir alan görünmez bir `::after` katmanıyla 44 piksele çıkarıldı (`touch-target`, `app/globals.css`).

Genişletme yalnız `@media (pointer: coarse)` altında açılıyor: farede genişletilmiş alan, yakın duran iki düğmenin hedeflerini üst üste bindirirdi.

### Faz 5 — PWA: ana ekrana eklenebilir uygulama

Öğrenci bu ekranı telefonda neredeyse her gün açıyordu ama uygulama ana ekrana eklenemiyordu: her seferinde tarayıcıyı aç, sekme bul ya da adresi yaz. Ürünün günlük alışkanlığa dönüşmesinin önündeki engel teknik değil, sadece eksik bir dosyaydı.

`app/manifest.ts` eklendi; ikon seti (192/512 normal + maskeli, apple-touch, favicon) marka morundan (`oklch(0.52 0.16 280)` → `#5a58c2`) üretildi. **Maskeli sürüm ayrı**: Android ikonu daireye kırpar, tek sürümle işaretin kenarları kesilirdi. `themeColor` temaya göre iki değer alıyor — tek mor değer, koyu temada ekranın üstünde yanan bir şerit bırakırdı. iOS manifest'in `display` alanını okumadığı için `appleWebApp` meta etiketleri ayrıca veriliyor.

**Service worker bilinçli olarak YOK.** Çevrimdışı çalışma ayrı ve ciddi bir iştir: önbelleğe alınmış eski ödev listesi göstermek hiç göstermemekten kötüdür, çünkü öğrenci yaptığı işi kaydettiğini sanır. Burada yapılan şey yalnız "ana ekrana ekle" ve tam ekran açılış.

**Yol boyunca bulunan gerçek hata:** `app/favicon.ico`, Next şablonunun 25 KB'lık varsayılanıydı ve head'de ilk sırada duruyordu — yani sekmede hâlâ Next.js logosu görünüyordu. Satılacak bir üründe bu küçük bir kusur değil. Kaldırıldı; `public/` içindeki beş şablon SVG artığı (`next.svg`, `vercel.svg`, …) da hiçbir yerden referanslanmadığı doğrulanıp silindi.

### Faz 5 — Erişilebilirlik otomasyonu

Bugüne kadar erişilebilirlik hiçbir yerde **ölçülmüyordu**. Kontrast bozan bir renk ya da etiketsiz bir form alanı sessizce girebilir ve kimse fark etmezdi. Ticari tarafı da var: kurumsal ve kamu bağlantılı müşteriler erişilebilirlik beyanı ister, ölçülmeyen bir şey beyan edilemez.

`e2e/a11y.spec.ts` altı herkese açık rotayı axe ile WCAG 2.1 AA'ya karşı denetliyor; koyu tema ayrıca taranıyor (açık temada geçen kontrast koyuda düşebilir) ve axe'ın göremediği bir şey elle kontrol ediliyor: Tab ile odaklanan öğrenin **görünür** bir odak göstergesi olup olmadığı. "best-practice" kuralları bilinçli olarak dışarıda — görüş bildirirler, standart değildirler ve karışınca ciddi ihlaller gürültüde kaybolur.

**Denetim gerçek bir ihlal buldu.** `text-sidebar-foreground/40` kontrastı 3.01:1 idi, gereken 4.5:1. Bağımsız hesap axe'ın ölçümünü doğruladı (3.02) ve bulgunun tek satırdan büyük olduğunu gösterdi: aynı çiftte `/50` de kalıyor (4.04). Yani panel kenar çubuğundaki **tüm** ikincil metin — bölüm başlıkları, rol etiketi, öğrenci seçici alt satırı, çıkış düğmesi — AA'yı geçmiyordu. Yedi kullanımın hepsi `/60`'a (5.28:1) çıkarıldı.

Erişilebilirlik testi **ayrı bir CI işi olarak eklenmedi**: ayrı koşan bir denetim, atlanabilir bir denetimdir. Mevcut e2e adımının içinde koşuyor, yani bir kontrast regresyonu artık derlemeyi kırar.

Kapsam herkese açık rotalarla sınırlı çünkü panel ekranları oturum ister. Buradaki değer kapsamın genişliğinden değil, **bugünkü seviyenin kilitlenmesinden** geliyor.

### Faz 6 — Ödeme entegrasyonu (056)

**Sağlayıcı seçimi bir varsayım değil, üç cevabın sonucu.** Yurtiçi satış, taksit ihtiyacı ve şahıs şirketi. Taksit şartı merchant-of-record seçeneğini (Paddle, Lemon Squeezy) eliyor: Türk kredi kartı taksiti yalnız yurtiçi acquiring üzerinden çalışır. Stripe Türkiye'ye resmî ödeme yapmıyor. Geriye yerel PSP kalıyor; içlerinden **iyzico**, en olgun REST API'si ve açık sandbox'ı nedeniyle seçildi.

**Model: aylık + yıllık, taksit yalnız yıllıkta.** Bu bir tercih değil teknik zorunluluk: taksit tek seferlik bir çekimi böler, yinelenen tahsilatta taksit yapılamaz. Yıllık paket zaten tek çekim olduğu için taksit oraya doğal oturuyor ve nakit akışını da öne alıyor. iyzico'nun Abonelik API'si hâlâ **beta** ve taksit desteklemiyor — bu da aynı ayrımı doğruluyor.

**Sağlayıcıya özel kod tek dosyada.** Şemada, iş mantığında ve ekranlarda "iyzico" geçmiyor; `provider` bir sütun değeri. Ödeme sağlayıcısı değiştirmek bir SaaS'ın hayatında olağan bir olaydır ve şemaya gömülmüş bir sağlayıcı adı o günü bir göç projesine çevirir.

**Para tam sayı.** Tutarlar kuruş cinsinden `BIGINT` ve uygulama katmanı da kuruş tam sayısıyla çalışıyor. `1499.90 * 12`'nin `17998.800000000001` çıktığı bir dünyada faturaya yanlış rakam yazılmamalı. `splitVat` matrah ile KDV'yi ayırırken toplamın brüte eşit kalmasını garanti ediyor — ayrı yuvarlayıp toplamak faturada bir kuruşluk tutarsızlık bırakırdı.

**Kart verisi hiçbir yerde yok.** Barındırılan ödeme sayfası kullanılıyor; kart alanları bizim DOM'umuza hiç girmiyor. Gömülü form PCI-DSS kapsamını genişletirdi.

**Callback üç katmanlı savunma.** Bu uç herkese açık ve içeriği tamamen istemci kontrolünde; "status=success" yazan bir isteğe inanmak bedava abonelik dağıtmaktır. Sırasıyla: (1) gövdeden yalnız belirteç alınır, (2) sonuç sağlayıcıya sorulur, (3) yanıtın HMAC-SHA256 imzası sabit zamanlı karşılaştırmayla doğrulanır. Üçü de geçse bile **ödenen tutar sipariş tutarıyla ayrıca karşılaştırılır**. `settle_billing_order` idempotent: sağlayıcılar callback'i tekrar gönderir, tekrar gönderim bir yıl daha abonelik hediye etmemeli.

**Servis rolü anahtarı geri geldi — dar kapsamla.** `.env.example` onu 049'da kaldırırken "gerçekten gerekirse yalnız o zaman ve dar kapsamla eklenmeli" notunu bırakmıştı; burası tam o an. Callback oturumsuz gelir ve `settle_billing_order` bilinçli olarak `authenticated` rolüne kapalıdır. `lib/supabase/service.ts` `server-only` ile korunuyor ve kullanım kuralları dosyanın başında yazılı.

**İptal zorlaştırılmıyor:** tek adım, gerekçe sorusu yok, erişim ödenen dönem sonuna kadar sürüyor. Zorlaştırılmış iptal mesafeli satış mevzuatına aykırı ve zaten müşteriyi elde tutmuyor.

**Yasal metinler:** mesafeli satış sözleşmesi, ön bilgilendirme formu ve iade koşulları eklendi — internet üzerinden tüketiciye satışta üçü de zorunlu ve ayrı belgeler. İade politikası yasal asgarinin üstünde: hizmet sözleşmelerinde cayma hakkı kullanılamıyor, yani hiç iade vermemek mevzuata uygun olurdu; 14 günlük koşulsuz iade satın alma önündeki en büyük engeli kaldırıyor.

**SATIŞA AÇILMADAN ÖNCE:** satıcı kimlik bilgileri (unvan, adres, vergi dairesi, MERSİS) her iki sözleşmede de boş; eksik satıcı bilgisi sözleşmeyi tüketici lehine sakatlar. Metinler hukuki incelemeden geçmemiştir. iyzico anahtarları sandbox'tır.

### Faz 6 — Vitrin güncellemesi

Ürün beş faz boyunca değişti ama tanıtım sayfası R7'de kalmıştı. Tarama, **vitrinle ürünün çeliştiği** dört nokta buldu; bunlar üslup meselesi değil, müşteriye verilmiş yanlış sözlerdi.

**En ağırı: "10 öğrenciye kadar ücretsiz".** Hero rozetinde, hero dipnotunda, fiyat başlığında ve SSS'te olmak üzere dört yerde geçiyordu. 052'den sonra ücretsiz kademe yok — 14 günlük deneme var. Bu vaat, kayıt olan kullanıcıyı 15. günde beklemediği bir duvara çarptırırdı. Metin `TRIAL_DAYS`'ten okunacak biçimde değiştirildi. *"Kredi kartı istemiyoruz" ise korundu: deneme için ödeme bilgisi gerçekten istenmiyor.*

**"Fiyat için görüşelim" artık sürtünme.** Fiyat bölümü bilinçli olarak rakamsızdı çünkü fiyat netleşmemişti; 056 ile fiyat belirlendi ve satın alma self-servis çalışıyor. Rakamı saklamak artık şeffaflık değil, satın almaya hazır kullanıcıyı e-posta kuyruğuna sokmak olurdu. Rakamlar **`lib/billing/pricing.ts`'ten okunuyor** — elle yazılsalardı vitrin ile ödeme ekranı ayrışır ve müşteri gördüğünden başka bir tutarla karşılaşırdı. Koç planı da artık self-servis satın alınabiliyor.

**"YKS, LGS, KPSS için hazır şablonlar" — böyle bir şey hiç olmadı.** Arama ile doğrulandı: hazır kitap şablonu yok. Yerine 055'te gerçekten yapılan iş yazıldı: içindekiler listesini yapıştırarak toplu aktarma.

**"Veli Bildirimleri: gecikmeleri anlık takip eder" — bildirim sistemi yok.** Kod tabanında e-posta/push gönderen hiçbir şey bulunmadı. Veli panele girip bakar. Başlık "Veli Paneli" oldu, zil ikonu göz ikonuyla değişti — zil, olmayan bir bildirim vaat ediyordu.

SSS'e satın alma kararının bugünkü gerçek soruları eklendi: taksit, kart saklama, iptal ve iade, deneme sonu, telefon kullanımı. CTA metinleri "Ücretsiz Başla" → "Ücretsiz Dene" olarak hizalandı; "başla" kalıcı bir ücretsizlik ima ediyordu.

### Faz 7 — Taksitsiz otomatik tahsilat ve kartlı onboarding (057)

**Üç gerçek hata bu turda ortaya çıktı ve üçü de sessizdi.**

**1. Deneme süresi hiç dolmuyordu.** `create_teacher_workspace` (024) `trial_ends_at` yazmıyordu ve sütunun varsayılanı yoktu. 052'deki RLS kontrolü `w.trial_ends_at IS NULL OR w.trial_ends_at > NOW()` diyor; `NULL` ortadaki koşulu doğrulayıp kısa devre yapıyor ve erişimi süresiz açıyordu. `TRIAL_DAYS = 14` tanımlıydı ama hiçbir yere bağlı değildi — deneme süresi ürünün hiçbir yerinde fiilen işlememişti. Mevcut deneme kullanıcılarına süre **bugünden** başlatıldı, kayıt tarihinden değil: kendi hatamızın faturasını, o güne kadar sınırsız kullanmış kullanıcıya kesmek olurdu.

**2. Ödeme callback'i middleware'e takılıyordu.** `/api/billing/callback` herkese açık yollar listesinde değildi; sağlayıcının oturumsuz POST'u `/login`'e yönleniyordu. Yani 056'daki ödeme akışı canlıda **hiçbir zaman kapanmazdı**. Canlı bir ödeme hiç denenmediği için fark edilmemişti.

**3. Yasal metinler oturumsuz ziyaretçiye kapalıydı.** `/gizlilik`, `/kosullar` ve diğerleri de listede yoktu; footer'dan tıklayan ziyaretçi `/login`'e düşüyordu — tam da bu metinleri okuması gereken kişi, yani alıcı adayı. Bunların herkese açık olması aynı zamanda yasal zorunluluk.

Üçüncüsü dördüncüyü ortaya çıkardı: **a11y testleri yanlış geçiyordu.** `/gizlilik`'e gidip `/login`'e yönlenen test, axe'ı hep aynı giriş sayfasında çalıştırıp "ihlal yok" diyordu; altı rota testi tek bir sayfayı ölçüyordu. Teste `expect(pathname).toBe(route.path)` eklendi — ölçtüğünü sandığı sayfayı ölçtüğünden emin olmayan bir denetim, denetim değildir. Bu eklenince tanıtım sayfasında **gerçek** bir kontrast ihlali de ortaya çıktı (indirim rozeti 4.14:1) ve düzeltildi.

**Taksit kaldırıldı.** Ürün kararıydı, teknik zorunluluk hâline de geldi: abonelik artık yinelenen bir tahsilat ve taksit tek seferlik bir çekimi böler. `installment` sütunu bırakılmadı, **düşürüldü** — kullanılmayan bir sütun sonraki okuyucuya hâlâ desteklenen bir özellik gibi görünür. Yıllık plan indirimiyle kalıyor.

**Otomatik tahsilat: sağlayıcının abonelik ürünü.** Kartı kendi sayfamızda toplamak PCI-DSS kapsamına girmek demekti — sağlayıcının kart saklama API'si ham kart numarası istiyor. Tek PCI-güvenli yol: barındırılan formda kart alınır, sağlayıcı kartı 1 TL provizyon + iade ile doğrular, deneme bitince ve her yenilemede **kendisi çeker**. Zamanlayıcı, yeniden deneme ve batak takibi bizim kodumuz olmuyor. Bedeli: API **beta** ve ürünün kendi aylık ücreti var. Bağımlılık `lib/billing/iyzico-subscription.ts` içinde tek dosyada izole.

**Webhook üç katmanlı savunma.** Uç herkese açık: (1) `X-IYZ-SIGNATURE-V3` sabit zamanlı doğrulanır, (2) gövdeden yalnız referans kodları alınır, (3) abonelik sağlayıcıya sorulur. Fiyat, sağlayıcının söylediği değil **bizim tablomuzdaki** fiyattır. İmza hesabı saf modülde (`iyzico-signature.ts`) tutuldu ki test edilebilsin — `server-only` bir dosyada kalsaydı testten geçemezdi.

**Kart adımı zorunlu ama geçilebilir.** Kayıt sonrası `/kurulum/odeme` varsayılan yol; küçük bir "sonra hatırlat" bağlantısı var. Kapıyı kilitlemek, kaydolmuş bir kullanıcıyı ürünü hiç görmeden kaybetmek olurdu. Atlayanlar panelde deneme şeridi görüyor ve şeridin tonu son üç günde sertleşiyor.

### Faz 7 — Vitrin: satış ve tasarım revizyonu

**Kart itirazı gizlenmedi, karşılandı.** Kart istemek dönüşümün önündeki en büyük yeni engel ve saklanırsa kayıp **kart ekranında**, yani en pahalı yerde yaşanır. Bu yüzden `GuaranteeStrip` her CTA'nın altında aynı üç cümleyi söylüyor (deneme boyunca tahsilat yok · tek tıkla iptal · 14 gün koşulsuz iade) ve SSS'in **ilk sorusu** "Neden kart bilgisi istiyorsunuz?" oldu. Şerit tek bileşen: üç yerde elle yazılsaydı biri güncellenirken diğerleri bayatlardı.

**Başlık kazancı söylüyor.** "20 öğrenci, 20 ayrı Excel dosyası olmasın" sorunu doğru adlandırıyordu ama okuyucuya ne kazanacağını söylemiyordu. Acı alt satıra indi, kaybolmadı.

**Fiyatlandırmada aylık/yıllık geçişi.** İki fiyat statik yazılıyken okuyucu karşılaştırmayı kafasında yapmak zorundaydı; artık indirimi tıklayıp **görüyor**.

**FeatureGrid sayfadan çıkarıldı** (dosya duruyor): rol kartlarıyla içerik olarak büyük ölçüde çakışıyordu ve iki ardışık kart ızgarası, fiyatlandırmaya inen yolu uzatmaktan başka işe yaramıyordu. Yerine fiyattan hemen önce `CommitmentsSection`: dürüst kanıt (uydurma rakam yok, ilerlemeyi siz onaylarsınız, veri yalıtımı, kolay iptal) ve kayıt gerektirmeyen demoya yönlendirme. **Sahte referans, logo ve kullanıcı sayısı eklenmedi** — `stats-bar.tsx`'teki karar burada da geçerli.

**İki yanlış vaat daha düzeltildi:** `features-section.tsx` veli kartı "geciken ödev bildirimleri" ve "kritik anlarda haberdar olun" diyordu; kod tabanında e-posta ya da push gönderen hiçbir şey yok. Veli panele girip bakar, dil buna göre değişti.

Mobilde yapışkan CTA eklendi (yalnız `sm` altında; masaüstünde navbar zaten sabit).

### Faz 8 — Lisans modeli (058)

İş modeli değişti: plan tabanlı yinelenen abonelikten **ön ödemeli lisansa**. Kullanıcı öğrenci sayısını ve süreyi seçer, tek seferde öder, lisans o süre boyunca geçerlidir.

**Neden abonelik bırakıldı.** Öğrenci sayısı × ay kombinasyonu sınırsız ve sağlayıcının abonelik ürünü önceden tanımlı fiyat planı istiyor — N×12 için plan üretilemez. 057'de kurulan abonelik altyapısı bu yüzden geri alındı: `iyzico-subscription.ts`, `plan-codes.ts`, webhook ve abonelik callback rotaları, `start_trial_subscription`, `mark_subscription_past_due` silindi. Kararlı ve test edilmiş olan **Checkout Form** yolu (`iyzico.ts`, imza modülü ve 29 testi, `/api/billing/callback`) olduğu gibi kaldı.

**Fiyat eğrisi.** Taban 500 TL/öğrenci/ay (KDV dahil). Süre indirimi 1 ayda %0'dan 12 ayda %35'e, adet indirimi 1-4'te %0'dan 100+'da %25'e. İkisi çarpılır. İki çapa ürün kararı olarak verildi ve teste bağlandı: `1 öğrenci × 1 ay = 500 TL`, `1 öğrenci × 2 ay = 900 TL`.

**Fiyat iki yerde hesaplanıyor ve bu bilinçli.** SQL sunucu otoritesidir — istemci tutar gönderemesin diye ödenecek rakamı veritabanı belirler. TypeScript ise arayüzün canlı hesabı; kullanıcı öğrenci sayısını değiştirdikçe tutarı anında görmeli, her tuş vuruşunda sunucuya gitmek olmaz. İkisi ayrışırsa müşteri ekranda gördüğünden başka bir tutar öder. `tests/pricing-sql-parity.test.ts` migration dosyasındaki sayıları okuyup TypeScript sabitleriyle karşılaştırıyor; biri değişip diğeri unutulursa CI kırılır. Test yuvarlamanın **yerini** de kontrol ediyor — `ROUND` çarpımın dışında olmalı, aksi hâlde iki taraf farklı kuruş üretir.

**Yuvarlama tek yerde.** Toplam otoritedir, öğrenci başına birim fiyat ondan **türetilir**. Önce birim fiyatı yuvarlayıp sonra çarpsaydık "10 × 292,50" ile gösterilen toplam tutmazdı.

**Deneme 7 güne indi.** Mevcut deneme kullanıcılarına dokunulmadı — sürelerini kısaltmak, verilmiş bir günü geri almaktır. `BLOCKED_MESSAGE` metnindeki "14 günlük" ifadesi elle yazılmıştı ve `TRIAL_DAYS` değişince sessizce yanlış olmuştu; artık koddan okunuyor ve bir test bunu kilitliyor.

**Erişim kontrolü genişledi.** 052'de yalnız deneme süresine bakılıyordu; artık ödeyen kullanıcının da bir bitişi var. Kural `workspace_access_ok()` içinde **tek yerde**: üç ayrı yerde tekrarlansaydı biri düzeltilirken diğerleri unutulur ve süresi dolmuş bir lisans bir yoldan içeri girmeye devam ederdi. `get_workspace_access_state()` yeni bir gerekçe döndürüyor: `license_expired`.

**Lisans genişletmede limit aşağı inmez.** 30 öğrencilik lisansı olan biri 5 öğrencilik ek alım yaptığında 25 öğrencisinin bir anda limit dışı kalmaması için `settle_billing_order` mevcut ve yeni sayının **büyüğünü** alıyor. Süresi dolmamış lisansın üstüne ekleniyor; erken yenileyen kalan günlerini kaybetmiyor.

**Ekranlar.** `LicenseConfigurator` (öğrenci sayısı + süre, canlı toplam, birim maliyet ve kazanılan indirim; 500 üstü görüşmeye yönlendirir), lisans durumu paneli (**durum, dönem, kalan süre, öğrenci limiti** tek bakışta), kayıt sonrası adım kart adımından lisans adımına dönüştü ve **zorunlu değil** — 7 gün ücretsiz deneme dururken satın almaya zorlamak, ürünü hiç görmemiş kullanıcıyı kapıda kaybetmek olurdu.

**Vitrinde kademe kartları yerine hesaplayıcı.** Üç sabit kart, sürekli değişen bir fiyatı temsil edemez ve "benim durumumda ne tutar?" sorusunu cevapsız bırakırdı. Hesaplayıcı bu soruyu ziyaretçi kaydolmadan cevaplıyor. Kademe olmadığı için "hangi özellik hangi pakette" sorusu da yok: **her şey her lisansta**, ve bu açıkça yazılıyor.

**Yasal metinlerdeki otomatik yenileme maddeleri geri alındı.** 057'de yazılmışlardı; ön ödemeli lisansta otomatik tahsilat yok ve olmayan bir şeyi taahhüt eden metin yanlış beyandır. **14 günlük iade güvencesi korundu** — deneme süresinden ayrı bir taahhüt ve artık her lisans alımı için ayrı ayrı geçerli.

### Faz 9 — Google girişi, partner sistemi, menü gruplaması (059)

**Google ile giriş için yeni callback yazılmadı.** `/auth/callback` zaten sağlayıcıdan bağımsız: gelen `code` değerini `exchangeCodeForSession` ile oturuma çeviriyor ve bu, e-posta bağlantılarında da OAuth'ta da aynı PKCE akışı. Rota middleware'de zaten herkese açık. Eklenen tek şey giriş ve kayıt ekranlarındaki düğme.

**Yol boyunca kapatılan gerçek boşluk:** `app/page.tsx`'teki geç kurulum dalı `user_metadata.full_name` boşsa kullanıcıyı sessizce `/login`'e atıyor ve çalışma alanı hiç kurulmuyordu. Şifreyle kayıtta ad her zaman formdan geliyordu, ama Google'da form yok. Google çoğu zaman `full_name` veriyor — garanti değil. Ad boş kalsaydı Google ile giren kullanıcı `/` ile `/login` arasında sonsuz döngüye girerdi. Yedek zinciri eklendi: `full_name` → `name` → e-postanın yerel kısmı.

**Partner atfı çerezde, sorgu parametresinde değil.** Ziyaretçi `/?ref=KOD` ile geliyor ama kaydolması dakikalar sürebilir; daha kötüsü, Google ile kaydolursa tarayıcı Google'a gidip döner ve o yolculukta sorgu parametresi **kaybolur**. Çerez, OAuth yönlendirmesinden sağ çıkmanın tek yolu. `httpOnly` — üçüncü taraf bir betiğin hangi partnerin getirdiğini öğrenmesine gerek yok.

**Kod kuralı üç yerde gerekiyordu, tek yerde duruyor.** Middleware (Edge), sunucu aksiyonu ve test. `lib/referral.ts` `next/headers` kullandığı için `server-only` ve ne Edge'de ne testte import edilebiliyor; saf kural `lib/referral-code.ts`'e ayrıldı — `lib/active-workspace.ts` ile aynı ayrım. Üç yerde elle tekrarlansaydı biri düzeltilirken diğerleri unutulur, geçersiz bir kod bir yoldan içeri girerdi.

**Atıf bir kez yazılır ve değişmez.** Çalışma alanı kurulurken yazılıyor; sonradan değiştirilebilseydi bir partnerin getirdiği müşteri başka bir partnere aktarılabilirdi. Kullanılan çerez hemen siliniyor — silinmezse aynı tarayıcıdan açılan ikinci hesap da aynı partnere yazılır ve partner bir kez tanıtım yapıp aynı kişinin bütün hesaplarından komisyon alırdı. **Geçersiz kod sessizce yok sayılıyor**: kullanıcı yanlış bir bağlantıdan geldi diye kaydı reddetmek bize müşteri kaybettirir.

**Komisyon KDV hariç matrah üzerinden.** Fiyatlar KDV dahil yayınlanıyor; KDV devlete gidiyor ve bizim gelirimiz değil. Brüt üzerinden komisyon ödemek, olmayan bir gelirin payını dağıtmak olurdu. Hakediş `settle_billing_order` içinde, sipariş `paid` olduktan **sonra** üretiliyor; sipariş açılırken üretilseydi tamamlanmayan her denemede sahte hakediş birikirdi. `billing_order_id` üzerindeki `UNIQUE`, tekrarlanan callback'e karşı ikinci güvence.

**Partner, kiracının verisine ortak değil.** `get_partner_referrals()` bilinçli olarak dar: çalışma alanı adı, tarih, hakediş. Öğrenci adı, öğrenci sayısı, ödeme tutarı ve kullanıcı e-postası **yok**. Partner bir satış ortağı; getirdiği müşterinin öğrencilerini görmesi için hiçbir sebep yok ve o veriler reşit olmayan kişilere ait.

**Menü gruplaması `<details>` ile.** Depoda accordion primitifi yoktu ve `NavItem` düzdü. Yeni bir bağımlılık ya da elle yazılmış açılır kapanır mantığı yerine tarayıcının kendi öğesi kullanıldı: klavye desteği, ekran okuyucu davranışı ve JavaScript kapalıyken çalışması yerleşik geliyor. Grup, içinde aktif bir sayfa varken açık başlıyor — kullanıcı bulunduğu yeri menüde göremezse kaybolur; bir kez dokununca tercihi kazanıyor. Dar rail'de grup açılmıyor, alt öğeler doğrudan listeleniyor.

**Kitap Havuzu ve Müfredat Şablonları gruba alınmadı.** Adları öğrenci ekranlarındakilere benzese de bunlar çalışma alanı seviyesi — bir kez kurulur, bütün öğrenciler için geçerlidir. Gruba almak, "öğrenciye kitap atama" ile "havuza kitap ekleme"yi aynı iş gibi gösterirdi.

### Faz 10 — Destek merkezi ve yönetim paneli (060)

**En kritik karar: admin her şeyi görmez.** Bu ürün reşit olmayan öğrencilerin akademik verisini işliyor; "yönetici her şeyi görür" varsayılanı burada savunulabilir değil.

Admin ekranları **blanket RLS bypass ile beslenmiyor**. Her görünüm, yalnız ihtiyacı olan alanları döndüren ayrı bir `SECURITY DEFINER` fonksiyonla besleniyor ve her biri girişinde `is_platform_admin()` kontrol ediyor. Admin şunları görür: çalışma alanı adı, sahibi, kayıt tarihi, aktif öğrenci **sayısı**, lisans durumu, toplam ödeme. Görmediği: öğrenci adı, ödevi, ilerlemesi, notları. Kısıt arayüzde değil RPC'de — arayüzde saklamak, veriyi tarayıcıya göndermiş olmak demekti. 049'daki P0 sızıntısının dersi bu: geniş bir okuma yolu açmak, o yolun bir gün yanlış elde olacağı anlamına gelir.

**Admin bayrağı hiçbir arayüzden değiştirilemez.** `profiles.is_platform_admin` yalnız veritabanından elle atanıyor. Kendi kendini admin yapabilen bir uç, tanımı gereği bir güvenlik açığıdır.

**Yetki kontrolü layout'ta, middleware'de değil.** Middleware Edge'de koşuyor ve her istekte bir veritabanı sorgusu daha eklemek uygulamanın tamamını yavaşlatırdı; admin sayfaları nadir açılıyor. Asıl savunma zaten orada da değil — her RPC kendi içinde kontrol ediyor. Layout yalnız yetkisiz kullanıcıyı boş ekranla baş başa bırakmamak için var.

**`is_staff` istemciden gelmiyor.** Hem kullanıcı hem admin aynı `reply_support_ticket` fonksiyonunu kullanıyor; mesajın destek ekibinden olup olmadığını sunucu çağıranın yetkisine bakarak türetiyor. İstemciye bırakılsaydı bir kullanıcı kendi mesajını "Destek Ekibi" gibi gösterebilirdi.

**Talep durumu otomatik.** Destek yanıtladıysa `answered`, kullanıcı yazdıysa `open`. Elle durum yönetmek, kimsenin güncellemediği ve bu yüzden yalan söyleyen bir alan üretir.

**Talep ve ilk mesaj tek işlemde açılıyor** — ikisi ayrı çağrı olsaydı, mesaj yazılamadığında gövdesi boş bir talep kalırdı.

**Partner kodları arayüzden oluşturulmuyor.** Yeni partner bir anlaşma sonucu ve nadir bir işlem; arayüzden eklenebilseydi yanlışlıkla oluşturulan bir kod komisyon yükümlülüğü doğururdu. "Ödendi işaretle" iki adımlı ve tutarı tekrar gösteriyor: yanlışlıkla tıklanan tek bir düğme, ödenmemiş bir hakedişi ödenmiş gösterir ve partner parasını hiç alamaz — üstelik kayıt onu haklı çıkarmaz.

**Kiracı izolasyon testi genişletildi.** `workspace_licenses`, `billing_orders`, `support_tickets`, `support_messages`, `partners`, `partner_commissions`, `audit_events`, `usage_counters` anon anahtarla okunamıyor; dört admin RPC'sinin anon çağrıyı reddettiği de test ediliyor. Destek tabloları özellikle riskli: kullanıcı destek mesajına e-posta, ekran görüntüsü tarifi, hatta şifre yazabilir.

### R7-03 Revize — Sayfa ile takipte opsiyonel test aralığı (061)

`MatMuh_R7_03_REVIZE_..._04_Eylul_2026.pdf` önceki R7-03 belgesinin yerine geçiyor ama kendi ifadesiyle **"önceki R7-03 yapısı korunur"**. Korunan her şey zaten uygulanmıştı (047, 048); şartnamenin kendi kontrol sayıları da testte duruyordu. **Tek yeni şey vardı:** sayfa ile takip edilen kaynaklarda İlk/Son Test alanlarının opsiyonel ve yalnız bilgi amaçlı tutulabilmesi. Gerçek vaka Barış İntegral Fasikülü.

**Belgenin kırmızı çizgisi:** *"Aynı kaynakta iki ayrı ilerleme sayacı oluşmaz."*

**Keşifte iki belirleyici bulgu çıktı.** Birincisi: bugüne kadar `test_start`/`test_end` bilgi değil **üretim girdisiydi** — depodaki her `INSERT INTO book_tests` bir aralıktan `generate_series` ile satır üretiyor. Sayfa kitaplarında aynı sütunları yazmak, bu deseni yanlışlıkla tetikleyebilecek tek riskti. İkincisi: görüntüleme altyapısı **zaten vardı** — `section-title.tsx` ve `book-page-map.tsx` `formatTestRange(section.testStart, section.testEnd)` çağırıyor, `lib/book-map.ts` sütunları zaten seçiyor. Sayfa bölümlerinde veri hiç yazılmadığı için görünmüyordu. Yani iş sanıldığından küçüktü.

Ayrıca ilerleme hesabı hiçbir yerde bu sütunları okumuyor; yüzdeler yalnız `book_tests` satırlarından geliyor. Bu, belgenin kırmızı çizgisinin **mimaride zaten garanti** olduğu anlamına geliyordu: satır üretmeyen bir aralık ilerlemeyi bozamaz.

**Ayrı sütun açılmadı.** `info_test_start` gibi ikinci bir çift cazipti ama `test_start`/`test_end`'in anlamı zaten "kitapta yazan test aralığı" — basılı kitap hakkında bir olgu. Aralığın takip birimi üretip üretmediği sütunun değil **`tracking_mode`'un** işi. Kullanıcının seçtiği dönüşüm davranışı da bunu doğruluyor: sayfa→test geçişinde aralıklar takip verisine dönüşüyor; ayrı sütun olsaydı bu "bir sütundan diğerine kopyala" gibi yapay bir iş olurdu.

**Karşılığında üretim yolu sıkıca kapatıldı.** `set_section_test_range_info` yalnız iki sütunu güncelleyen tek `UPDATE`'ten ibaret — "bilgi amaçlı" olması bir yorum vaadi değil, kodun kendisi. Fonksiyon test kitaplarını reddediyor: orada aralık girmenin tek meşru yolu üretken RPC'ler, ikisinin de aynı sütuna yazması iki doğruluk kaynağı demekti. `add_book_subsection` de artık sayfa kitaplarını **açıkça** reddediyor; bugüne kadar dolaylı olarak ("bu bölümün kendi testleri var") reddediyordu ve kazara çalışan bir korumaya güvenmek, bir gün o kazanın bozulması demektir.

**Sayfa → Test dönüşümü** (kullanıcı kararı): `preview_tracking_mode_change` kaç bölümde aralık olduğunu ve kaç test oluşacağını **hiçbir şey değiştirmeden** söylüyor; `set_book_tracking_mode` aralık varken onaysız çağrıda hata veriyor. Rakamlar sunucudan geliyor — arayüzün kendi hesabını yapması, sunucunun yapacağından farklı bir sayı göstermesi riskini doğururdu. Test modundan çıkarken aralıklar **silinmiyor**: öğretmenin girdiği veri mod değişti diye kaybolmamalı.

**Ekranda:** sayfa kitabında Kapsam sütunu `sf. 1-22 · Test 1-6` gösteriyor ve aralık meta satırından çıkarılıyor — aynı bilgiyi iki yere koymamak için. Test kitaplarında hiçbir şey değişmedi. Ödev satırlarına dokunulmadı; belgenin örneği açık: *"Ödev: Barış İntegral · sf. 1-22"*. Oraya test aralığı koymak öğrenciye yapmayacağı bir işi göstermek olurdu.

**Testler:** Barış fasikülünün sekiz bölümü fixture olarak duruyor. En önemlisi, takip biriminin **sayfadan** geldiğini ve test aralıklarının toplamının (33) sayfa sayısıyla (200) karıştırılamayacağını kaydeden test — "ikinci sayaç yok" kuralının kanıtı. Aralıksız üç bölümün (ÖSYM Bakış, Son Bakış, Kişisel Testler) etiketinde test kalıntısı kalmadığı da kilitli. 3D TYT'nin 104/177 sayıları **değişmedi**: revizyon eskiyi bozmadı.

**Yan iş:** `/admin` hiçbir yerden bağlantılı değildi, adresi elle yazmak gerekiyordu. Platform yöneticisine kenar çubuğunda "Yönetim" bağlantısı eklendi. Bu bir yetki kapısı **değil**, yalnız keşfedilebilirlik — asıl kontrol `/admin` layout'unda ve her admin RPC'sinin içinde; bayrak istemcide değiştirilse bile hiçbir veri görünmez.

**R7 sonrası bekleme listesi:** reddedilen ödevde öğrenciye geri bildirim metni; öğrenci mobil ödev ekranının kompakt revizyonu; aynı kitapta ardışık çoklu hedefler (Hedef 2/3) için UI; toplu kitap içe aktarma. **R7-02 dışında bırakılanlar** (bilinçli): otomatik kaynak öneri motoru, %70 ilerleme eşiği, konu eşiği ile kaynak başlatma, kaynak zorluk puanları, zorunlu tam müfredat eşleştirmesi.


### R7-03 — Kitap eklemede alt bölüm: ikinci adım

Şartnamenin değişiklik listesi ("+ Alt Bölüm Ekle") yalnız DÜZENLEME ekranında karşılanmıştı. Kitap **ekleme** ekranı hâlâ düz bölüm + test sayısı istiyordu; öğretmen 3D TYT'yi eklerken alt bölüm giremiyor, kitabı yanlış şekilde kaydedip sonra tek tek dönüştürmek zorunda kalıyordu. 076'daki dönüştürme RPC'sine ihtiyaç duyulmasının sebebi de buydu: ekleme ekranının ürettiği veri baştan yanlış biçimdeydi.

**Neden tek adım değil.** Alt bölüm kaydı bölümün ID'sine bağlanır — şartnamenin kendi cümlesi: *"İç kimlik test numarasıyla değil ilgili Bölüm/Alt Bölüm kaydının ID'siyle tutulmalı."* O ID'ler kitap kaydedilmeden yoktur. Tek adımda yapılsaydı istemcinin geçici kimlik uydurup sunucuda eşlemesi gerekirdi; yani tam olarak şartnamenin kaçınmamızı istediği şey. İkinci gerekçe daha sıradan: form zaten 400 satır ve 30 bölümlü bir kitapta iç içe iki dizi alanı ekrana sığmıyor.

**Adım isteğe bağlı.** Alt bölüm zorunlu değildir (§1), bu yüzden "Alt bölüm eklemeden bitir" her zaman açık. **Sayfa kitapları bu adımı hiç görmez**: 061'de `add_book_subsection` sayfa kitaplarını açıkça reddediyor, öğretmeni yapamayacağı bir ekrana göndermek adımı gereksiz bir engele çevirirdi.

**Yeni bileşen yazılmadı.** İkinci adım düzenleme ekranındaki `SubsectionList`'i olduğu gibi kullanıyor — hem ekleme hem dönüştürme yolunu zaten o biliyor. Kopyalansaydı iki ekran bir gün farklı davranırdı.

### R7 / Site Testi 05 — Haftalık Akış (077)

Belgenin tespiti: mevcut "Haftalık Plan" ekranı haftayı hiç takip etmiyordu; kitap haritasından çalışma seçip yayınlıyordu. Yani "ne veriyorum?" sorusunu çözen bir ekrana, "öğrenci bu haftayı nasıl götürüyor?" sorusunun adı verilmişti. Ad ve görev ayrıldı: **Ödev Planlama** yük yerleştirir, **Haftalık Akış** yerleşen yükü yönetir. Yol (`homework/new`) değişmedi — kayıtlı bağlantıları kırmanın karşılığı yok, sorun adlandırmaydı.

**Asıl veri sorunu tarihin yetmemesiydi.** Bir ödevin tek zaman bilgisi `homework_batches.due_date` idi. Belge (§5): *"Ödevin yalnız bir son teslim tarihi olması yeterli değildir. Her ödevin hangi Haftalık Akış'a ait olduğu da açıkça tutulmalıdır."* Aidiyeti tarihten çıkarmak neden yetmiyor: akışın kapanışı sonradan taşındığında, 20 Eylül'e verilmiş bir ödev birden başka bir haftaya ait görünürdü. `weekly_flow_id` bu yüzden türetilmiş değil **kayıtlı**; geçmiş akışların "değişmeden arşivlenmesi" (kabul #12) ancak böyle mümkün. Sütun nullable ve öyle kalmalı: akış kavramından önceki bütün ödevleri uydurma bir haftaya bağlamak, olmayan bir geçmişi kaydetmek olurdu.

**İkinci deadline doğmasın diye tek sütun.** `due_at` akışın tek resmi kapanışıdır; `due_source` yalnız o tarihin nereden geldiğini söyler (`anchor` / `custom`). Ayrı bir "ana temas tarihi" sütunu açmak cazipti ama iki tarih bir gün ayrışır ve hangisinin resmi olduğunu kimse bilemezdi — kabul #3'ün tam tersi. Ana temastan gelen öneri kaydedilmez, ekranda anlık hesaplanır; öneri ile kayıt karışırsa öğretmenin koymadığı bir söz doğar.

**"Tek aktif akış" kuralı şemada, arayüzde değil.** `uq_weekly_flows_one_active` kısmi tekil indeksi. Uygulama katmanında kalsaydı iki sekmeden aynı anda akış açan bir öğretmen kontrolü yarıştırabilirdi.

**Zamanında teslim bir fotoğraftır, oran değil.** Kapanış anında `on_time_delivered`/`on_time_total` yazılır ve bir daha değişmez. Tamamlanma oranından türetilemez: geç teslimler sonradan eklenince oran 135/135'e çıkar, ama "110'u zamanında geldi" bilgisi o an kaydedilmezse geri getirilemez. Fotoğraf SQL'de çekiliyor — istemciye hesaplatmak, iki tarayıcının iki farklı sayı yazması demekti. Ölçüt **öğrencinin gönderimi**, öğretmenin onayı değil (kabul #8): onaya bağlansaydı öğretmenin geç bakması öğrenciyi geç teslim etmiş gösterirdi.

**Tempo yayın anından başlar**, akışın açılışından değil (§4). Belgenin örneği: ödev Pazartesi 13:00'te görünür olduysa öğrenci Pazar sabahından beri gecikmiş sayılmaz. Açılış kullanılsaydı öğretmenin geç yayınladığı bir haftada öğrenci borçlu doğardı. Yük hiç yayınlanmadıysa tempo **yoktur** (null) — sıfır yükü sıfır güne bölüp "kritik" demek, henüz iş verilmemiş öğrenciyi suçlamak olurdu.

**Durum bildirimindeki sabit "3 günde bir" tek mantık olmaktan çıktı** (kabul #10). İki günlük bir akışta anlamsız, on günlük bir akışta geç kalıyordu. Artık iki tetikleyici var ve ikisi de yeterli: akışın ortası geçtiyse (ritim) ya da teslim sessizliği eşiği aşıldıysa (hareket). Sessizlik metni bilinçli olarak bir olgudur, yargı değil — belgenin kendi uyarısı: *"Bu, 'çalışmıyor' anlamına gelmez."*

**Ödeve bağlama yayından sonra ve ayrı yapılıyor.** Aidiyet yayının ön koşulu değil: aktif akışı olmayan öğrenciye ödev verilememesi saçma olurdu. Bağlanamazsa parti akışsız kalır — kaybolmaz, yalnız bu haftanın toplamına karışmaz (kabul #7). Karar `attach_batch_to_flow` içinde; arayüzde tarih karşılaştırılsaydı sunucuyla bir gün ayrışırdı.

**Kapsam sınırı belgenin kendisinden:** öğrencinin günlük dağıtımı (sürükle-bırak, "güne taşı", mobil görünüm) R7-05'in *"sonraki adım"* diye işaretlediği iştir, bu yüzden `planned_for_date` tablosu açılmadı. Açılsaydı kimsenin yazmadığı ve bu yüzden yalan söyleyen bir sütun olurdu. Ekrandaki dağıtım cümlesi şimdilik "akış açılışındaki yük" ile "sonradan eklenen" ayrımından üretiliyor; öğrenci ekranı geldiğinde `plannedUnits` gerçek dağıtımdan okunacak, cümle değişmeyecek.

**Yan bulgu:** 074'ün dört tablosu (`student_groups`, `student_services`, `group_sessions`, `service_sessions`) kiracı izolasyon testine hiç eklenmemişti. Bunlar reşit olmayan öğrencilerin haftalık programını ve kiminle ne zaman görüştüğünü taşıyor; listeye girmeyen tablo, o dosyanın hiç bakmadığı tablodur. `weekly_flows` ile birlikte eklendi.

### R7 / Site Testi 03 — Öğrenci menü mimarisi

Öğrenci sekme şeridi on üç bağlantıyı aynı seviyede gösteriyordu ve bazıları farklı adlarla **aynı veri ailesine** hizmet ediyordu: Kitaplar ile Kaynak Planı aynı kaynak setinin iki derinliği, Ödevler ile Haftalık Plan aynı ödev sürecinin iki parçası. Belgenin tespiti: öğretmen "ödev vereceğim" derken hangi sekmeye gideceğini düşünmek zorundaydı.

Şerit dokuz başlığa indi: **Genel Bakış | Haftalık Akış | Ödevler | Kaynaklar | Akademik Akış | Görüşmeler | Koruma Havuzu | Rapor | Diğer.**

**Hiçbir rota değişmedi.** Belge bunu açıkça şart koşuyor — *"mevcut ekranların veri ve işlevleri silinmez; öncelik, rota ve menü hiyerarşisini düzeltmektir."* Değişen yalnız etiket, sıra ve gruplama; kayıtlı bağlantılar ve tarayıcı geçmişi çalışmaya devam ediyor. `mufredat` slug'ı "Akademik Akış" adını aldı ama yolu hâlâ `curriculum`.

**Aile başlığı tıklanabilir, çünkü ara ekran yasak.** Belge §4: *"İki büyük karttan oluşan zorunlu bir ara açılış ekranı yapılmamalıdır."* Bu yüzden `LinkTab` grubunun kendi `href`'i var ve o `href` ilk alt görünümüyle **aynı olmak zorunda** — "Kaynaklar"a tıklayan doğrudan Kitaplar'a gider, diğer alt görünüme yanındaki okla geçer. Kural testte kilitli; ayrışırsa başlık bir seçim ekranına dönüşmüş demektir.

**"Diğer"in hedefi yok** ve bu istisna bilinçli: altındaki üç ekranın (Veliler, Öğretmen Hafızası, Öğrenci Ayarları) hiçbiri varsayılan sayılamaz, hedef verilseydi tıklama rastgele birine giderdi. Tip tarafında ayrım `href`'in isteğe bağlı olmasıyla kuruldu; ayrı bir "grup" tipi açmak `LinkTabs`'ın üç sayfadaki mevcut kullanımını da değiştirmeyi gerektirirdi.

**Aktif sekme kuralı saf fonksiyona çekildi** (`activeStudentTab`). İki ayrı mantık taşıyor — Genel Bakış rotasında sorgu parametresi, alt rotalarda en uzun yol eşleşmesi — ve ikisi de sessizce bozulabiliyor: `base` her alt rotanın önekidir, naif bir `startsWith`'te Genel Bakış hep aktif çıkar. Şerit bir client component içinde render edildiği için kural ekranda ancak jsdom kurarak doğrulanabilirdi; saf fonksiyon olarak `tests/student-tabs.test.ts` bunu 20 durumla kilitliyor. Test ayrıca **hiçbir ekranın düşmediğini** de doğruluyor (belge §9 kabul maddesi): bir yol gruplama sırasında listeye yazılmazsa ekran erişilemez olur ama ne tip kontrolü ne derleme ses çıkarır.

**Panel etiketleri şerit etiketleriyle eşitlendi.** `studentOverviewTabs[].label` sayfa başlığı olarak da basılıyor (`title={tab.label}`); "Akademik Not" → **Öğretmen Hafızası**, "Ödevler" → **Yayınlanan Ödevler**, "Durum" → **Durum Bildirimleri**. Ayrışsalardı "Öğretmen Hafızası"na tıklayan kullanıcı "Akademik Not" başlıklı bir sayfa görürdü. Slug'lar değişmedi.

**Durum Bildirimleri geçici olarak "Diğer"de.** Hedefi Haftalık Akış'ın içidir (R7/05 §8) ama o ekranın alt sekmeleri henüz yok. Şeritten şimdi silmek, çalışan bir ekranı erişilemez bırakırdı; Haftalık Akış sekmeleri gelince bu satır kalkacak.

**Bu revizyonda yapılmayan:** Kaynaklar ailesi şimdilik mevcut iki ekranı tek başlık altında topluyor; Kitaplar ve Kaynak Planı **birleştirilmedi**. Belge de bunu istemiyor — *"Birleştirme, mevcut ekranları silmek veya tek bir karmaşık sayfada eritmek anlamına gelmez."*

### R7 / Site Testi 05 devamı — alt sekmeler, günlük dağılım ve 077'nin açık hatası

**077 teslim edilmişti ama "Haftalık akışı aç" hiç çalışmıyordu.** Gerçek bir öğrencide denendiğinde her seferinde yabancı anahtar hatası veriyordu; kullanıcı yalnız genel "İşlem tamamlanamadı" mesajını görüyordu. Sebep 077:189'da akışı açan kişinin `auth.uid()` ile yazılmasıydı, oysa `created_by_profile_id` sütunu `profiles(id)`'ye referans veriyor — `auth.uid()` ise `profiles.auth_user_id`'nin karşılığı. Aynı sütunu 075:267 zaten DOĞRU yardımcıyla (`public.current_profile_id()`) yazıyordu; hata kalıp değil, 077'ye özel bir dikkatsizlikti.

Düzeltme **078**'de `CREATE OR REPLACE` ile geldi; 077 metnine dokunulmadı — çalıştırılmış bir migration, veritabanında olan ile depoda yazan arasındaki tek bağdır.

**Hatanın sınıfı teste bağlandı** (`tests/profile-id-usage.test.ts`). Tip kontrolü de mevcut testler de bunu yakalayamazdı: RPC gövdesi SQL, TypeScript yalnız çağırıyor ve CI'da canlı veritabanı yok. Depodaki bütün meşru `auth.uid()` kullanımları onu `auth_user_id` ile *karşılaştırıyor*; hiçbiri bir sütuna *değer olarak yazmıyor*. Kural bu: yazılırsa test kırılır. 077'nin kendi satırı adıyla istisna listesinde ve sayısı kilitli — istisna genişlerse aynı hata sessizce çoğalmış demektir.

**Alt sekmeler (§8).** Ekran düz bir kart ızgarasıydı; belge *"Haftalık Akış bütün sistemi tek ekrana doldurmamalı"* diyor. Dört özet kart sekmelerin ÜSTÜNDE sabit kaldı — "3-5 saniyede cevap" ölçüsü bir sekme seçmeyi gerektirmemeli. Sekmeler aynı tabloyu iki kez göstermiyor; her biri ayrı bir eksen: **Aktif Akış** parti ekseni ("ne verdim, ne kadarı geldi?"), **Kaynaklar** kaynak ekseni ("hangi kitaptan ne kadar?"), **Günlük Görünüm** zaman ekseni, **Yeni Eklenenler** sonradan gelen yük, **Geçmiş Haftalar** arşiv. Sekme URL'de (`?sekme=`) taşınıyor; öğrenci şeridi bu parametreyi yalnız Genel Bakış rotasında okuduğu için çakışma yok.

**Günlük dağılımda yalnız TEK eksen çiziliyor.** Belgedeki hedef ekranda "Planlanan (dağıtılan)" ve "Tamamlanan" diye iki çubuk sırası var; ikincisinin verisi gerçek, birincisininki yok. Öğrencinin yükü günlere kendi dağıtması R7-05'in açıkça *"sonraki adım"* diye işaretlediği iş ve 077 bu yüzden `planned_for_date` sütununu bilinçle açmadı. Olmayan sütundan çubuk çizmek, kimsenin yazmadığı bir veriyi grafiğe dönüştürmek olurdu. Ekranda eksikliğin kendisi yazıyor.

`dailyDelivery()` gün sınırını **yerel takvimle** çiziyor (`localDateString`, Europe/Istanbul). `toISOString().slice(0,10)` kullanılsaydı gece 00:00-03:00 arasında yapılan teslim bir gün geriye kayardı — gece çalışan öğrencinin işi yanlış güne yazılırdı. Pencere dışındaki geç teslimler son güne EKLENMİYOR, ayrıca sayılıyor: o gün yapılmamış bir işi o güne yazmak grafiği yalan söyletirdi.

### R7 / Site Testi 05 — ödev akışa bağlandı, ana temas değişikliği soruluyor

**Son teslim artık akıştan miras alınıyor** (kabul #4, §1). Ödev Planlama'nın sağ panelinde tarih boş bir alan değil; aktif akışın kesinleşmiş kapanışı yazıyor — *"Aktif Haftalık Akış'tan otomatik"* — ve yanında tek işlem var: **Değiştir**. Belgenin cümlesi buydu: *"Öğretmene aynı tarihi tekrar seçtirmek gerekmez."* Akış yoksa alan eskisi gibi elle girilir ve bunun sonucu da yazıyor: ödev bir haftaya bağlanmaz. Kaydedilmiş taslak akışın varsayılanını **ezer** — öğretmen o taslakta tarihi bilinçle değiştirmiş olabilir, sessizce geri almak yaptığı işi silmek olurdu.

**Senaryo B artık görünür.** "Farklı son teslim" seçildiğinde tarihin sonucu anında yazılıyor: aktif haftanın içinde mi kalıyor, yoksa kapanışı aşıp gelecek akışa mı gidiyor. Yayından sonra parti akışa bağlanamadıysa bu da söyleniyor. Önceden sonuç yalnız `console.error`'a gidiyordu: son teslimi kapanışı aşan ödev sessizce akışsız kalıyor, öğretmen "yayınlandı" görüp haftanın toplamına eklendiğini sanıyordu. Yayın **başarılıdır**, bu yüzden hata değil uyarı olarak dönüyor.

**`flowMembership` sessizce SQL'den ayrışmıştı.** TypeScript zaman damgalarını (`getTime`) karşılaştırıyordu, `attach_batch_to_flow` (077:367) ise `due_date > (due_at AT TIME ZONE 'Europe/Istanbul')::DATE` ile **günleri**. Ödevin son teslimi bir DATE, akışın kapanışı saatli bir andır; kapanışı Pazar 10:00 olan bir haftada aynı güne verilen ödev SQL'de bağlanıyor, arayüzde "gelecek hafta" görünüyordu. Fonksiyon gün düzeyine çekildi ve ayrışma `tests/weekly-flow-sql-parity.test.ts` ile kilitlendi — migration metnindeki karşılaştırma biçimi (`::DATE`, saat dilimi, `>` operatörü) okunuyor. İki tarafın aynı soruyu iki farklı cevaplaması, haftanın toplam yükünü ve tempo hesabını doğrudan yalancı yapar.

**Ana temas ertelenince kapanış TAŞINMAZ, SORULUR** (kabul #11, §4). `shouldAskToMoveDue()` 077'de yazılmış ve test edilmişti ama hiçbir yerden çağrılmıyordu; RPC'nin yorumu arayüzün soracağını vaat ediyordu, arayüz sormuyordu. Artık `rescheduleSessionAction` ertelenen oturumun ana temas olup olmadığını `deriveMainContact` ile belirliyor (ikinci bir öncelik listesi yazılmadı — iki ekran farklı hizmeti ana temas sayabilirdi) ve öğretmene soruyor. Yeni kapanış, oturumun yeni saatinden `submission_offset_minutes` düşülerek bulunuyor: online grup dersindeki "ders − 6 saat" kuralı tam olarak bu paydır.

**Özel son teslim seçilmişse soru sorulmuyor**, hatırlatma yapılıyor: *"Haftanın son teslimi özel seçilmiş; ana temas değişikliği bu tarihi değiştirmedi."* Belgenin kendi kuralı — öğretmen o haftanın kapanışını zaten elle kurmuşsa sistem onu ne değiştirir ne de tekrar sorar.

### R7 / Site Testi 05 — Durum Bildirimleri Haftalık Akış'a taşındı (079)

**İki saat birbirinden habersiz işliyordu.** 016 bildirimi tek bir sabite bağlıyordu: son bildirimden `interval_days` (varsayılan 3) gün sonra bir tane daha. Bu saat haftadan hiç haberdar değildi — iki günlük bir akışta 3 gün sonra sorulan bildirim hafta kapandıktan sonra geliyor, on günlük bir akışta ise takvimle konuşuyordu. Daha kötüsü: öğrenci beş gündür hiç teslim yapmamış ve son bildirimini dün vermişse sistem susuyordu, oysa asıl sorulacak an tam orasıydı.

077 bu kuralı TypeScript'te zaten yazmıştı (`checkInDue`) — iki tetikleyici, ikisi de yeterli: akışın ortası geçtiyse (**ritim**) ya da teslim sessizliği eşiği aşıldıysa (**hareket**). Ama fonksiyon **hiçbir yerden çağrılmıyordu**; bildirimi üreten `ensure_student_check_ins` hâlâ yalnız sabiti biliyordu. Yazılmış, test edilmiş ve kullanılmamış bir kural, olmayan bir kuraldır.

**`due_at` artık üç adaydan en erkeni** (`LEAST`): 016'nın sabiti (**taban** — akışı olmayan öğrencide tek ölçü budur ve kaldırılsaydı o öğrencilerde bildirim büsbütün dururdu), akışın orta noktası, ve son teslim + 3 gün. Belge iki tetikleyici için de *"ikisi de yeterli"* diyor; yeterli koşulların birleşimi ilk gerçekleşenin zamanıdır. Her aday `anchor_at`'ten sonra olmak zorunda — aksi hâlde geçmişte kalmış bir orta nokta her sayfa yüklenişinde "vakti geçmiş" bir bildirim doğururdu.

**Bildirimin haftası türetilmiyor, kaydediliyor** (`weekly_flow_id`). Akışın kapanışı sonradan taşınabiliyor (`set_weekly_flow_due`) ve o anda tarih karşılaştırmasıyla bakan her sorgu bildirimi başka bir haftaya kaydırırdı — 077'nin `homework_batches.weekly_flow_id` için verdiği gerekçenin aynısı. Sütun nullable: akış kavramından önceki bildirimleri uydurma bir haftaya bağlamak, olmayan bir geçmişi kaydetmek olurdu.

**Sessizlik eşiği iki tarafta da aynı sayı** — `tests/check-in-rhythm-sql-parity.test.ts` migration metnindeki günü `DELIVERY_SILENCE_DAYS` ile karşılaştırıyor. Ayrışsalardı ekran *"3 gündür teslim yok, bu yüzden soruldu"* derken bildirim başka bir sebeple açılmış olurdu; öğretmene yanlış gerekçe gösterilirdi.

**Ekran Haftalık Akış'ın altına taşındı** (§8). Periyot ayarı da onunla birlikte geldi: ayarı yapılandırdığı şeyden ayırmak, öğretmeni "bu sayı nereyi etkiliyor?" sorusuyla baş başa bırakırdı. Eski `?sekme=durum` bağlantıları **yönlendiriliyor** — kayıtlı linkler ve tarayıcı geçmişi özete düşseydi kullanıcı aradığı ekranı bulamadan "kaldırılmış" sanırdı. Genel Bakış'taki iki sorgu da silindi: bırakılsalardı her açılışta hiç okunmayan iki gidiş-dönüş çalışırdı.

### R7 / Site Testi 01 — Dashboard operasyon ekranı oldu (080)

**Ekranın sorduğu soru değişti.** Eski `teacher_student_overview_view` öğrencinin KİTAP İLERLEMESİNİ özetliyordu: toplam test, tamamlanan test, kitap sayısı. Belge bunların hepsini ekrandan çıkarıyor — *"Kitap ilerleme detayları, test/sayfa dağılımları ve uzun raporlar bu ekranda sürekli görünmemelidir."* Yerine dört soru geliyor: kim ne kadar teslim etti, kim benim kontrolümü bekliyor, kim gecikti, sıradaki temasım kiminle ne zaman.

**Eski view silinmedi.** `/teacher/tasks` ve öğrenci listesi hâlâ onu okuyor; yeni ekranın ihtiyacı diye çalışan iki ekranı bozmanın karşılığı yok. İki view yan yana duruyor, her biri kendi sorusunu yanıtlıyor.

**§7.2 sınırı bu revizyonla kalktı.** `lib/student-overview.ts`'in başlığı R5.5'ten beri şunu yazıyordu: *"Ana ekran YORUMLAYICI RİSK/SAĞLIK/DÜZEN PUANI ÜRETMEZ."* R7/01 tam tersini istiyor: *"Öğretmen elle 'Yolunda / Geride' seçmeyecek. Sistem dört veri kümesini birlikte okuyacak."* Değişiklik bilinçli ve buraya yazılıyor — sessizce yapılsaydı altı ay sonra hangi kuralın geçerli olduğunu kimse bilemezdi.

**Durum motoru tempo bandıyla karıştırılmamalı.** `paceBand()` (R7/05) da dört etiket üretir ama başka bir soruyu yanıtlar: "bu öğrenci haftalık yükü yetiştirir mi?" — yalnız tempo. `computeStudentStatus()` ise OPERASYON TRİYAJIDIR: teslim yüzdesi, beklenen yüzde, temasa kalan süre, gecikmiş ödev ve gecikmiş bildirim birlikte okunur. Öğretmenin sorusu "kimle ilk ilgilenmeliyim?"dir. İkisi tek fonksiyona sıkıştırılsaydı, biri değiştiğinde diğeri sessizce bozulurdu.

**Eşikler SQL'e GÖMÜLMEDİ.** Belge açıkça *"kodda sabit gömülmek yerine ayarlanabilir konfigürasyon olarak tutulması önerilir"* diyor; SQL'e gömülen bir eşik ayarlanabilir değildir, değiştirmek migration gerektirir. View yalnız kararın GİRDİLERİNİ döndürüyor, karar `STATUS_THRESHOLDS`'ta.

**Teslim kesim saati temasın kendisi değil.** §6: *"Dashboard hesabı her zaman ders başlangıcını teslim sonu kabul etmemeli. Online grup dersinde ödev, ders başlangıcından 6 saat önce teslim edilmiş olmalı."* Bu pay 074'te zaten modellenmişti (`submission_offset_minutes`); yeni bir kural yazılmadı, hazır değer `student_next_contact_view`'da düşülüyor. Beklenen ilerleme de bu kesim üzerinden hesaplanıyor — ders saati üzerinden hesaplansaydı öğrenciye olmayan altı saat tanınırdı.

**Sıralama alfabetikten `next_contact_at ASC`'ye geçti** (§6). Bugünkü görüşmeler en üstte, temassız öğrenciler sonda. Bugünkü satır yalnız küçük bir "BUGÜN" etiketiyle vurgulanıyor; belge *"tüm satır yoğun renge boyanmaz"* diyor ve renk yalnız sinyal veriyor.

**Not içeriği Dashboard'a HİÇ İNMİYOR.** View `has_important_note` diye bir BOOLEAN döndürüyor, metni değil. Metni döndürüp arayüzde gizlemek yetmezdi: veri tarayıcıya inerdi. Gerekçe belgede yazılı — *"Zoom/Meet ekran paylaşımında öğretmenin özel notu açığa çıkmamalıdır."* `noticeSignal()` notun metnini parametre olarak bile almıyor; alsaydı bir gün birinin onu ekrana basması an meselesiydi.

**"Bu hafta tamamlanan" kartı kaldırıldı** (*"öğrenci bazında anlamlı olmadığı için toplam kart gereksiz"*), yerine **Yaklaşan Temaslar** geldi. Bu kartın HEDEFİ YOK ve bu bilinçli: belge onu "sıradaki ders/koçluk listesi"ne bağlamak istiyor ama öyle bir ekran henüz yok. Kırık bir bağlantı koymaktansa bağlantısız bırakmak doğru — tablo zaten sıradaki temasa göre sıralı.

**Bugünkü temas sayısı öğrenci başına "sıradaki" temastan türetilmiyor:** bir öğrencinin aynı gün iki görüşmesi olabilir ve yalnız biri "sıradaki"dir. Ayrı sorgu geniş bir pencere çekip günü YEREL takvimle eliyor — sabit bir +03:00 varsaymamak için.

### R7 / Site Testi 02 — üst şerit kalktı; ve "zamanında teslim" onay saatini ölçüyordu (081)

**Global üst şerit öğrenci rotalarında çizilmiyor.** Belgenin "SİL" maddesi: *"LGS / YKS / Sınırsız alanını ayrı bar olarak kaldır. Gerekli rozetleri öğrenci başlığı hizasında kompakt göster."* Rozetler kaybolmadı, yer değiştirdi; kazanılan satır "Bu Hafta" bloğunu ekranın ilk görünümüne çıkarıyor. Rozet bileşeni (`ExamBadges`) ve lisans hesabı (`licenseBadgeProps`) tek kaynağa alındı — kopyalansalardı aynı kullanıcı iki ekranda iki farklı plan durumu görebilirdi. Tema düğmesi de başlığa taşındı: bar hiç çizilmediği için orada bırakılsa bu rotalarda erişilemez olurdu.

**"Zamanında teslim" öğretmenin onay saatini ölçüyormuş.** 077'nin `close_weekly_flow` fonksiyonu fotoğrafı `test_completions.completed_at` üzerinden çekiyor ve yorumunda bunu *"öğrencinin teslim ettiği an"* diye tarif ediyordu. Tarif yanlıştı: 014'e bakıldığında o satır YALNIZCA `approve_homework_item` içinde açılıyor — yani öğretmen onayladığında.

Sonuç, belgenin tam olarak yasakladığı şeydi: Cumartesi her şeyi gönderen öğrenci, öğretmen Pazartesi onayladığında **geç teslim** olarak kaydediliyordu. Kabul #8 ve §6 net — *"Öğrenci 'onaya gönderdi' ise teslim sayılır. Öğretmen onayı öğrencinin ilerlemesini geriye düşürmez."* Üstelik fotoğraf kalıcı (kabul #9), yani hata sonradan düzeltilemiyordu bile.

Aynı hata Haftalık Akış ekranında da vardı: teslim sayısı, tempo bandı, günlük dağılım ve "son hareket" — hepsi onay anından besleniyordu. Onay bekleyen bir öğrenci ekranda "hiç teslim etmemiş" görünüyor ve tempo kritiğe düşüyordu.

**Ölçüt artık `homework_items.submitted_at`.** Onay bu sütunu koruyor, iade ise NULL'lıyor — belgenin iki kuralını da tek sütun karşılıyor: onay ilerlemeyi geriye düşürmez, iade edilen iş yeniden gönderilene kadar sayılmaz. `COALESCE(submitted_at, completed_at)` bilinçli olarak kullanılmadı: onay anına düşen her yedek, düzeltilen hatayı sessizce geri getirirdi.

**Hata Dashboard ile Haftalık Akış'ı ayrıştırıyordu.** 080'deki `student_active_flow_load_view` teslimi zaten doğru ölçüyor (`status IN ('pending_approval','completed')`). Yani bu düzeltmeden önce aynı öğrenci için iki ekran iki farklı sayı gösteriyordu — ve fark tam olarak öğretmenin onay kuyruğu kadardı.

### R7 / Site Testi 02 — "Bu Hafta" birinci blok oldu, not içeriği ekrandan kalktı

**"Bu Hafta" artık sayfanın ilk ve tam genişlikteki bloğu.** Belgenin tespiti: *"Bu Hafta bilgisi ilk ve baskın blok değil."* Öğretmenin bir öğrenciye girerken ilk sorusu bu; oysa ekran onu önce beş sayaçla ve üç eşit ağırlıklı kartla karşılıyordu. Blok başlığın hemen altında ve yanında rakip yok.

**Sayılar Dashboard ile AYNI SATIRDAN geliyor** (`teacher_student_operation_view`, 080). İkinci bir hesap yazılsaydı öğretmen listede bir sayı, öğrenciye girince başka bir sayı görürdü ve hangisinin doğru olduğunu bilmenin yolu olmazdı. Tempo bandı da `paceBand()` üzerinden — aynı öğrenci Haftalık Akış ekranında başka bir bant almasın diye.

**"Kendi planı" satırı bilinçli olarak yok.** Belgenin hedef ekranında "135/135 dağıtıldı" var ama verisi yok: öğrencinin yükü günlere dağıtması R7-05'in "sonraki adım"ı ve 077 `planned_for_date` sütununu bu yüzden açmadı. Uydurulmuş bir dağıtım sayısı, öğrencinin yapmadığı bir planı yapmış gibi gösterirdi.

**Akademik not içeriği Genel Bakış'tan kaldırıldı.** Kartta notun metni `line-clamp-2` ile iki satır duruyordu. Belge (§4): *"Genel Bakışta not içeriği görünmez. Yalnız '3 not · 1 önemli not · son güncelleme 4 gün önce' gibi sinyal gösterilir. Notları aç bilinçli aksiyon ister. Böylece Meet/Zoom ekran paylaşımı güvenli kalır."* Öğretmen bir öğrenciyle ekran paylaşırken Genel Bakış'ı açmak zorunda; o anda kendi özel notunun iki satırının ekranda olması, notu yazarken yaptığı varsayımı bozuyordu.

Sorgu metni hâlâ çekiyor çünkü aynı dizi Öğretmen Hafızası panelini de besliyor; server component yalnız RENDER ETTİĞİNİ istemciye gönderir, yani panel açık değilken metin tarayıcıya hiç inmez.

**İki ekranın "son teslim" kapsamı farklı ve bu artık metinden anlaşılıyor.** Haftalık Akış yalnız o haftanın gönderimlerine bakıyor, Genel Bakış ise öğrencinin tümüne — belgenin ifadesi *"sisteme yeni teslim gelmediğini söyler"*. İkisi de "Henüz teslim yok" deseydi, aynı öğrenci için biri "yok" öteki "2 gün önce" derken ekranlar çelişiyor görünürdü. `deliverySilence` artık çağırandan boş metni alıyor.

### R7 / Site Testi 02 — 7 derslik Akademik Akış, Kaynak Planı özeti ve ikinci bir not sızıntısı

**Akademik Akış tek dersten yedi derse çıktı.** Kart daha önce bir dersin "şu an / yaklaşan" ikilisini gösterip gerisini sayıyordu: *"AYT Matematik · +2 ders daha"*. Belgenin tespiti: *"Akademik Akış birden fazla dersi tek bakışta okutacak yapıda değil."* Öğretmenin sorusu "bu öğrenci HER derste nerede?" ve tek ders bu sorunun yedide birini cevaplıyordu. Artık iki sütunlu bir blok; her derste tamamlanan → işleniyor → sıradaki üçlüsü ve alt sinyal.

**Zaman ile gerçek durum ayrı tutuldu** (§2 "Veri mantığı"). "İşlenen konu" = öğretmenin tamamlamadığı ilk konu; tarihe bakılmaz, çünkü planlanan bitişin geçmesi bir konuyu tamamlamaz (MA-08'in aynı ilkesi). Zamansal yorum ise ayrı bir eksen ve konunun **kendi penceresine** göre ölçülüyor — belge "planlanan **başlangıç-bitiş** haftasına göre" diyor: bugün pencerenin içindeyse uyumlu, bitişten sonraysa geride, başlangıçtan önceyse önde. Yuvarlama bilinçli olarak `round`: planlanan bitişi iki gün aşmış bir konuya "1 hafta geride" demek, küçük kaymaları haftalık gecikme gibi göstererek sinyali gürültüye çevirirdi.

**Kaynak Planı tek tek kitap listelemeyi bıraktı.** Belge: *"Öğrencide 30-40 kaynak olabilir; kartın görevi 'kaynak sistemi hedeflenen süre ve müfredat akışına göre sağlıklı mı?' sorusuna cevap vermektir."* Üç kitap gösterip gerisini saymak, otuz kaynaklı öğrencide karar vermeye yetmiyordu. Kart artık aktif/ana/tamamlanan sayıları, plan temposu dağılımı ve ana kaynak riskini veriyor.

İki problem **ayrı** tutuluyor (§3 son bölüm): plan temposu kitabın yıl/dönem bitiş hedefini, müfredat uyumu ise akademik sırayı ölçer; biri iyi diğeri kötü olabilir ve tek bir "sağlık" rakamına indirgemek ikisini de gizlerdi. Tamamlanan kaynaklar sağlık hesabından çıkarılıyor — biten kitaplar toplama girseydi "çoğu uyumlu" cümlesi onların sayesinde doğru görünürdü. Hedefi olmayan kaynak da "uyumlu" sayılmıyor: kurulmamış bir planı kurulmuş göstermek olurdu.

**Müfredat uyumu "hafif hesap" olarak kaldı.** Ölçüt kitabın ham içeriği değil, öğretmenin verdiği ve hâlâ açık duran iş (`student_topic_open_work_view`). Belgenin uyarısı: *"Bir konuda kitapta 12 test olması, öğretmenin 12 testin tamamını istemesi anlamına gelmez."* Yalnız akıştaki konular sayılıyor — akışa girmemiş bir konudaki açık iş müfredat birikmesi değil, sıradan ödevdir.

**Not içeriği ARKA KAPIDAN sızıyormuş.** Genel Bakış kartından metni kaldırmak yetmemiş: hemen altındaki **Son Akademik İz** notun metnini satır olarak basıyordu. Kart "1 not · son güncelleme 13 gün önce" derken iz bloğu notun kendisini gösteriyordu — ekran paylaşımı gerekçesi tam olarak bunu yasaklıyor.

Belge bu bloğu zaten olay kaydı diye tanımlıyor: *"Akademik İz yorum değil, sistemde gerçekleşen olay kaydıdır"* — örnekleri "8 çalışma teslim edildi", "Haftalık plan yayınlandı". Hiçbiri alıntı değil. Artık "Akademik not eklendi" yazıyor ve `buildAcademicTrail`'in **imzası** metni kabul etmiyor: `note_text` parametre listesinden çıkarıldı, böylece metin oraya geri sızarsa derleme kırılır.

### R7 / Site Testi 04 — telafinin ayı ekranda yanlıştı (082)

**Kural veritabanında doğru, ekranda yanlıştı.** 075 `student_service_month_view` içinde §7-C'yi doğru kurmuş: satırın ayı, telafi ise bağlı olduğu asıl oturumun ayıdır (`COALESCE(asil.planned_at, ss.planned_at)`). Ama Ders & Görüşmeler ekranı o view'ı **hiç sorgulamıyordu**; ham `service_sessions` tablosunu `planned_at` aralığıyla çekip sayıları JavaScript'te yeniden hesaplıyordu.

Sonuç, şemanın garanti ettiğinin tam tersi: Eylül'de yapılmayan ders için Ekim'e telafi girildiğinde telafi **Ekim** listesinde ve **Ekim** sayaçlarında görünüyor, Eylül ise "3/4" olarak eksik kalıyordu. Kabul kriteri bunu açıkça yasaklıyor — *"Sonraki ay yapılan telafi asıl ayın hizmet borcunu kapatıyor; yeni aya ekstra hizmet yazmıyor."*

082 satır düzeyinde `student_service_session_view` ekliyor; listenin de sayaçla **aynı** ay ifadesini kullanabilmesi için. İki ifade `tests/session-month-parity.test.ts` ile karakter karakter karşılaştırılıyor: ayrışırlarsa aynı ekranda sayaç bir ay, liste başka bir ay gösterir ve ikisi de sessizdir.

**"Telafi bekliyor" ile "telafi edilmeyecek" aynı şeydi.** §7-C dört sonuç tanımlıyor ve ikisi aynı `yapilmadi` durumuna düşüyordu; oysa ilki ayı tamamlanmamış bırakır, ikincisi ayı 3/4 olarak **kapatır**. Ayrım öğretmenin kararıdır ve veriden türetilemez — telafi kaydı henüz açılmamışken "bekliyor mu, vazgeçildi mi" sorusunun cevabı yalnız öğretmende. Bu yüzden yeni bir sütun (`makeup_decision`) ve NULL'ın kendisi bir durum: "karar verilmedi"yi 'pending' ile karıştırmak, öğretmenin vermediği bir sözü kaydetmek olurdu.

**Hizmet bazlı sayaçlar ve ay arşivi geldi.** §3 no.3 "Grup 4/5", "Koçluk 3/4" diyor — tek bir toplam, iki ayrı hizmet hattı olan öğrencide hangi hattın eksik kaldığını gizliyordu. Geçmiş aylar için de ileri/geri oklarından başka yol yoktu; bir yıl öncesine bakmak on iki tıklamaydı. Arşiv listesi doğrudan o aya atlıyor ve yanında ayın özeti duruyor.

### R7 / Site Testi 04 — grup oturumu fan-out'u hiç yazılmamıştı (083)

**Tablo vardı, hiçbir şey yazmıyordu.** 074 `group_sessions` tablosunu ve `service_sessions.group_session_id` sütununu açmış. Ama `generate_service_sessions` grup oturumu üretmiyor (öğrenci başına satır açıyor, bağ NULL kalıyor) ve grup oturumunu tek noktadan işaretleyip gruba yansıtan bir RPC hiç yazılmamış.

Sonuç: on kişilik bir grup dersini "Yapıldı" işaretlemek için öğretmenin **on ayrı öğrenci ekranı** açması gerekiyordu. Belgenin kabul maddesi bunu açıkça şart koşuyor — *"Grup oturumu tek işlemle aktif grup öğrencilerine yansıyor"* — ve bir öğrenci unutulduğunda aylık sayacı sessizce eksik kalıyordu.

**Fan-out'un iki kuralı var ve ikisi de sessizce bozulabilir.** İkisi de teste bağlandı:

*Pasif hizmet güncellenmez.* Gruptan ayrılmış bir öğrencinin geçmiş oturumu grupla birlikte değişirse §5'in *"geçmiş kayıtları geriye dönük değiştirmez"* kuralı bozulur — öğrenci o tarihte artık grupta değildi.

*"Katılmadı" istisnası ezilmez.* Öğretmen önce "Ali katılmadı" deyip sonra grubu "Yapıldı" işaretlerse istisna korunur (`attended IS DISTINCT FROM FALSE`). Aksi hâlde işlem **sırası** veriyi belirlerdi.

**Fan-out kaç öğrenciye yansıdığını söylüyor.** Sessiz bir fan-out, hiç yansımadığını da sessiz bırakırdı; grup boşsa ya da bütün hizmetler pasifse öğretmen bunu bilmeli.

**"Katılmadı" neden ayrı bir alan:** grup dersi YAPILDI ama bir öğrenci gelmedi — bu, dersin yapılmadığı anlamına gelmez. Oturumu "Yapılmadı" işaretlemek öğretmenin verdiği emeği yok sayardı. 075'teki aylık sayaç bu istisnayı zaten hesaba katıyordu (`COALESCE(attended, TRUE)`); eksik olan yalnız onu girmenin yoluydu. Birebir oturumda ise RPC bunu reddediyor: orada doğru kayıt "Yapılmadı"dır ve telafi kararı ona bağlanır.

**Grup oluşturma arayüze geldi.** Grup şimdiye kadar yalnız seçilebiliyordu; grup hizmeti tanımlamak isteyen öğretmen boş bir açılır listeye bakıyor ve devam edemiyordu. Form ayrı bir ekrana taşınmadı — ihtiyaç tam hizmet tanımlarken doğuyor.

**Geriye dönük bağ:** 083 öncesinde üretilmiş satırlarda `group_session_id` NULL kalmıştı ve fan-out onları göremezdi; oturum üretimi artık o satırları da bağlıyor.

---

## R8 — Deneme süresi 3 gün (099)

**Deneme 7 günden 3 güne indi.** Ürün kararı. Süre iki yerde yazılı: `lib/plans.ts`'teki `TRIAL_DAYS` (vitrin, CTA, geri sayım, engelleme mesajı oradan okur) ve `create_teacher_workspace` içindeki `INTERVAL` (yeni alanın `trial_ends_at` değerini fiilen yazan yer). İkisi birlikte değişti; `tests/plans.test.ts` ayrışmayı pahalı kılıyor. Yalnız sabiti düşürmek, kullanıcıya 3 gün derken veritabanında 7 gün açmak olurdu.

**Süresi devam eden denemelere dokunulmadı.** 14→7 inişindeki kararın aynısı: süreyi geriye dönük kısaltmak, verilmiş bir günü geri almak ve bir kısım kullanıcının erişimini uyarısız kesmektir. Yeni kural yalnız bundan sonra açılan alanlara işler.

**Deneme şeridinin eşiği 3'ten 1'e indi.** `quota-notice` uyarısı "son 3 gün" diye kurulmuştu ve 7 günlük denemede doğru çalışıyordu; deneme 3 güne inince aynı eşik ilk günden tetiklenir hale geldi. Uyarının işi aciliyet bildirmek — her gün bağıran uyarı aciliyet bilgisi taşımaz.

**"14 gün koşulsuz iade" dokunulmadı:** o, denemeden ayrı bir yasal taahhüt ve ödeme yapıldıktan sonra işler.

---

## R8 — Sayfa takipli kitapta toplu içe aktarma (100)

**"İçindekilerden aktar" sayfa takipli kitaplara açıldı.** 055'ten beri var olan ekran tek bir arayüz koşuluyla (`trackingMode !== 'page'`) gizleniyordu; gerekçe "sayfa takipli kitapta bölümler test değil sayfa aralığı taşır, aktarım orada anlamsız olurdu" idi. **O gerekçe yanlıştı:** öğretmenin yapıştırdığı metin iki durumda da aynı biçimde — başlık + sondaki sayı aralığı. Değişen tek şey aralığın ne anlama geldiği. Sonuç: 055'in çözdüğü sorun (60 bölümü tek tek elle girmek) sayfa kitaplarında olduğu gibi duruyordu.

**Ayrı ayrıştırıcı, ayrı RPC — çünkü üretilen kayıt farklı.** Test modunda iki katmanlı ağaç açılır (bölüm → alt bölüm → testler). Sayfa modunda yapı düz: her satır bir `book_sections` satırıdır ve altına her fiziksel sayfa için bir birim açılır (022'nin kararı). Dönüş şekilleri farklı olduğu için `parsePageOutline` ayrı bir fonksiyon; tek fonksiyonda birleştirmek her çağıranı dönüşü daraltmaya zorlardı.

**Sayfa modunda aralıksız satır hata sayılır.** Test modunda o satır bir bölüm başlığıdır; sayfa modunda bölüm sayfa aralığı olmadan açılamaz ve kaç sayfa üretileceği bilinemez. Sessizce atlansaydı öğretmen eksik aktarımı çok sonra fark ederdi.

**Sunucu tarafındaki boşluk da kapandı.** `import_book_outline` kitabın takip türünü hiç denetlemiyordu; kısıt yalnız arayüzdeydi. Yeni `import_page_sections` mod `page` değilse reddediyor, böylece yanlış eylem çağrılsa bile sayfa kitabına test tarzı alt bölüm yazılamaz. Doğrulamalar `create_page_section` (022) ile birebir: ikinci bir giriş yolu, ikinci bir kural kümesi demek olmamalı.

---

## R8 — Haftam V2 (101, 102, 103, 104)

Öğrencinin haftalık ana çalışma ekranı tek kolonlu bir listeden yedi gün sütunlu bir ızgaraya geçti. Omurga zaten duruyordu (`weekly_flows`, 097'nin `planned_for_date`, mevcut teslim/onay akışı); eklenen şey öğrencinin haftasını tek ekranda YAŞAYABİLMESİ.

**Kart bağımsız bir kayıt değil (§7).** Sayfa takipli kitapta her fiziksel sayfa, test takiplide her test zaten ayrı bir `book_tests` satırı (022, 047). Yani "kart yalnızca tekil çalışmaların görsel gruplamasıdır" cümlesi şemada hâlihazırda doğruydu. Bunun sonucu: **kart bölmek yeni kayıt üretmez, eskisini silmez, çift sayım oluşturmaz** — yalnız ilgili kalemlerin `planned_for_date` değeri değişir. Gruplama `lib/haftam.ts` içinde, okuma anında türetiliyor; veritabanında kart tablosu yok ve olmamalı. Aralık matematiği `lib/page-ranges.ts`'ten geliyor ("Test 1, 5-7" gibi parçalı kalanlar dahil), ikinci bir aralık mantığı yazılmadı.

**`academic_notes` kullanılmadı, üç yeni tablo açıldı (101).** 031 akademik notları öğretmenin kendi öğrenci hafızası olarak kurmuş ve öğrenci/veli için RLS politikası bilerek yazmamıştı. Öğrenciye o tabloya yazma hakkı vermek, korunan bir gizlilik kararını sessizce iptal etmek olurdu. Gün notu ve çalışma notunda öğretmen OKUR, yazamaz (§13: "öğrenci + öğretmen arasında kalır"); veli için politika yok.

**Kişisel ajandanın gizliliği uygulamaya değil şemaya gömüldü.** `student_personal_items` için öğretmen ve veli politikası HİÇ YAZILMADI — 031'in yöntemi. Yanlışlıkla join eden bir sorgu bile öğretmen oturumunda boş döner. Bu tablo hiçbir view'a, rapora ya da performans hesabına bağlı değil (§14, §21). Ayrıca `is_student_self` tek başına yetmediği için (öğrenci kendi id'siyle başka bir çalışma alanına satır yazabilirdi) `student_workspace_matches` eklendi: çalışma alanı istemciden gelen değil öğrenciden türetilen bir değer.

**Sürükle-bırak eklendi ama menü kaldı.** R7'de sürükleme bilinçli olarak reddedilmişti: dar ekranda dokunma/kaydırma çakışıyor ve klavyeyle erişilemiyor. O gerekçe hâlâ geçerli; değişen şey V2'nin sürüklemeyi tarif etmesi. Çözüm ikisini birden tutmak: menü birincil ve erişilebilir yol, sürükleme yalnız kolaylık katmanı. İkisi de aynı sunucu eylemini çağırıyor, o yüzden davranış ayrışamaz. Sürükleme tek başına bırakılsaydı klavye kullanan öğrenci çalışmasını hiçbir güne koyamazdı. Kütüphane eklenmedi.

**Öğrenciye operasyon dili gösterilmiyor (§8).** *(W0b'de değişti: öğrenci de "5'i gönderildi, onay bekliyor" cümlesini okur; aşağıda "Ortak iş özeti".)* "Onaya gönderildi / onay bekliyor" yok; öğrenci açısından cümle tek: tikledim = işimi bitirdim. Tek istisna öğretmen iadesi (§11), çünkü orada öğrencinin yapması gereken yeni bir iş var — ama "red" diye değil "tekrar bak" diye. Geri al tikin hemen yanında (§10) ve **öğretmenin onayladığı işi geri aldırmıyor** (097 kuralı korundu).

**Toplu işlemler tek RPC (102).** 200 kalemi 200 ayrı çağrıyla teslim etmek, 140'ıncıda ağ koparsa kartın yarısını teslim edilmiş bırakırdı. Yetki listedeki HER kalem için ayrı denetleniyor; biri bile yabancıysa işlemin tamamı reddediliyor — "yetkisizleri atla" davranışı öğrenciye sessizce eksik sonuç döndürürdü.

**Planlama hareketi çalışma hareketi değildir (103, §15-§16).** Öğretmen tarafında en keskin kural bu. `last_real_work_at`, `last_planning_at` ve `last_academic_note_at` AYRI tutuluyor; sistemin ana sinyali teslimdir. *Pazartesi bütün haftayı planlamak, dört gün çalışmamayı gizlememelidir.* Durum motoruna iki eşik eklendi: teslim yok ama not/plan var → Geride (öğretmen bağlamı biliyor); hiçbir iz yok → Müdahale Gerekli. Belgedeki Sude / Buse / Tarık örnekleri birebir teste çevrildi. *(Durum kuralı W0b'de değişti; aşağıda "Durum hesabı".)*

**"Müdahale Gerekli" yalnız "çok geride" demek değil (§18).** *(W0b'de değişti: onay bekleyen teslim varken sessizlik alarm vermez.)* Yeni sessizlik koşulu bilerek tempodan bağımsız: yüzdesi iyi görünen ama günlerdir ortada olmayan öğrenci de temas konusudur. Ölçüt görünürlük.

**Öğretmene iki akış, ek operasyon yok (§17).** Öğrenci Güncellemeleri ve Takip Gerekenler, öğrenci Haftam'da kendi işini yaparken kendiliğinden doluyor; öğretmen için ayrı rapor doldurma adımı yok (§20). "Görüldü" işareti (104) bir görev değil liste temizleme aracı; bildirim sistemi kurulmadı (§21: her hareket bildirim değil). Notun metnini öğretmenin değiştirememesi için işaret RLS UPDATE ile değil tek sütuna yazan bir RPC ile veriliyor.

**WhatsApp yoklaması metin üretir, mesaj göndermez (§19).** Metnin tonu suçlama değil soru: hareketsizliğin sebebi hastalık da olabilir, sistemin göremediği bir çalışma da. "Neden çalışmıyorsun" diyen bir mesaj temas kanalını kapatırdı.

---

## R8 — Yerel doğrulamada çıkan düzeltmeler (105, 106) ve gün notunun hafızaya girmesi

**"Gördüm" notun yazılma anını bozuyordu (105).** Öğretmen bir gün notunu görüldü işaretleyince akıştaki saat 11:32'den 13:50'ye kaydı: `handle_updated_at` her UPDATE'te çalışıyor ve "gördüm" de bir UPDATE'ti. Yani öğretmenin OKUMA anı, öğrencinin YAZMA anının üzerine yazılıyordu. §17A'daki saatin tek işi öğrencinin o cümleyi ne zaman kurduğunu söylemek. Yan etkisi daha ağırdı: akış `updated_at DESC` sıralandığı için görülen not listenin başına zıplıyordu — okunmuşu yukarı taşıyan bir okunmamışlar listesi. Trigger koşullu hale geldi; `updated_at` yalnız notun metni değişince ilerliyor. Ayrı bir `written_at` sütunu eklenmedi: sorun sütunun eksikliği değil, trigger'ın fazla geniş olmasıydı.

**Sessizlik sinyali en sessiz öğrenciyi eliyordu (106).** Öğrencinin kartı "32 gündür yeni teslim yok" derken Takip Gerekenler listesi boştu. 103'teki `INTERVAL '30 days'` penceresi yüzünden son teslim pencerenin dışında kalıp `NULL` dönüyor, `NULL` da "bu öğrenci hakkında veri yok" olarak yorumlanıyordu (yeni öğrenciyi ilk gün müdahale listesine düşürmemek için konmuş bilinçli bir kural). Sonuç tersine dönüyordu: öğrenci ne kadar uzun süredir sessizse listede görünme ihtimali o kadar azalıyordu — sinyalin varlık sebebi olan Tarık, sinyalin göremediği kişi oluyordu.

**Asıl kusur 30 sayısının SQL'de olmasıydı.** 080'den beri geçerli kural: *"eşikler SQL'e gömülmedi ki ayarlanabilir kalsınlar."* View artık eşik uygulamıyor, yalnız ham zamanları döndürüyor; "yeterince yakın mı" kararı diğer eşiklerin yanında (`signalOfLifeDays`). `NULL`'ın anlamı da daraldı ve bu istenen şey: artık yalnız "hiç teslim yok" demek.

**Gün adları öğretmen ekranında yanlıştı.** `WEEKDAY_LABEL[...].slice(0, 3)` Türkçede ayırt etmiyor: Cumartesi→"Cum" (Cuma ile aynı), Pazartesi→"Paz" (Pazar ile aynı). Haftalık Akış'ın günlük dağılım şeridinde yedi günün dördü iki çifte iniyordu; sayılar doğruydu, etiket yalan söylüyordu. `WEEKDAY_SHORT_LABEL` tek kaynak oldu.

**Toast'taki "Geri al" sessizce hiçbir şey yapmıyordu.** Tik sonrası sunucu yeniden doğrulaması kartı yeniden oluşturuyor, toast ekranda kalıyordu; geri çağrı sökülmüş bileşenin `startTransition`'ına bağlı olduğu için çalışmıyordu — düğme basılıyor, toast kapanıyor, teslim geri alınmıyordu. Yanlış tikini düzelttiğini sanan öğrenci için en kötü sonuç. Geri alma artık geçişten bağımsız bir fonksiyonda.

**Gün notu Öğrenci Hafızası'na girdi (§13).** Hafıza paneli artık öğretmenin notlarıyla öğrencinin gün notlarını tek kronolojik çizgide gösteriyor — *"haftalık görüşmede otomatik görünür, Öğrenci Hafızası'na eklenir."* İkisi aynı kutuya konmadı: öğretmenin notu düzenlenebilir/sabitlenebilir/silinebilir, öğrencinin notu SALT OKUNUR. Öğretmenin öğrenci ağzından yazılmış bir cümleyi değiştirebilmesi notun bağlam değerini yok ederdi, silebilmesi de öğrencinin bıraktığı izi ortadan kaldırırdı. Koruma şemada da var: 101 öğretmene yalnız SELECT veriyor.

**Son Akademik İz'e ise OLAY olarak giriyor, metin olarak değil.** O blok bir olay kaydı (R7/02 §4) ve `buildAcademicTrail` not metnini parametre olarak bile almıyor — gün notu için de almıyor. Metin hafıza panelinde okunuyor; iz yalnız "ne zaman bir şey oldu" diyor.

---

## W0b — Ortak iş özeti, durum hesabı, gruplu onay ve teslim

Kaynak: web yenileme planı §2.0, §7.5, C4, O1–O3, O7, V1, V2, G1, G2. Migration yok.

**Ortak iş özeti (`packages/shared/src/work-summary.ts`).** Öğretmen, öğrenci ve veli aynı ödeve bakınca aynı cümleyi okur: *"24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti."* Önceden her ekran kendi sayısını seçiyordu; 5 sayfa öğretmenin onayını beklerken veli "0/24 tamamlandı" görüyordu. Yüzde yine yalnız onaylananı sayar, onay bekleyen pay çubukta açık tondadır. Yeni bir ekran ödev sayısı gösterecekse `summarizeBatch` ve `workSentence` kullanılır, ayrı sayı kurulmaz.

**Durum hesabı (`student-status.ts`).** Altı durum var: Müdahale Gerekli, Geride, Onayınızı bekliyor, Plan yok, Takip Et, Yolunda. Eski kural geciken çalışmayı adet sayıyordu; 24 sayfalık tek ödev 24 gecikme oluyor ve neredeyse herkes alarmda görünüyordu. Yeni kural geciken işi teslim günü gelen işe böler, en eski gecikmenin gününe ve son teslime bakar. Öğrenci işini gönderdiyse sıra öğretmendedir: sessizlik alarmı çalmaz. Eşikler `STATUS_THRESHOLDS` içinde ve **geçicidir**; öğretmenin gerçek listeyi işaretlemesiyle kesinleşir.

**Gruplu onay (C4, G2).** Onay listesi öğrenci + ödev + bölüm başına tek satır: "Sinir Sistemi, sayfa 4–8", yanında "Geri gönder" ve "Onayla". Tek tek seçmek satırın ayrıntısında. Gruplama `loaders/teacher-approvals.ts` içinde, web ve mobil ortak.

**Gruplu teslim (O2, O3, O7).** Öğrencinin ödevi kitap başına tek karttır (`work-cards.ts`): "Hepsini bitirdim" ya da "Şu sayfaya kadar". Teslimin tek adı "Bitirdim"dir; web ve mobil `submit_homework_items_by_ids` RPC'sini kullanır. Mobilin kuyruğunda eski sürümden kalan `submitItem`/`submitBatch` işlemleri hâlâ gönderilir, yenisi yazılmaz.

**Haftam açık ödevi gizlemez (O1).** Haftaya bağlı olmayan ödevler ayrı başlıkta durur (`homeworkOutsideWeek`); ödev varken "çalışma haftan yok" denmez.

**Veli bandı (V2).** Geciken iş kitap kitap söylenir, çünkü ödevin kendi adı ("3. Ödev Planı") veliye bir şey anlatmaz: *"Biyoloji ödevinin 19 sayfası 4 gündür gecikiyor."*

**Plan sonucu (Mini 06) yerinde.** Devir ve çıkarma verilen toplamı azaltmaz, kapanış sonucu sonradan değişmez. Öğretmenin listesinde cümle bugünkü işi anlatır; ikisi ayrışınca altında "Plan sonucu: 2/6 · %33,3 · 2 devredildi" yazar.

**Panel açılışında baştan çizme (React #418).** Üç panelde açılışların yaklaşık dörtte birinde sunucudan gelen sayfa atılıp tarayıcıda yeniden çiziliyordu. Hata ekranının (`error.tsx`) dosyası sayfadan geç inince Next 15'in içindeki React, `<main>` öğesindeki yerini kaybediyor. Düzenler artık sayfayı `PageSlot` içinde çizer: aynı koşulda eski sürümde 45 açılışın 12'si, yenisinde 45'te 0. Yanında `error.tsx` olan her düzen `<PageSlot>{children}</PageSlot>` kullanır; `tests/layout-hydration.test.ts` bunu korur. Next 16'ya geçilince silinebilir.

**Çerçeveli düğme.** `buttonVariants({ variant: 'outline' })` bağlantılarda çerçevesiz çiziliyordu (21 yer); kenar rengi artık tabanda değil, her türün kendi sınıfında. `ProgressBar`'ın `label`'ı zorunludur: adsız çubuk ekran okuyucuda yalnız sayı okur.

---

## W1 + U2 — Ortak tasarım sistemi (web ve mobil)

Kaynak: web yenileme planı §8, mobil arayüz planı §4–§8. Migration yok.

**Tek kaynak (`packages/shared/src/design-tokens.ts`).** Renk, yazı ölçeği, köşe, gölge ve hareket süreleri burada. Web `app/globals.css` değişkenleriyle, mobil `src/theme/tokens.ts` ile okur; eşliği `brand-tokens.test.ts` ve `mobile-tokens-parity.test.ts` ölçer. `brand` ve `trail` çizim rengidir, üstüne ya da zemine metin yazılmaz: kontrastı yetmez. Ders renkleri yalnız ince şerit ve grafik içindir, ders adı her zaman yazılır.

**Zemin.** Tanıtım, giriş ve öğrenci ekranları krem; öğretmen, veli ve yönetim nötr. Mobilde bunu `SurfaceTone` belirler, ekranlar zemin rengi seçmez.

**Yazı.** Başlıklar Bricolage Grotesque, metin Inter; mobilde derlemeye gömülü. Satır yüksekliği "İ"nin noktasını sığdırmak zorunda: iOS taşan kısmı keser (`design-tokens.test.ts`). Yazı kutusunda `inputText` kullanılır, satır yüksekliği verilmez.

**Ortak parçalar.** Haftanın izi (`week-trail`), sincap, iş kartı, odak kartı, gün bitti kutlaması. Mobilde ayrıca: `ListGroup` + `ListRow` (ayar ve bağlantı listeleri; kart içinde kart yok), `Metrics` (sayaçlar), `PeriodNav` (önceki/sonraki ay, hafta), `CountField` (soru sayısı), `IconButton`. Hepsi geliştirme derlemesinde `iz://dev-ui` ekranında, iki zeminde görülür.

**%200 yazı.** Yan yana duran öğeler büyük yazıda alt alta geçer (`useLargeText`, `ActionRow`, `Metrics`). Yüzde genişlikli kutularda `key={String(large)}` gerekir: yazı boyu uygulama açıkken değişince Yoga eski genişliği tutuyor.

**Android sistem pencereleri.** Düğmeler Material'ın camgöbeğinde çıkıyordu; `plugins/with-android-accent` tema vurgu rengini marka rengine çeker. Yerel (native) ayar olduğu için yeni derleme ister, uzaktan güncelleme yetmez.

**Bilinmeyen bağlantı.** Eski bildirim ya da eksik adres yönlendiricinin İngilizce sayfasını açıyordu; `app/+not-found.tsx` Türkçe söyler ve rolün ilk sekmesine döndürür.

**Seri (`streak.ts`, K-U8).** Günde bir teslim yeter. Açık işi olmayan gün seriyi bozmaz ve sayıya eklenmez. Haftada ilk kaçan gün korunur, ikincisi seriyi bitirir. Bugün henüz teslim yoksa seri durur, bozulmuş sayılmaz. Web ve mobil aynı hesabı `loaders/student-progress.ts` üzerinden okur; palamut sayısı teslim edilen çalışma sayısıdır.

## U3 — Öğrenci ekranları (mobil)

**Haftam.** Haftanın izi üstte, altında yalnız seçili günün işleri. İş ayrıntısı, güne yerleştirme ve ekleme alt sayfalarda. Günün son işi bitince kutlama günde bir kez açılır (`student/day-done.tsx`); açık alt sayfa varken bekler. İnternet yokken biten işler giden kutusunda durur, sunucu reddederse ekrandan geri alınır.

**Hata Defteri.** Fotoğraf ızgarası ve ders süzgeci; tekrar günü gelen hata varsa ekranın ana işi odur. Fotoğraf önbelleği depodaki yola bağlıdır (`cacheKey`), imzalı adres yenilenince fotoğraf yeniden indirilmez. Arşive taşıma bildirimden geri alınabilir.

**Tekrar.** Kart çevrilir; cevap düğmeyle ya da kaydırarak verilir (sağa "Bildim", sola "Bilemedim"). Sıradaki kart sunucuyu beklemez: cevap önbellekte hemen işlenir, kaydedilemezse geri alınır ve kart sona döner. Cevap giden kutusuna konmaz, çünkü `record_mistake_review` yinelenince kutuyu bir kez daha artırır.

**Ben.** İz, en uzun iz, palamut, son 8 hafta ve tarihi açıklanmış sınava kalan gün. Hesap ayarları `/hesap` sayfasında.

Akış: `apps/mobile/.maestro/student-week.yaml` (hiçbir şey kaydetmez).

## U4 — Öğretmen ekranları (mobil)

**Bugün.** Tek ana iş `teacherFocus` ile seçilir (`packages/shared/src/teacher-focus.ts`): onay bekleyenler → yaklaşan ders → geride kalan öğrenci → "Bugün her şey yolunda". "Kim nerede?" en çok 5 öğrenci gösterir; geride kalan üstte, nedeni yazılı. Öğrencisi olan öğretmende kurulum kartları listenin altındadır.

**Onaylar.** Teslimler tek tek gelir: sağa onayla, sola geri gönder; aynı iki karar düğmelerde de var (`ui/swipe-card.tsx`, tekrar kartıyla ortak). Onayın sunucuda geri dönüşü olmadığından karar 5 sn bekletilir (`teacher/use-decisions.ts`); sıradaki karar, ekranın kapanması ya da uygulamanın arkaya gitmesi bekleyeni hemen gönderir. Kaydedilemezse kart geri gelir. Liste görünümü ve toplu onay sağ üstteki düğmede.

**Öğrenci sayfası.** Haftanın izi, tek ana düğme "Ödev ver", yanında WhatsApp (numara `wa-link.ts` ile çözülür; anlaşılamazsa düğme çıkmaz). Seyrek işler "…" menüsünde.

**Ödev ver.** Kitap → çalışma → gün. "Kaldığı yerden devam", kitabın son verilen yerinden sonrasını son ödevdeki sayı kadar önerir (`homework-continue.ts`). Kart haftaya, kayıt bittikten sonra uçar.

Akış: `apps/mobile/.maestro/teacher-day.yaml` (hiçbir şey kaydetmez).

## U5 — Karşılama, deneme, ilk hafta, veli özeti (mobil)

**Karşılama ve deneme.** Slaytlar kalktı. "Başla" → rol → dokunarak deneme (`src/demo/`): sabit örnek veri, en çok üç adım, "Geç" hep görünür. Deneme kodu ağa ve veritabanına erişmez (`tests/tanitim.test.tsx` korur). Öğrenci ve veli hesap açmaz; öğretmenine hazır mesaj gönderebilir.

**İlk hafta** (`/kurulum`). Öğrencisi olmayan öğretmenin Bugün'ündeki tek iş: öğrenci (ad + sınav) → kitap → ödev → "ilk haftası hazır". Adım kaydedilmez, veriden bulunur; yarıda bırakan kaldığı yerden sürer. Kitaplar önce öğretmenin havuzundan, sonra ortak kütüphaneden önerilir (`services/book-library.ts`); kütüphane kitabı seçilince havuza kopyalanır. PIN, veli onayı gerektirdiği için kendiliğinden üretilmez; "Giriş bilgilerini gönder" onayı alıp üretir. Plandaki üç soru eklenmedi: sınav zaten öğrenciyle soruluyor, diğer ikisinin cevabı U6'daki plan ekranına kadar hiçbir şeyi değiştirmiyor. Hiç dönem yoksa öğretim yılı (`ensureFirstTerm`), öğrencinin hiç haftası yoksa teslim gününe kadar süren hafta (`ensureFirstWeek`) kendiliğinden açılır: açık hafta olmadan öğrencinin Haftam ekranı boştur. Ders planı yoksa teslim günü bir hafta sonrası önerilir.

**Uygulamadan hesap açma kapalıdır.** `/kayit` ekranı ve `POST /api/mobile/auth/register` hazır; sunucuda `MOBILE_SIGNUP=1` verilmedikçe uç 404 döner, uygulama bağlantıyı göstermez. Mağaza içi satın alma (U6) bitmeden açmayın. Kayıt kuralı web formuyla ortaktır (`lib/auth/register-core.ts`).

**Veli özeti.** Tek cümle, geçen haftanın aynı günüyle kıyas, haftanın izi, altı hafta, sıradaki ders (`loaders/parent-week.ts`). "Haftalık kartı paylaş" cihazda görsel üretir; kartta yalnız çocuğun ilk adı vardır.

**Veliye açık not** (`200_parent_notes.sql`). Özel akademik nottan ayrı tablodur: öğretmen yazar ve siler, veli okur, öğrenci görmez. Migration uygulanana kadar bölüm iki tarafta da görünmez.

Akış: `apps/mobile/.maestro/welcome-demo.yaml` (hesap gerektirmez).

## W4 — Öğretmen "Bugün" ve öğrenci sayfası (web)

- **Bugün** (`teacher/page.tsx`): en çok bir uyarı (`lib/today-notice.ts`: deneme bitiyor → kota → kurulum → eski gecikmeler), yerinde onay, bugünün dersleri, "Kim nerede?". Onay satırında klavye: ↑ ↓ satır değiştirir, O onaylar, R geri gönderir (`submission-list.tsx`).
- **Haftanın izi** tek sorguda okunur (`packages/shared/src/loaders/week-trails.ts`); öğrenci sayfası aynı yükleyiciyi tek öğrenci için kullanır.
- **Öğrenci sayfası dört başlık**: Hafta, Kitaplar, Akademik, Notlar ve dersler. Alt satır seçili başlığın ekranlarını gösterir (`studentTabs`, `components/nav-config.ts`). Rotalar değişmedi. Düzenle ve Rapor başlıktaki "…" menüsünde.
- **Genel bakış** üç soru cevaplar: bu hafta nasıl, dikkat isteyen ne, son ne oldu. Verisi olmayan kart çizilmez; müdahale bölümü durum gerektirmiyorsa ve kayıt yoksa görünmez.
- **Ödev verme**: üstte tek satır (kitap, kalan, kaldığı yer; `nextUnit`, `packages/shared/src/book-map.ts`). Kopyalama ve şablon "Hızlı doldur" altında.
- **Google Takvim** bağlantısı koparsa Ders & Görüşmeler ekranı da uyarır.

## W5 · Öğrenci ve veli paneli (web-ux-plan §2.5, §2.6, §7.3)

**Öğrenci.** Panel Haftam'a açılır; `/student` oraya yönlenir. Menü dört başlık: Haftam, Hata Defterim, Soru Takibim, Kitaplar ve konular (`studentNav`, `isNavActive`). Konu akışı ile unutulan konular son başlığın sekmeleri (`TopicTabs`).

- Haftam yalnız seçili günü gösterir: ilk açık iş büyük, bitenler yeşil onayla altta (`day-view.tsx`). Kural mobille ortak: `@iz/shared/week-day`. Bütün hafta, havuz ve sürükleyip bırakma "Haftanın tamamı" altında kapalı durur.
- İşin tek adı "Bitirdim". Bir kısmını bitirme, başka gün, güne koyma ve not kartın "Ayrıntı" bölümünde (`use-work.ts`).
- Hata ekleme, iş bitince bir kez sorulur; iş geri alınırsa soru kapanır. Hata formu fotoğraf, sınav, ders ve nedenle biter, kalanı "Ayrıntı ekle"de.
- Öğrencinin kendi sınavına kalan gün son teslimin yanında yazar; tarih tahminse yazmaz.
- `ExplainerCards` her yerde "Bu nedir?" altında kapalı gelir.

**Veli.** Sayfa tek cümle ve haftanın iziyle açılır; ödev, kitap ve soru ayrıntısı kapalı durur. Kitap başına tek satır var.

**Öğretmene yazma (migration `201_teacher_parent_contacts.sql`).** Öğretmen Ayarlar'da numarasını yazarsa kendi öğrencilerinin velileri "WhatsApp'tan yaz" düğmesini görür. Veli tabloyu okuyamaz; ad ve numarayı yalnız `parent_teacher_contact(student_id)` verir, bağı olmayana NULL döner. Migration uygulanana kadar ayar kartı, öğretmen adı ve düğme görünmez.

**Çalışma sayacı (migration `202_focus_session_work.sql`).** Öğrenci bir işinden "Süre tut" ile başlar; web'de her sayfada, mobilde Haftam'da süren sayaç görünür. Çalışan sayaç cihazda durur, sunucuya yalnız biten süre yazılır. İki saati geçen sayaçta gerçek süre sorulur; kayıt gitmezse dakika cihazda kalır ve yeniden gönderilir. Koç öğrenci sayfasında son 7 günü ve sürenin hangi işe gittiğini görür. Hesap: `packages/shared/src/focus.ts`. 202 uygulanmadan süre yine kaydedilir, yalnız iş adı yazılmaz.

**Koç tanıtım sayfası (migration `203_coach_pages.sql`).** Koç "Tanıtım sayfam" ekranından `/koc/<adres>` sayfasını yayınlar; varsayılan kapalıdır. Ziyaretçi tablolara erişemez: sayfa `coach_page_public` ile okunur, ön görüşme isteğini yalnız sunucu `submit_coach_lead` ile yazar. Sınırlar: IP başına saatte 5, sayfa başına günde 20. Hesabı kapanan ya da alandan ayrılan koçun sayfası görünmez. İstekler 180 gün sonra gecelik işle silinir.

**Terimler.** Ekran adları `packages/shared/src/terms.ts`'te; eski adların geri gelmesini `apps/web/tests/terms.test.ts` engeller.

## Web W2 ve W3: tanıtım, demo, kayıt ve ilk hafta (23.12.2026)

Kaynak: `web-ux-plan.md` §3–§6.

- **Ana sayfa** 13 bölümden 7'ye indi (yaklaşık 530 kelime; 360 pikselde 9 ekran). Sınırı `tests/landing-home.test.ts` tutar. Örnek hafta `@iz/shared/demo-week`'ten gelir; mobil karşılama ve web demosu aynı veriyi gösterir.
- **Çıkan bölümler**: karşılaştırmanın tamamı, sözler ve bütün sorular `/ozellikler`'de; kurulum anlatımı `/ozellikler/kitap-takibi`'nde. Ürün turu, "tanıdık geliyor mu", onay anlatımı ve "nasıl çalışır" bölümleri silindi; aynı bilgiyi özellik kataloğu verir. FAQPage verisi her sayfada görünen sorularla aynıdır.
- **`/ozellikler`** kısa listedir; her kategorinin kendi sayfası vardır (`/ozellikler/<slug>`, katalogdan üretilir, site haritasındadır). Eski `/ozellikler#haftam` gibi bağlantılar listedeki satıra iner.
- **Fiyat** öğrenci başına aylık tutarla başlar; toplam, KDV ve tek çekim hemen altındadır. Varsayılan 5 öğrenci.
- **Kurucu notu** eski metnin ilk iki cümlesidir. Ad ve fotoğraf için onay beklenir (K-W4).
- **Demo** üç adımlı görevle açılır: onayla, ödev ver, velinin gördüğünü gör. Serbest gezinti altta.
- **İlk hafta**: ilk öğrenciyle eğitim dönemi açılır (`ensureFirstTerm`, yalnız hiç dönem yoksa) ve doğrudan ödev ekranına geçilir. Kitap orada seçilir (`first-book.tsx`), teslim günü 7 gün sonrası önerilir, hafta sorulmadan açılır. Yayımdan sonra `/teacher/ilk-hafta/<öğrenci>` girişi göndertir. Kurulum kartı üç adımdır; dönem ve kitap ayrı adım değildir.
- **Değişmeyen**: kayıttan sonraki plan adımı (`/kurulum/odeme`) yerinde durur.

## Ölçüm ve değerlendirme isteği (23.12.2026)

Kaynak: `mobil-ux-plan.md` §12–§13.

- **Sayaç**: mobil tanıtım denemesi web'in kimliksiz ucuna (`/api/m`, migration 158) `mobil-<rol>-basla|gec|bitti` yazar; yeni tablo yok. Özet yönetim › Pazarlama › "CTA tıklamaları". Geliştirme derlemesi yazmaz. Beyan: `app.config.ts`, `store/privacy-answers.md`, `/gizlilik`.
- **Değerlendirme isteği** (`src/lib/store-review.ts`): öğretmende 10. onaydan, öğrencide 7 günlük izden sonra, cihaz başına bir kez, işletim sisteminin kendi penceresiyle.
- 200 ve 201 numaralı migration'lar 23.12.2026'da canlıya uygulandı.

## U7: ana ekran widget'ı ve seçenekli simge (23.12.2026)

- **Widget "Bugünün izi"** (`expo-widgets`; iOS küçük ve orta, Android 2×2): gün adı, biten/toplam çalışma, seri ve haftanın noktaları. Ana ekranı herkes görebildiği için ad, ders ve kitap yazılmaz. Metin `packages/shared/src/student-widget.ts` içinde hazırlanır, `apps/mobile/src/widgets/today.{ios,android}.tsx` yalnız çizer.
- **Yenilenme:** Haftam verisi her değiştiğinde yazılır (`src/widgets/sync.ts`). iOS haftanın kalan günlerini kendi gece yarısında gösterir. Android'de zaman çizelgesi yoktur: uygulama açılana kadar son gün ve son tema kalır; gün adı bu yüzden yazılıdır.
- **Çıkış:** `clearQueryCache` widget'ı da boşaltır; düğmeyle çıkış ve sunucunun kapattığı oturum aynı yoldan geçer.
- **Simge:** Krem (varsayılan), Gece, Şeftali. Hesap ekranında seçilir (`src/features/icon-picker.tsx`); adlar `app.config.ts` ile aynı olmalıdır.
- İkisi de yerel modüldür, **yeni derleme ister**. iOS mağaza derlemesinde widget uzantısı için ayrı kimlik ve App Group gerekir (Apple hesabı gelince).
- Deneme: `iz://dev-ui?s=widget` (geliştirme derlemesi, panele girilmişken).

## Yönetim paneli iyileştirmesi (23.12.2026)

- **Yapılacaklar** (`packages/shared/src/admin/inbox.ts`; web Genel Bakış ve mobil panel ortak): yanıt bekleyen talep, yarım ya da eşleşmeyen ödeme, yaklaşan bitiş (deneme 7, plan 14 gün), vadesi gelen silme, kütüphane önerisi. Acil olan üstte, her satır kendi sayfasını açar. Kaynağı alınamayan konu "alınamadı" diye yazılır, sayı uyarısı kalır.
- **Hata "kayıt yok" diye gösterilmez.** Yönetim sayfalarında RPC sonucu `{ data }` ile değil, `error` ile birlikte okunur; `tests/admin-inbox.test.ts` bütün sayfaları tarar.
- **Arama** (`/admin/ara`): müşteri, öğretmen, talep, sayfa. Öğrenci ve veli adı aranmaz.
- **Talepler:** sıra bizde (en uzun bekleyen üstte), yanıtlanan, kapatılan. "N gündür yanıtsız" yalnız sıra bizdeyken. Kapalı talep okunur; yanıtlanırsa yeniden açılır.
- **Müşteriler:** hazır görünümler (`lib/admin/customer-view.ts`). **Kullanıcılar:** silme listesi yalnız istenince gelir; öğrenci/veli aranamadığı için "son açılan 200 hesap" yolu korunmalı.
- **Pazarlama:** ham anahtarlar `lib/admin/counter-labels.ts` ile adlandırılır; uygulama denemesi ayrı tablo.
- Yeni migration yok. Tek hesap ve tek öğrenci silme talebi hâlâ panelden yürütülemiyor.

### Görünüm ve düzen (23.12.2026)

- **Sayılar tek şeritte:** `KpiGroup` içinde `KpiCard`; tek tek kutu yok. Telefonda ikişerli. Uyarı, etiketin yanındaki noktayla gösterilir.
- **Genel Bakış:** solda yapılacaklar, sağda sayılar; iki ana grafik açık, diğer dördü "Diğer eğilimler" altında.
- **Destek:** solda liste, sağda yazışma (`/admin/talepler?talep=<id>`); telefonda önce liste.
- **Müşteri sayfası:** üstte durum şeridi ve günlük işlemler; askıya alma ve silme sayfanın sonunda (`ActionsPanel part="danger"`).
- **Müşteriler:** süzgeç seçilince uygulanır (`AutoSubmitForm`). Bölüm içi boş hâl `EmptyState compact`.
- Düzen kuralları `tests/admin-ui.test.ts` ile korunur.
