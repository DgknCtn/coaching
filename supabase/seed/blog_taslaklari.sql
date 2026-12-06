-- ============================================================
-- Blog taslakları (İnceleme raporu §6.3, S4-2, 06.12.2026)
--
-- MİGRATION DEĞİL, TOHUM VERİ. SQL Editor'de bir kez çalıştırılır.
-- Sekiz yazı 'draft' olarak eklenir; HİÇBİRİ YAYINA ÇIKMAZ. Yönetim >
-- Blog'dan okuyup düzeltip yayınlarsınız.
--
-- Tekrar çalıştırmak güvenli: aynı slug varsa satır atlanır (yazdığınız
-- düzeltmelerin üzerine yazılmaz).
--
-- Yazılarda uydurma istatistik, kullanıcı alıntısı ya da başka marka
-- yok. Sınav kuralları (net hesabı) genel bilgidir; yayından önce
-- güncel kılavuzla kontrol edin.
-- ============================================================

INSERT INTO public.blog_posts (slug, title, excerpt, content, category, status, seo_title, seo_description)
VALUES (
  'lgs-koclugu-nasil-yapilir',
  'LGS koçluğu nasıl yapılır? Bir öğretmen için adım adım yol haritası',
  'LGS''ye hazırlanan bir öğrenciyle çalışmak, yalnızca konu anlatmak değil; düzenli bir plan kurmak, ilerlemeyi ölçmek ve veliyle aynı resme bakmak demek. Bu yazıda bunun nasıl yapılacağını adım adım anlatıyoruz.',
  $md$LGS'ye hazırlanan bir öğrenciyle çalışmaya başladığınızda ilk birkaç hafta her şey yolunda görünür. Öğrenci hevesli, veli umutlu, siz de planınızdan eminsiniz. Asıl sınav, dönemin ortasında gelir: ödevler birikmeye, denemeler dalgalanmaya, veliden gelen "nasıl gidiyor?" mesajları sıklaşmaya başlar. İyi bir LGS koçluğu bu orta dönemi taşıyabilecek bir düzen kurmakla ilgilidir.

## 1. İlk görüşmede neyi öğrenmelisiniz?

İlk görüşme bir tanışma sohbetinden fazlası olmalı. Öğrencinin bugün nerede olduğunu anlamadan kurduğunuz her plan tahmine dayanır.

- **Okul durumu:** Hangi derslerde rahat, hangilerinde zorlanıyor? Son karne ve yazılı notları iyi bir başlangıç noktasıdır.
- **Çalışma alışkanlığı:** Günde ne kadar ve hangi saatlerde çalışıyor? Kendi başına mı, birinin hatırlatmasıyla mı?
- **Kaynaklar:** Elinde hangi kitaplar var, hangilerine başlamış, hangileri yarım kalmış?
- **Hedef:** Öğrencinin ve velinin hedefi aynı mı? Bu iki hedefin farklı olması, ilerleyen haftalarda en sık yaşanan gerginliklerden biridir.

Bu bilgileri bir yere yazın. Üç ay sonra "başladığımızda nasıldı?" sorusunun cevabı ancak böyle verilebilir.

## 2. Dönemi geriye doğru planlayın

LGS'nin tarihi bellidir. Planı sınav gününden geriye doğru kurmak, hangi konunun ne zaman bitmesi gerektiğini görünür kılar.

1. Müfredattaki konuları ders ders listeleyin.
2. Okulun işleyişini dikkate alarak her konuya kabaca bir hafta aralığı verin.
3. Son haftaları tekrar ve deneme için boş bırakın.
4. Her haftaya, o haftanın konusuyla eşleşen kaynak sayfalarını yerleştirin.

Bu plan kusursuz olmak zorunda değil. Amacı, "geride miyiz?" sorusunu cevaplanabilir kılmak.

## 3. Haftalık döngüyü sabitleyin

Koçluğun omurgası haftalık döngüdür: ödev verilir, öğrenci çalışır, teslim eder, siz kontrol edersiniz, veli bilgilenir. Bu döngü her hafta aynı günlerde işlediğinde öğrenci de ne beklendiğini bilir.

- Ödevi somut verin: "Matematik çalış" değil, "Çarpanlar ve katlar, kitabın 42-47. sayfaları".
- Teslim gününü baştan söyleyin.
- Teslim edilen işi gerçekten kontrol edin. Kontrol edilmeyen ödev, bir süre sonra yapılmayan ödeve dönüşür.

## 4. Denemeleri bir sayıdan fazlası olarak okuyun

LGS denemelerinde net önemli, ama tek başına yanıltıcı olabilir. Her denemeden sonra şu üç soruya bakın:

- Hangi derste net düştü ya da yükseldi?
- Yanlışlar hangi konularda toplanıyor?
- Boş bırakılan sorular bilinmediği için mi, zaman yetmediği için mi boş?

LGS'de üç yanlış bir doğruyu götürdüğü için tahmin stratejisi de konuşulması gereken bir konudur. Öğrenciyle "hangi durumda boş bırakmalı?" sorusunu birlikte netleştirin.

## 5. Veliyle aynı resme bakın

Veliler çoğu zaman yalnızca sonucu görür: deneme neti ya da karne notu. Oysa koçluğun değeri sürecin kendisindedir. Veliye düzenli olarak şunları anlatın:

- Bu hafta ne verildi, ne kadarı teslim edildi?
- Hangi konuda ilerleme var, hangisinde destek gerekiyor?
- Evde nasıl yardımcı olabilir?

Kısa ve düzenli bilgilendirme, uzun ve seyrek toplantılardan daha çok güven verir.

## 6. Kendi iş yükünüzü de planlayın

Birden fazla öğrenciyle çalıştığınızda en zor kısım çoğu zaman öğretmek değil, takip etmektir. Kimin ödevini teslim ettiğini, kimin geride kaldığını, hangi veliye en son ne zaman dönüş yaptığınızı aklınızda tutmaya çalışmak bir noktadan sonra mümkün olmaz.

Bu noktada basit bir sistem kurmak işinizi kolaylaştırır: bir defter, bir tablo ya da bu iş için tasarlanmış bir uygulama. Önemli olan, bilginin tek bir yerde ve güncel durması.

## Sonuç

İyi bir LGS koçluğu; doğru başlangıç bilgisi, geriye doğru kurulmuş bir plan, aksamayan bir haftalık döngü ve veliyle düzenli bir iletişimden oluşur. Bu dört parça yerine oturduğunda dönemin ortasındaki dalgalanmalar sizi şaşırtmaz; neyin neden olduğunu görebilirsiniz.

Haftalık ödev ve teslim takibini tek ekranda tutmak isterseniz [İZ'i ücretsiz deneyebilirsiniz](/register).
$md$,
  'koclugun-temelleri',
  'draft',
  'LGS Koçluğu Nasıl Yapılır? Adım Adım Yol Haritası',
  'LGS''ye hazırlanan öğrenciye koçluk yaparken ilk görüşmeden haftalık plana, deneme takibinden veli iletişimine kadar uygulanabilir bir yol haritası.'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.blog_posts (slug, title, excerpt, content, category, status, seo_title, seo_description)
VALUES (
  'yks-haftalik-calisma-programi',
  'YKS haftalık çalışma programı nasıl hazırlanır?',
  'İyi bir YKS programı kâğıt üzerinde güzel görünen değil, hafta sonunda gerçekten uygulanmış olan programdır. Bu yazıda TYT ve AYT dengesini kuran, öğrenciyle birlikte güncellenen bir haftalık programın nasıl hazırlanacağını anlatıyoruz.',
  $md$YKS'ye hazırlanan öğrencilerin çoğu en az bir kez "mükemmel" bir program hazırlar: her saat dolu, her ders yerli yerinde. Bu programların çoğu ilk haftanın sonunda bırakılır. Sorun disiplin eksikliğinden çok, programın gerçeklikle bağının kopmasıdır. Bu yazıda öğretmen ve koçların öğrencileriyle birlikte uygulanabilir bir haftalık program kurmasına yardımcı olacak bir yöntem anlatıyoruz.

## Programın amacı nedir?

Haftalık program bir takvim değil, bir sözleşmedir. Öğrenci "bu hafta şunları yapacağım" der, hafta sonunda da ne kadarını yaptığına birlikte bakarsınız. Bu bakış, bir sonraki haftanın programını şekillendirir.

Bu yüzden program iki şeyi aynı anda taşımalı:

- **Yön:** Dönemin genel planına göre bu hafta hangi konulara ilerlenmeli?
- **Gerçekçilik:** Öğrencinin okul, dershane ve kişisel yükü düşünüldüğünde bu hafta ne kadarı mümkün?

## Adım 1: Kullanılabilir zamanı ölçün

Programa başlamadan önce öğrencinin haftada gerçekten kaç saati olduğunu birlikte hesaplayın. Okul saatleri, yol, uyku ve dinlenme çıkarıldıktan sonra kalan süre çoğu zaman öğrencinin tahmininden azdır.

Bu süreyi bloklara bölün. Kırk-elli dakikalık bloklar, araya kısa molalar koyarak çoğu öğrenci için iyi çalışır.

## Adım 2: TYT ve AYT dengesini kurun

Dönemin başında TYT temeline daha fazla ağırlık vermek, ilerleyen aylarda AYT payını artırmak yaygın bir yaklaşımdır. Ancak doğru oran öğrenciden öğrenciye değişir:

- Temel matematikte eksiği olan bir öğrenci için AYT matematiğine erken yüklenmek verimsiz olabilir.
- Türkçe paragrafta zorlanan bir öğrenci için her güne küçük bir paragraf bloğu koymak, haftada bir uzun oturumdan daha etkilidir.

Oranı her ay deneme sonuçlarına bakarak yeniden değerlendirin.

## Adım 3: Görevleri somutlaştırın

"Fizik çalış" bir görev değildir. İyi bir görev neyin, nereden ve ne kadar yapılacağını söyler:

- "Hareket ve kuvvet, kaynak kitap 3. bölüm, testler 1-4"
- "Paragraf, günde 20 soru, pazartesi-cuma"

Somut görev hem öğrencinin başlamasını kolaylaştırır hem de hafta sonunda "yapıldı mı?" sorusunu net cevaplanabilir kılar.

## Adım 4: Tekrar ve deneme için yer bırakın

Yeni konu öğrenmek kadar eskiyi unutmamak da önemlidir. Programın her haftasına:

- Bir önceki haftanın konularından kısa bir tekrar,
- Dönemin aşamasına göre bir deneme ya da branş denemesi,
- Denemeden sonra yanlış analizi için ayrı bir zaman

koyun. Deneme çözüp analizini yapmamak, sonucu görmeden sınava girmek gibidir.

## Adım 5: Haftanın sonunda birlikte bakın

Programın en önemli anı hafta sonundaki kısa değerlendirmedir:

1. Görevlerin ne kadarı tamamlandı?
2. Tamamlanmayanlar neden kaldı: süre mi yetmedi, konu mu zordu, yoksa hiç başlanmadı mı?
3. Gelecek hafta neyi değiştirmeliyiz?

Bu değerlendirmede suçlayıcı olmayan bir dil kullanmak, öğrencinin dürüst cevap vermesini sağlar. "Neden yapmadın?" yerine "Bu hafta en çok nerede takıldın?" diye sormak çoğu zaman daha işe yarar.

## Sık yapılan hatalar

- **Programı tek başına hazırlamak:** Öğrencinin katılmadığı program onun programı değildir.
- **Boşluk bırakmamak:** Her saati dolu bir program ilk aksilikte çöker.
- **Yalnızca saat saymak:** Dört saat masa başında oturmak, dört saat verimli çalışmak anlamına gelmez. Görev bazlı takip daha dürüst bir ölçüdür.
- **Değişmeyen program:** Deneme sonuçları ve hafta sonu değerlendirmeleri programa yansımıyorsa program yaşamıyor demektir.

## Sonuç

İyi bir YKS haftalık programı; ölçülmüş zamana dayanan, TYT ve AYT dengesini öğrenciye göre kuran, somut görevlerden oluşan ve her hafta birlikte güncellenen bir programdır. Mükemmel görünmesi gerekmez; uygulanması gerekir.

Öğrencilerinizin haftalık görevlerini ve teslimlerini tek yerden izlemek isterseniz [İZ'i deneyebilirsiniz](/register).
$md$,
  'sinav-stratejisi',
  'draft',
  'YKS Haftalık Çalışma Programı Nasıl Hazırlanır?',
  'TYT ve AYT dengesini kuran, gerçekçi ve takip edilebilir bir YKS haftalık çalışma programı hazırlamak için öğretmen ve koçlara pratik bir rehber.'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.blog_posts (slug, title, excerpt, content, category, status, seo_title, seo_description)
VALUES (
  'ogrenci-takip-cizelgesi-excel-mi-uygulama-mi',
  'Öğrenci takip çizelgesi: Excel mi, uygulama mı?',
  'Birkaç öğrenciyle çalışırken bir tablo çoğu zaman yeterlidir. Öğrenci sayısı arttıkça ise tablonun sınırları görünmeye başlar. Bu yazıda iki yöntemi dürüstçe karşılaştırıyor ve hangisinin ne zaman mantıklı olduğunu tartışıyoruz.',
  $md$Özel ders veren ya da koçluk yapan öğretmenlerin çoğu öğrenci takibine bir tabloyla başlar. Satırlarda öğrenciler, sütunlarda haftalar; hücrelerde de "yaptı", "yarım", "yapmadı" gibi notlar. Bu yöntem başta gayet iyi çalışır. Peki ne zaman yetmemeye başlar ve o noktada ne yapmak gerekir?

## Tablonun güçlü yanları

Tabloyu küçümsememek gerekir. Gerçek avantajları var:

- **Esneklik:** İstediğiniz sütunu ekler, istediğiniz biçimde not alırsınız.
- **Maliyet:** Çoğu zaman zaten elinizdedir.
- **Alışkanlık:** Öğrenme süresi yoktur.
- **Bütün resim:** Az sayıda öğrenciyle tüm tabloyu tek bakışta görebilirsiniz.

Üç beş öğrenciyle çalışan ve veliye düzenli rapor gönderme ihtiyacı olmayan bir öğretmen için tablo gayet yeterli olabilir.

## Tablonun zorlandığı yerler

Öğrenci sayısı arttıkça ya da takip edilen şey çeşitlendikçe bazı sorunlar belirginleşir.

### Bilgi tek yönlü akar

Tablo sizin elinizdedir. Öğrencinin ödevini teslim ettiğini öğrenmek için ya bir mesaj beklersiniz ya da derste sorarsınız. Bu bilgiyi tabloya işlemek de yine size kalır. Her öğrenci için haftada birkaç dakika gibi görünen bu iş, öğrenci sayısıyla çarpıldığında ciddi bir yüke dönüşür.

### Ayrıntı ile özet çatışır

Bir öğrenciye "kitabın 42-47. sayfaları" ödevini verdiğinizde, tabloda ya bu ayrıntıyı tutarsınız ve tablo okunmaz hale gelir, ya da yalnızca "matematik ödevi" yazarsınız ve ayrıntı kaybolur.

### Veliyle paylaşmak zahmetlidir

Veliye bilgi vermek için tablodan ilgili satırı ayıklamak, bir mesaja dönüştürmek ve göndermek gerekir. Bunu her hafta her veli için yapmak, çoğu öğretmenin bir süre sonra bıraktığı bir alışkanlıktır.

### Geçmiş kaybolur

Tablolar zamanla büyür, yeni sekmeler açılır, eski haftalar aşağıda kalır. "Bu öğrenci üç ay önce bu konuda neredeydi?" sorusunun cevabını bulmak zorlaşır.

## Bir uygulama neyi farklı yapar?

Öğrenci takibi için tasarlanmış bir uygulamanın tablodan farkı, bilginin kaynağında oluşmasıdır:

- Öğrenci ödevini kendi ekranından teslim eder; bilgi size kendiliğinden gelir.
- Ödev, kaynak ve sayfa aralığıyla birlikte kaydedilir; özet ve ayrıntı ayrı ekranlarda görünür.
- Veli, kendi ekranından güncel durumu görür; sizin ayrıca rapor hazırlamanız gerekmez.
- Geçmiş haftalar kaybolmaz; dönem boyunca ilerleme izlenebilir.

Bunun bedeli de vardır: bir öğrenme süresi, bir maliyet ve uygulamanın sunduğu yapıya uyma zorunluluğu. Tablo kadar serbest değildir.

## Hangisi ne zaman?

Kesin bir eşik yok, ama şu sorular yardımcı olabilir:

1. Takip için haftada ne kadar zaman harcıyorsunuz ve bu süre öğrenci sayısıyla birlikte artıyor mu?
2. Velilerden "nasıl gidiyor?" sorusu sık geliyor mu?
3. Bir öğrencinin geçmiş haftalarına bakmanız gerektiğinde bunu kolayca yapabiliyor musunuz?
4. Öğrencilerinizin teslim ettiğini sizin işlemeniz mi gerekiyor?

Bu soruların çoğuna verdiğiniz cevap sizi zorluyorsa, takibi bir uygulamaya taşımayı düşünmenin zamanı gelmiş olabilir.

## Geçişi kolaylaştırmak için

- Tüm öğrencileri bir anda taşımak yerine bir iki öğrenciyle başlayın.
- İlk hafta tabloyu bırakmayın; iki yöntemi yan yana kullanın.
- Öğrencilere ve velilere yeni düzeni kısaca anlatın.

## Sonuç

Tablo, az sayıda öğrenci ve basit takip ihtiyacı için iyi bir araçtır. Öğrenci sayısı arttığında, bilginin öğrenciden ve veliden de akması gerektiğinde ve geçmişe bakmak önem kazandığında ise sınırları belirginleşir. Doğru araç, sizin iş yükünüzü azaltan araçtır.

Öğrenci takibini tablodan bir uygulamaya taşımayı düşünüyorsanız [İZ'i ücretsiz deneyebilirsiniz](/register).
$md$,
  'koclugun-temelleri',
  'draft',
  'Öğrenci Takip Çizelgesi: Excel mi, Uygulama mı?',
  'Öğrenci takibini tabloyla mı yoksa bir uygulamayla mı yapmalı? Öğretmen ve koçlar için iki yöntemin güçlü ve zayıf yanlarını karşılaştırıyoruz.'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.blog_posts (slug, title, excerpt, content, category, status, seo_title, seo_description)
VALUES (
  'veliye-ilerleme-raporu-nasil-yazilir',
  'Veliye ilerleme raporu nasıl yazılır?',
  'Veliye gönderilen bir ilerleme raporu, öğrencinin durumunu anlatmanın yanında sizin işinizi de görünür kılar. Bu yazıda kısa, dürüst ve okunur bir raporun nasıl hazırlanacağını anlatıyoruz.',
  $md$Veli ile öğretmen arasındaki güvenin büyük kısmı düzenli ve dürüst bilgilendirmeye dayanır. Ancak "rapor" kelimesi çoğu öğretmenin gözünde saatler süren bir yazı işini çağrıştırır. Oysa iyi bir ilerleme raporu kısa olabilir; önemli olan neyi, nasıl söylediğidir.

## Raporun amacı nedir?

Bir ilerleme raporu üç soruya cevap vermelidir:

- **Ne yapıldı?** Bu dönemde hangi konular çalışıldı, ne kadar ödev verildi ve ne kadarı tamamlandı?
- **Nasıl gidiyor?** Öğrenci nerede ilerliyor, nerede zorlanıyor?
- **Bundan sonra ne olacak?** Önümüzdeki dönemde neye odaklanılacak ve veli nasıl destek olabilir?

Bu üç sorunun dışındaki her şey ikincildir.

## Sayıyla başlayın, yorumla tamamlayın

Veliler somut bilgiye güvenir. "Çok çalışıyor" yerine "bu ay verilen ödevlerin büyük kısmını zamanında teslim etti" demek daha inandırıcıdır. Ama yalnızca sayı da yetmez; sayının anlamını sizin açıklamanız gerekir.

İyi bir paragraf şöyle kurulabilir:

> Bu ay matematikte çarpanlar ve katlar ile üslü ifadeler konularını tamamladık. Verilen ödevlerin çoğu zamanında teslim edildi. Üslü ifadelerde işlem hataları devam ediyor; önümüzdeki iki hafta bu konuda kısa tekrarlar yapacağız.

Bu paragraf ne yapıldığını, nasıl gittiğini ve sırada ne olduğunu üç cümlede söylüyor.

## Zorlukları saklamayın, çerçeveleyin

Raporu yalnızca iyi haberlerle doldurmak cazip gelebilir. Ancak velinin sorunları sizden değil de deneme sonucundan ya da okul karnesinden öğrenmesi güveni zedeler.

Zorluğu anlatırken:

- **Davranışı tarif edin, kişiliği değil:** "Tembel" yerine "son iki haftada ödevlerin yarısı teslim edilmedi".
- **Nedeni biliyorsanız söyleyin:** Okul sınavları, sağlık, motivasyon.
- **Planı ekleyin:** Bu konuda ne yapacaksınız?

Çözüm önerisiyle birlikte anlatılan bir sorun, veliyi endişelendirmekten çok yanınıza çeker.

## Velinin yapabileceklerini somutlaştırın

"Evde destek olun" çok genel bir istektir. Bunun yerine:

- "Akşam 20.00-21.00 arası çalışma saatinde telefonu başka odada tutmasına yardımcı olabilirsiniz."
- "Hafta sonu çözdüğü denemenin sonucunu birlikte konuşup yanlışlarını bana iletmesini hatırlatabilirsiniz."

Somut istekler hem yerine getirilmesi kolay hem de takip edilebilirdir.

## Ne sıklıkla?

Uzun ve seyrek raporlar yerine kısa ve düzenli bilgilendirme çoğu zaman daha iyi çalışır. Örneğin:

- Her hafta birkaç cümlelik kısa bir durum notu,
- Ayda bir ya da dönemde bir daha ayrıntılı bir değerlendirme.

Düzenli bilgilendirilen veli, endişelendiğinde size sormak yerine durumu zaten bilir.

## Dil ve ton

- Kısa cümleler kurun.
- Teknik terimleri gerekiyorsa açıklayın; "net" kavramı her veliye tanıdık gelmeyebilir.
- Öğrenciyi başka öğrencilerle kıyaslamayın; kendi önceki durumuyla kıyaslayın.
- Raporu göndermeden önce bir kez de velinin gözüyle okuyun.

## Raporu hazırlamayı kolaylaştırmak

Rapor yazmanın en zor kısmı çoğu zaman bilgiyi toplamaktır: hangi hafta ne verildi, ne teslim edildi, hangi denemede ne oldu. Bu bilgileri dönem boyunca düzenli tutmak, rapor zamanı geldiğinde işinizi dakikalara indirir.

Bazı öğretmenler bunun için haftalık notlar tutar; bazıları ödev ve teslimleri kaydeden bir uygulama kullanır. Hangi yöntemi seçerseniz seçin, bilginin dönem boyunca tek bir yerde birikmesi önemlidir.

## Sonuç

İyi bir ilerleme raporu kısa, somut ve dürüsttür. Ne yapıldığını sayılarla gösterir, zorlukları çözüm önerisiyle anlatır ve veliye yapabileceği somut şeyler söyler. Düzenli bilgilendirme, en uzun rapordan daha fazla güven inşa eder.

Velilerin öğrencinin haftalık durumunu kendi ekranlarından görebilmesini isterseniz [İZ'i deneyebilirsiniz](/register).
$md$,
  'veli-iletisimi',
  'draft',
  'Veliye İlerleme Raporu Nasıl Yazılır? Öğretmenler İçin Rehber',
  'Veliye gönderilecek ilerleme raporunda neler olmalı, hangi dil kullanılmalı? Kısa, dürüst ve güven veren raporlar için öğretmenlere pratik öneriler.'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.blog_posts (slug, title, excerpt, content, category, status, seo_title, seo_description)
VALUES (
  'deneme-netleri-nasil-analiz-edilir',
  'Deneme netleri nasıl analiz edilir?',
  'Deneme sonucu çoğu zaman tek bir sayıya indirgenir: toplam net. Oysa o sayının arkasında öğrencinin neyi bildiği, neyi bilmediği ve sınavı nasıl yönettiği gizlidir. Bu yazıda bir deneme sonucunu nasıl okuyabileceğinizi anlatıyoruz.',
  $md$Deneme sınavı bittiğinde öğrencinin, velinin ve çoğu zaman öğretmenin ilk baktığı şey toplam nettir. Net yükseldiyse iyi, düştüyse kötü. Bu bakış anlaşılır ama eksiktir. İki deneme arasında aynı neti alan iki öğrenci, bambaşka ihtiyaçlara sahip olabilir.

## Net nasıl hesaplanır?

Netin anlamını doğru okumak için hesaplanışını hatırlamak gerekir:

- **TYT ve AYT'de** dört yanlış bir doğruyu götürür.
- **LGS'de** üç yanlış bir doğruyu götürür.

Yani net, doğru sayısından yanlışların bir kısmının düşülmesiyle bulunur. Boş bırakılan soru neti etkilemez. Bu basit kural, analizde önemli bir ayrımı da beraberinde getirir: yanlış ile boş aynı şey değildir.

## 1. Ders bazında bakın

Toplam net bir ortalamadır ve ortalamalar ayrıntıyı gizler. Toplam neti aynı kalan bir öğrencinin matematiği yükselip Türkçesi düşmüş olabilir. Bu iki hareketin anlamı ve gerektirdiği müdahale farklıdır.

Her denemeden sonra ders bazında şu tabloyu çıkarın:

- Doğru, yanlış, boş sayısı
- Net
- Bir önceki denemeye göre değişim

## 2. Yanlışı ve boşu ayırın

Aynı neti veren iki tablo düşünün: birinde öğrenci az soru boş bırakıp çok yanlış yapmış, diğerinde çok soru boş bırakıp az yanlış yapmış.

- **Çok yanlış:** Öğrenci bildiğini sandığı konularda hata yapıyor olabilir. Bu bir kavram eksiği ya da dikkat sorunu işaretidir.
- **Çok boş:** Ya konu bilinmiyor ya da zaman yetmiyor. Hangisi olduğunu anlamak için boşların sınavın neresinde toplandığına bakın. Hep son sorular boşsa sorun büyük olasılıkla süre yönetimidir.

Bu ayrım, "daha çok çalış" yerine "şu konuyu tekrar edelim" ya da "süre stratejini konuşalım" gibi somut bir öneri yapmanızı sağlar.

## 3. Yanlışları konulara eşleyin

Bir denemedeki yanlışların hangi konulardan geldiğini çıkarmak, analizin en değerli kısmıdır. Birkaç deneme boyunca aynı konudan yanlış gelmeye devam ediyorsa, o konu öğrencinin gerçek eksiğidir.

Pratik bir yöntem:

1. Her denemeden sonra yanlış soruların konusunu not edin.
2. Birkaç denemenin notlarını yan yana koyun.
3. En sık tekrar eden konuları öncelik listesine alın.

Bu liste, önümüzdeki haftaların ödev planına doğrudan girdi olur.

## 4. Tek bir denemeye değil, trende bakın

Deneme sonuçları dalgalanır. Yayınevine, zorluk derecesine, öğrencinin o günkü durumuna göre birkaç net yukarı aşağı oynamak olağandır. Bu yüzden tek bir düşüşe aşırı tepki vermek ya da tek bir yükselişle rehavete kapılmak yanıltıcıdır.

Son beş altı denemenin toplam netini bir grafik üzerinde görmek, gerçek eğilimi gösterir. Grafik yükseliyorsa plan çalışıyordur; yatay seyrediyorsa bir şeyin değişmesi gerekir.

## 5. Hedefi görünür kılın

Öğrencinin hedeflediği bölüm ya da lise için ulaşması gereken yaklaşık bir net hedefi belirlemek, analizi anlamlı kılar. Trend grafiğinde hedef çizgisini görmek:

- Öğrencinin hedefe ne kadar yaklaştığını,
- Mevcut hızla hedefe yetişip yetişemeyeceğini

somut hale getirir. Hedef gerçekçi olmalıdır; ulaşılamayacak bir hedef motivasyonu artırmaz, azaltır.

## Analizi öğrenciyle birlikte yapın

Deneme analizi öğretmenin tek başına yaptığı bir iş olmamalıdır. Öğrenci kendi yanlışlarına bakıp "bunu neden yanlış yaptım?" sorusunu sorduğunda öğrenme derinleşir. Kısa bir değerlendirme sohbeti için şu sorular işe yarar:

- Bu denemede seni en çok ne zorladı?
- Boş bıraktığın sorular zaman yüzünden mi, bilmediğin için mi boş?
- Bir sonraki denemede neyi farklı yapacaksın?

## Sonuç

Toplam net bir başlangıç noktasıdır, analizin kendisi değil. Ders bazında bakmak, yanlışı ve boşu ayırmak, yanlışları konulara eşlemek ve tek bir sonuç yerine trendi izlemek, deneme sonucunu bir sayıdan bir yol haritasına dönüştürür.

Öğrencilerinizin deneme sonuçlarını ders bazında kaydedip net trendini görmek isterseniz [İZ'i deneyebilirsiniz](/register).
$md$,
  'sinav-stratejisi',
  'draft',
  'Deneme Netleri Nasıl Analiz Edilir? Öğretmen ve Koçlar İçin',
  'Deneme sınavı sonucunu tek bir net sayısının ötesinde okumak için ders bazında analiz, yanlış ve boş ayrımı, trend takibi ve hedef belirleme önerileri.'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.blog_posts (slug, title, excerpt, content, category, status, seo_title, seo_description)
VALUES (
  'ozel-ders-ucreti-takibi',
  'Özel ders ücreti takibi nasıl yapılır?',
  'Özel ders veren öğretmenlerin çoğu öğretmeye gösterdiği özeni ücret takibine gösteremez; çünkü bu iş hem zaman alır hem de konuşması zor bir konudur. Bu yazıda tahsilatı düzenli ve sakin tutmanın yollarını anlatıyoruz.',
  $md$Özel ders ve koçluk işinde para konuşmak çoğu öğretmen için işin en sevilmeyen kısmıdır. Hatırlatma yapmak rahatsız edici gelir, kayıt tutmak zaman alır, birkaç ay sonra da kimin ne kadar ödediği bulanıklaşır. Oysa düzenli bir ücret takibi hem sizin hem velinin işini kolaylaştırır ve olası tatsızlıkların önüne geçer.

## Önce modeli netleştirin

Ücret takibinin ilk adımı, her öğrenci için hangi modelle çalıştığınızı açıkça belirlemektir. En yaygın iki model:

- **Ders başı ücret:** Her işlenen ders için belirli bir ücret alınır. Ay içinde kaç ders işlendiyse borç o kadar oluşur.
- **Aylık sabit ücret:** Ders sayısından bağımsız olarak her ay aynı ücret alınır.

Bazı öğretmenler paket modeli de kullanır: belirli sayıda ders için peşin ödeme. Hangi modeli seçerseniz seçin, bunu veliyle baştan yazılı olarak paylaşın: ücret, ödeme zamanı ve iptal edilen derslerin nasıl sayılacağı.

## Borç ne zaman oluşur?

Bu soru basit görünür ama karışıklıkların çoğu buradan çıkar.

- Ders başı modelde borç, ders işlendiğinde oluşur. Ayın başında henüz ders işlenmediyse o ayın borcu sıfırdır; bu bir hata değil, modelin doğal sonucudur.
- Aylık modelde borç ayın belirli bir gününde oluşur; ders sayısı değişse de tutar değişmez.

Bu ayrımı net tutmak, "bu ay neden bu kadar?" sorusunu cevaplamayı kolaylaştırır.

## Her hareketi kaydedin

İyi bir ücret takibi iki tür kayıttan oluşur:

1. **Tahakkuk:** Oluşan borç. Ders başı modelde her ders, aylık modelde her ay bir tahakkuk satırıdır.
2. **Tahsilat:** Alınan ödeme. Tarih, tutar ve ödeme şekliyle birlikte.

Bu iki listenin farkı, öğrencinin güncel bakiyesidir. Bakiye pozitifse alacağınız, negatifse velinin fazla ödemesi vardır.

## Kısmi ödeme ve devreden borç

Gerçek hayatta ödemeler her zaman tam ve zamanında gelmez:

- **Kısmi ödeme:** Veli ayın ücretinin bir kısmını öder. Kalan kısım bakiyede görünür ve bir sonraki aya devreder.
- **Fazla ödeme:** Veli birkaç ayı peşin öder. Bu da bakiyede alacaklı tarafta görünür ve sonraki aylardan düşer.

Bu durumları ay ay ayrı ayrı takip etmeye çalışmak yerine tahakkuk ve tahsilatı tek bir hesapta toplamak, devreden borç sorusunu kendiliğinden çözer.

## Hatırlatma yapmanın sakin yolu

Ödeme hatırlatması yapmak çoğu öğretmeni zorlar. Birkaç alışkanlık bunu kolaylaştırır:

- **Düzenli bilgilendirme:** Ay sonunda her veliye o ayın ders sayısını ve tutarı kısa bir mesajla iletin. Hatırlatma, bilgilendirmenin doğal bir parçası olur.
- **Tarafsız dil:** "Ödemediniz" yerine "bu ayın bakiyesi şu kadar görünüyor" demek, konuşmayı kişisel olmaktan çıkarır.
- **Kayda dayanmak:** Elinizde ders tarihleri ve ödeme kayıtları olduğunda konuşma tahmine değil, veriye dayanır.

## Kendi işinizi de görün

Ücret takibi yalnızca tek tek öğrencilerin borcunu bilmek değildir. Ay sonunda şu sorulara cevap verebilmek de işinizi yönetmenize yardımcı olur:

- Bu ay toplam ne kadar ders verdim?
- Ne kadar tahsil ettim, ne kadar alacağım var?
- Giderlerim (yol, kaynak, platform) ne kadar tuttu?

Bu sorular, iş yükünüzü ve ücretlerinizi gerçekçi biçimde değerlendirmenizi sağlar.

## Sonuç

Düzenli bir ücret takibi; açıkça belirlenmiş bir ücret modeli, her tahakkuk ve tahsilatın kaydı ve sakin, veriye dayalı bir hatırlatma alışkanlığıyla kurulur. Bu düzen bir kez oturduğunda para konuşmak zor olmaktan çıkar, işin sıradan bir parçası haline gelir.

Ders ve ödeme kayıtlarını öğrenci takibiyle aynı yerde tutmak isterseniz [İZ'i deneyebilirsiniz](/register).
$md$,
  'koclugun-temelleri',
  'draft',
  'Özel Ders Ücreti Takibi Nasıl Yapılır? Pratik Bir Düzen',
  'Ders başı ve aylık ücret modellerinde tahsilat, eksik ödeme ve devreden borç takibini düzenli tutmak için özel ders veren öğretmenlere pratik öneriler.'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.blog_posts (slug, title, excerpt, content, category, status, seo_title, seo_description)
VALUES (
  'hata-defteri-nasil-tutulur',
  'Hata defteri nasıl tutulur?',
  'Hata defteri, öğrencinin yanlışlarını tekrar etmemesi için en basit ve en etkili araçlardan biridir. Ama yalnızca soru kopyalanan bir deftere dönüştüğünde işe yaramaz. Bu yazıda hata defterinin nasıl tutulması gerektiğini anlatıyoruz.',
  $md$Sınava hazırlanan hemen her öğrenci bir noktada hata defteri tutmaya başlar. Çoğu da birkaç hafta sonra bırakır. Defter, yanlış soruların fotoğraflarıyla dolar ama öğrenci ona bir daha dönmez. Hata defteri işe yarasın istiyorsak, onu bir arşiv değil bir çalışma aracı olarak kurmak gerekir.

## Hata defteri neden işe yarar?

Bir soruyu yanlış yapmak, o konuda bir boşluk olduğunu gösterir. Bu boşluk kendiliğinden kapanmaz. Hata defteri üç şey sağlar:

- **Farkındalık:** Öğrenci hangi tür hataları tekrar ettiğini görür.
- **Tekrar:** Zor sorulara düzenli aralıklarla dönülür.
- **Öncelik:** Hangi konuya daha fazla zaman ayrılması gerektiği belirginleşir.

## Her yanlış deftere girmeli mi?

Hayır. Her yanlışı deftere yazmak defteri hızla büyütür ve öğrenciyi yorar. Deftere girmesi gereken sorular:

- Konuyu bildiği halde yanlış yaptığı sorular,
- Çözümünü görünce "bunu bilmem gerekirdi" dediği sorular,
- Benzerini daha önce de yanlış yaptığı sorular.

Konuyu hiç bilmediği için yanlış yaptığı sorular ise deftere değil, konu çalışma planına girmelidir.

## Bir hata kaydında ne olmalı?

Sorunun kendisi tek başına yeterli değildir. İyi bir kayıt şunları içerir:

1. **Soru:** Kısaca yazılmış ya da fotoğrafı.
2. **Konu:** Sorunun ait olduğu konu ve alt başlık.
3. **Hata türü:** Kavram eksiği mi, işlem hatası mı, soruyu yanlış okumak mı, süre baskısı mı?
4. **Doğru çözümün özü:** Tüm çözüm değil, kilit adım. "Burada önce ortak çarpan parantezine almam gerekiyordu" gibi.

Hata türünü yazmak özellikle önemlidir. Bir süre sonra öğrencinin hatalarının büyük kısmının aynı türden olduğu görülür ve müdahale ona göre yapılır.

## Tekrar zamanlaması

Hata defterinin asıl değeri tekrardadır. Bir soruya bir kez dönmek genellikle yetmez. Aralıklı tekrar yaklaşımı burada iyi çalışır:

- İlk tekrar birkaç gün sonra,
- İkincisi bir iki hafta sonra,
- Üçüncüsü bir ay kadar sonra.

Her tekrarda öğrenci soruyu çözümüne bakmadan çözmeye çalışır. Doğru çözdüyse bir sonraki tekrar aralığı uzar; yine yanlış yaptıysa soru kısa aralıklı tekrara geri döner. Birkaç tekrar boyunca doğru çözülen soru defterden çıkarılabilir.

## Öğretmenin rolü

Hata defteri öğrencinin kişisel aracıdır, ama öğretmen bu alışkanlığı kurmasında belirleyici rol oynar:

- **Başlangıçta birlikte tutun:** İlk birkaç haftada hangi soruların deftere gireceğini birlikte seçin.
- **Düzenli bakın:** Haftada bir defteri birlikte gözden geçirin; hangi hata türünün öne çıktığını konuşun.
- **Ödevle bağlayın:** Defterde biriken konuları bir sonraki haftanın ödev planına ekleyin.
- **Denemelerle ilişkilendirin:** Deneme sonrasında yanlışların bir kısmını deftere alın.

## Kâğıt mı, dijital mi?

Her ikisinin de avantajı var. Kâğıt defter yazarken düşünmeyi teşvik eder ve her yerde kullanılabilir. Dijital bir hata defteri ise tekrar zamanlarını kendiliğinden hatırlatabilir, konulara göre süzülebilir ve öğretmenle paylaşılabilir. Hangi biçimi seçerseniz seçin, önemli olan düzenli tekrar alışkanlığıdır.

## Sonuç

Etkili bir hata defteri, seçilmiş yanlışlardan oluşur; her kayıtta konu ve hata türü yazar; aralıklı tekrarlarla düzenli olarak çalışılır ve öğretmenin ödev planına girdi olur. Böyle tutulduğunda defter bir arşiv olmaktan çıkar ve öğrencinin en kişisel çalışma kaynağına dönüşür.

Öğrencilerinizin hata defterini ve tekrar zamanlarını dijital olarak takip etmek isterseniz [İZ'i deneyebilirsiniz](/register).
$md$,
  'sinav-stratejisi',
  'draft',
  'Hata Defteri Nasıl Tutulur? Etkili Bir Yöntem',
  'Hata defteri neden işe yarar, nasıl tutulur, tekrarlar nasıl planlanır? Öğrencisine bu alışkanlığı kazandırmak isteyen öğretmenler için rehber.'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.blog_posts (slug, title, excerpt, content, category, status, seo_title, seo_description)
VALUES (
  'odev-takibinde-onay-neden-onemli',
  'Ödev takibinde öğretmen onayı neden önemli?',
  'Öğrenci "yaptım" der, veli "yaptı mı?" diye sorar, öğretmen çoğu zaman ikisinin arasında kalır. Bu yazıda teslim ile tamamlanma arasındaki farkı ve öğretmen onayının ödev takibini neden daha güvenilir kıldığını anlatıyoruz.',
  $md$Ödev takibinde en sık duyulan cümle "yaptım"dır. Öğrenci bunu çoğu zaman iyi niyetle söyler; ödevin bir kısmını yapmış, zor soruları atlamış, ya da yaptığını sanmıştır. Veli bu cümleyi duyar ve rahatlar. Birkaç hafta sonra deneme ya da yazılı sonucu geldiğinde ise resim değişir. Bu yazıda bu boşluğu kapatmanın basit bir yolunu anlatıyoruz: teslimi ve onayı ayırmak.

## Teslim ve tamamlanma aynı şey değildir

Bir ödevin yaşam döngüsünde iki ayrı an vardır:

- **Teslim:** Öğrenci "bu ödevi bitirdim" der.
- **Onay:** Öğretmen ödeve bakar ve gerçekten istenen şekilde yapıldığını doğrular.

Bu iki an arasında fark olabilir: eksik sayfalar, boş bırakılmış sorular, kontrol edilmemiş yanlışlar. Takip sistemi yalnızca teslimi kaydediyorsa, bu fark görünmez kalır.

## Onay neyi değiştirir?

Teslim ile onayı ayırmak birkaç şeyi değiştirir.

### Öğrenci için

Öğrenci, ödevinin bakılacağını bilir. Bu, ödevi "bitirmek için" değil "doğru yapmak için" yapmaya iter. Ayrıca onaylanmayan bir ödevde neyin eksik olduğunu öğrenmek, öğrenci için değerli bir geri bildirimdir.

### Veli için

Veli, ekranda "teslim edildi" ile "öğretmen onayladı" ayrımını gördüğünde neye güvenebileceğini bilir. "Bu hafta sekiz çalışmanın yedisi öğretmen onaylı" cümlesi, "bu hafta her şeyi yaptı" cümlesinden çok daha anlamlıdır.

### Öğretmen için

Onay adımı, hangi ödevlere bakmanız gerektiğini bir sıraya koyar. Teslim edilip henüz onaylanmamış işler bir kuyrukta birikir; bu kuyruğu düzenli olarak eritmek, takibinizin güncel kalmasını sağlar.

## Onay ağır bir iş olmak zorunda değil

"Her ödevi tek tek kontrol edecek vaktim yok" itirazı haklıdır. Ancak onay, her sorunun yeniden çözülmesi demek değildir. Pratik bir yaklaşım:

- **Hızlı bakış:** Sayfalar dolu mu, yanlışlar işaretlenmiş mi?
- **Örneklem:** Birkaç soruyu seçip öğrencinin çözümüne bakmak.
- **Kısa not:** Gerekirse "şu iki soruyu tekrar çöz" gibi tek cümlelik bir geri bildirim.

Bu birkaç dakikalık kontrol, ödevin gerçekten yapıldığına dair güveni büyük ölçüde artırır.

## Onaylanmayan ödev ne olur?

Bir ödevi onaylamamak bir ceza değildir; bir geri bildirimdir. Onaylanmayan ödev için:

1. Öğrenciye neyin eksik olduğunu söyleyin.
2. Eksiği tamamlaması için makul bir süre verin.
3. Tekrar teslim ettiğinde yeniden bakın.

Bu döngü, öğrencinin bir sonraki ödevde aynı eksiği tekrarlamamasını sağlar.

## Durum sözlüğünü sabitleyin

Teslim ve onay ayrımı, tutarlı bir dil gerektirir. Örneğin:

- **Teslim edildi:** Öğrenci bitirdiğini söyledi.
- **Onay bekliyor:** Öğretmenin bakması gerekiyor.
- **Tamamlandı:** Öğretmen onayladı.
- **Süresi geçti:** Teslim tarihi geçti ve teslim yok.

Bu kelimelerin öğrenci, veli ve öğretmen ekranlarında aynı anlama gelmesi, yanlış anlaşılmaların önüne geçer.

## Sonuç

Öğrencinin "yaptım" demesi bir başlangıçtır; ödevin gerçekten tamamlandığını gösteren ise öğretmenin onayıdır. Teslim ile onayı ayırmak, öğrenciye geri bildirim, veliye güvenilir bilgi ve öğretmene düzenli bir iş sırası sağlar.

İZ, ödev takibini bu ayrım üzerine kurar: öğrenci teslim eder, öğretmen onaylar, veli onaylı ilerlemeyi görür. [Ücretsiz deneyerek](/register) nasıl çalıştığını görebilirsiniz.
$md$,
  'urun-notlari',
  'draft',
  'Ödev Takibinde Öğretmen Onayı Neden Önemli?',
  'Öğrencinin "yaptım" demesi ile ödevin gerçekten tamamlanması arasındaki farkı ve öğretmen onayının ödev takibine kattığı güveni anlatıyoruz.'
)
ON CONFLICT (slug) DO NOTHING;

DO $kontrol$
BEGIN
  RAISE NOTICE 'Blog taslakları: % taslak var.', (SELECT COUNT(*) FROM public.blog_posts WHERE status = 'draft');
END;
$kontrol$;
