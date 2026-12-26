import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalShell, LegalHeading } from '@/components/marketing/legal-shell'
import { BRAND } from '@/lib/brand'

// KVKK aydınlatma ve gizlilik metni — TASLAK.
//
// UYARI (kod incelemesi için): bu metin ürünün gerçekte ne yaptığını
// anlatır ve teknik olarak doğrudur, ama HUKUKİ İNCELEMEDEN GEÇMEMİŞTİR.
// Yayına çıkmadan önce bir hukukçu tarafından gözden geçirilmeli; özellikle
// veri sorumlusu kimliği, saklama süreleri ve yurt dışı aktarım maddesi
// şirket yapısına göre değişir.
//
// Reşit olmayan öğrenci verisi işlendiği için bu metin ticari bir
// gerekliliktir, teknik bir detay değil: kurumsal müşterinin ilk
// soracağı şeylerden biri.

export const metadata: Metadata = {
  title: 'Gizlilik ve KVKK Aydınlatma Metni',
  description:
    'Hangi verileri neden işlediğimiz, ne kadar sakladığımız ve haklarınızı nasıl kullanacağınız.',
}

export default function PrivacyPage() {
  return (
    <LegalShell title="Gizlilik ve KVKK Aydınlatma Metni" updatedAt="23 Aralık 2026">
      <p>
        Bu metin, {BRAND.name} platformunda kişisel verilerin nasıl işlendiğini açıklar.
        Platform; öğretmenlerin, öğrencilerin ve velilerin akademik takip verilerini
        işler. <strong className="text-foreground">Öğrenci verilerinin bir kısmı reşit
        olmayan kişilere aittir</strong> ve bu veriler özel bir dikkatle işlenir.
      </p>

      <LegalHeading>Veri sorumlusu</LegalHeading>
      <p>
        Platformu kullanan eğitim kurumu ya da öğretmen, kendi öğrencilerine ait veriler
        bakımından <strong className="text-foreground">veri sorumlusudur</strong>.
        {' '}{BRAND.name}, bu verileri kurumun talimatı doğrultusunda barındıran ve işleyen
        <strong className="text-foreground"> veri işleyendir</strong>. Öğrenci ve veli
        talepleri öncelikle ilgili öğretmene ya da kuruma yöneltilmelidir.
      </p>

      <LegalHeading>İşlenen veriler</LegalHeading>
      <p>Platform yalnızca akademik takip için gereken verileri işler:</p>
      <ul className="ml-5 list-disc space-y-2">
        <li>
          <strong className="text-foreground">Kimlik ve iletişim:</strong> ad soyad,
          e-posta adresi, isteğe bağlı telefon numarası.
        </li>
        <li>
          <strong className="text-foreground">Eğitim verisi:</strong> sınıf düzeyi, sınav
          türü, atanan kaynaklar, verilen ödevler, tamamlanan çalışmalar, ilerleme
          yüzdeleri, müfredat planı ve öğretmenin girdiği akademik notlar.
        </li>
        <li>
          <strong className="text-foreground">Hata defteri ve soru takibi:</strong>{' '}
          öğrencinin yanlış yaptığı soruların kaydı (ders, konu, kaynak, neden, cevaplar,
          notlar), tekrar sonuçları ve günlük çözülen soru sayıları. Kayda eklenen{' '}
          <strong className="text-foreground">soru fotoğrafları</strong> sıkıştırılarak,
          herkese kapalı bir depolama alanında saklanır ve yalnız öğrenci ile öğretmeni
          tarafından, kısa süreli bağlantıyla görüntülenir. Veli yalnız toplu sayıları
          görür, fotoğrafı göremez. Fotoğrafta yalnız soru bulunmalı; yüz, isim ya da
          başka kişisel bilgi çekilmemelidir. Kayıt, öğrenci ya da çalışma alanı
          silindiğinde fotoğraflar da depolama alanından silinir; bu, günlük temizlik
          işiyle genellikle 24 saat içinde tamamlanır.
        </li>
        <li>
          <strong className="text-foreground">Kullanım kayıtları:</strong> oturum
          bilgileri ve hesap güvenliği için tutulan teknik kayıtlar; öğretmenin yaptığı
          geri alınamaz işlemlerin denetim kaydı (kim, ne zaman, hangi işlem).
        </li>
        <li>
          <strong className="text-foreground">Hata kayıtları:</strong> site ya da mobil
          uygulama hata verdiğinde arızanın teknik kaydı; hatanın metni, çıktığı sayfa,
          uygulama sürümü, tarayıcı ve işletim sistemi bilgisi. Kayda kimliğiniz, IP
          adresiniz ve yazdıklarınız{' '}
          <strong className="text-foreground">eklenmez</strong>; hata metnine karışan
          e-posta, telefon ve şifreler gönderilmeden önce maskelenir. Kayıtlar Sentry
          hizmetinin Avrupa Birliği&apos;ndeki sunucularında en fazla 90 gün tutulur ve
          yalnız arızayı gidermek için kullanılır.
        </li>
        <li>
          <strong className="text-foreground">Ödeme ve abonelik:</strong> plan
          bilgisi, sipariş kayıtları ve ödeme sağlayıcısından dönen işlem
          kimlikleri. Kart bilgisi platformda{' '}
          <strong className="text-foreground">hiçbir zaman</strong> tutulmaz;
          ödeme sayfası sağlayıcı tarafından gösterilir.
        </li>
        <li>
          <strong className="text-foreground">Ders ücreti kayıtları:</strong>{' '}
          öğretmenin kendi takibi için girdiği ders ücreti, yapılan ders ve
          tahsilat kayıtları. Bu veriyi yalnız çalışma alanının sahibi görür;
          öğrenciye ve veliye gösterilmez.
        </li>
        <li>
          <strong className="text-foreground">Destek yazışmaları:</strong> açtığınız
          destek taleplerinin konusu ve mesaj içeriği.
        </li>
        <li>
          <strong className="text-foreground">Giriş güvenliği kayıtları:</strong>{' '}
          hesabınıza yapılan giriş ve çıkışlarda; işlemin tarihi, IP adresiniz,
          tarayıcı/işletim sistemi bilgisi ve IP adresinden türetilen kabaca
          konum (ülke ve şehir). Başarısız giriş denemeleri de kaydedilir —
          hesabınıza izinsiz erişim girişimlerini fark edebilmek için.
          Denenen e-posta adresi{' '}
          <strong className="text-foreground">saklanmaz</strong>. Bu kayıtlar
          hesap güvenliğinin sağlanması meşru menfaatine dayanır; reklam ya da
          profilleme için kullanılmaz.
        </li>
        <li>
          <strong className="text-foreground">İş ortağı atfı:</strong> bir iş ortağı
          bağlantısıyla geldiyseniz, hangi bağlantıdan geldiğiniz bilgisi. İş
          ortağı yalnız getirdiği çalışma alanının adını ve tarihini görür;
          öğrenci verisine, ödeme tutarına ya da e-posta adresinize erişemez.
        </li>
      </ul>
      <p>
        Özel nitelikli kişisel veri (sağlık, inanç, biyometrik veri vb.){' '}
        <strong className="text-foreground">işlenmez</strong> ve platformda bu verilerin
        girileceği bir alan bulunmaz.
      </p>

      <LegalHeading>İşleme amacı ve hukuki sebep</LegalHeading>
      <p>
        Veriler, öğretmen ile öğrenci arasındaki eğitim hizmetinin yürütülmesi amacıyla,
        sözleşmenin ifası ve meşru menfaat hukuki sebeplerine dayanarak işlenir.
        Pazarlama amaçlı profilleme yapılmaz; verileriniz reklam için kullanılmaz ve
        üçüncü taraflara satılmaz.
      </p>

      <LegalHeading>Koç tanıtım sayfaları ve ön görüşme isteği</LegalHeading>
      <p>
        Öğretmen dilerse adını, çalışma alanlarını ve kendi yazdığı tanıtımı içeren
        herkese açık bir sayfa yayınlar. Bu sayfadaki formu dolduran kişinin adı,
        telefonu, veli ya da öğrenci olduğu, yazdıysa sınıf bilgisi ve notu{' '}
        <strong className="text-foreground">yalnız o öğretmene</strong> iletilir ve
        yalnız ön görüşme için aranmak üzere kullanılır. Formu 18 yaşından büyükler
        doldurabilir. İstekler öğretmen silmezse{' '}
        <strong className="text-foreground">180 gün</strong> sonra kendiliğinden silinir;
        daha önce silinmesini öğretmenden ya da bizden isteyebilirsiniz.
      </p>

      <LegalHeading>Kimler görebilir</LegalHeading>
      <p>
        Erişim, veritabanı düzeyinde satır bazlı güvenlik kurallarıyla sınırlanır —
        yani yetkisiz erişim yalnız arayüzde değil, veri katmanında da engellenir.
      </p>
      <ul className="ml-5 list-disc space-y-2">
        <li>Öğretmen yalnız kendi çalışma alanındaki öğrencileri görür.</li>
        <li>Öğrenci yalnız kendi verisini görür; başka bir öğrenciyi göremez.</li>
        <li>
          Veli yalnız bağlı olduğu öğrencinin verisini görür ve hiçbir şeyi değiştiremez.
          Öğretmenin akademik notları veliye gösterilmez.
        </li>
      </ul>

      <LegalHeading>Google Takvim bağlantısı (isteğe bağlı)</LegalHeading>
      <p>
        Öğretmen dilerse kendi Google Takvim&apos;ini bağlayabilir. Bu bağlantı yalnız{' '}
        <strong className="text-foreground">okuma</strong> izni ister; platform takvime
        hiçbir şey yazmaz, etkinlik oluşturmaz ya da silmez. Okunan etkinliklerden yalnız
        derslerin zamanı, katılımcı e-posta adresleri (öğrenciyle eşleştirmek için) ve
        varsa görüntülü görüşme bağlantısı saklanır. Öğrenciyle eşleşmeyen etkinliklerin
        başlığı yalnız eşleştirme ekranında gösterilmek için tutulur ve en geç 30 gün
        sonra silinir.
      </p>
      <p>
        Google&apos;ın verdiği erişim anahtarı şifrelenmiş olarak saklanır ve tarayıcıya
        hiçbir zaman gönderilmez. Bağlantı Ayarlar&apos;dan koparıldığında anahtar
        Google&apos;da iptal edilir ve platformdan silinir; bağlantı sırasında oluşmuş
        ders kayıtları öğretmenin kaydı olarak kalır. Google verileri reklam ya da
        başka bir amaçla kullanılmaz ve üçüncü taraflarla paylaşılmaz.
      </p>

      <LegalHeading>Yapay zekâ özetleri (isteğe bağlı)</LegalHeading>
      <p>
        Öğretmen dilerse bir öğrenci için haftalık özet ya da veli mesajı taslağı
        oluşturabilir. Bu özellik ilk kullanımdan önce öğretmenin{' '}
        <strong className="text-foreground">açık onayını</strong> ister. Özet
        oluşturulurken öğrencinin son haftasına ait sayılar (ödev, teslim, onay,
        durum bildirimi), sınav türü, sınıf düzeyi ve kitap adları{' '}
        <strong className="text-foreground">
          Vercel AI Gateway aracılığıyla Anthropic (Claude) modeline
        </strong>{' '}
        gönderilir. Öğrencinin adı, mesajları ve öğretmenin notları{' '}
        <strong className="text-foreground">gönderilmez</strong>. Üretilen metin
        platformda saklanmaz ve kimseye otomatik gönderilmez; öğretmen okur, düzenler
        ve isterse kendisi iletir.
      </p>

      <LegalHeading>Mobil uygulama</LegalHeading>
      <p>
        {BRAND.name}&apos;in iOS ve Android uygulaması web ile aynı verileri işler.
        Uygulamada reklam ve izleme (tracking) yoktur. Ek olarak:
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong className="text-foreground">Bildirimler:</strong> bildirimlere izin
          verirseniz cihazınıza özel bir bildirim anahtarı, mesajları Expo ve
          Apple/Google bildirim servisleri üzerinden iletmek için saklanır.
          Bildirimde öğrencinin yalnız adı yer alır; soyadı, not ve tutar yer almaz.
          Çıkış yaptığınızda anahtar silinir.
        </li>
        <li>
          <strong className="text-foreground">Satın alma:</strong> yalnız çalışma alanı
          sahibi öğretmen, isterse uygulamadan paket alabilir. Ödemeyi App Store ya da
          Google Play alır; kart bilginizi görmeyiz. Satın almayı doğrulamak için
          abonelik hizmeti RevenueCat&apos;e (ABD) çalışma alanınızın kimlik numarası ve
          mağaza işlem kaydı iletilir; adınız, e-postanız ve öğrenci bilgileri iletilmez.
        </li>
        <li>
          <strong className="text-foreground">Kamera ve fotoğraflar:</strong> yalnız
          Hata Defteri&apos;ne soru fotoğrafı eklerken, sizin izninizle kullanılır.
          Galeriden yalnız seçtiğiniz görsele erişilir.
        </li>
        <li>
          <strong className="text-foreground">Cihaz bilgisi:</strong> uygulama sürümü
          ve işletim sistemi sürümü, giriş güvenliği kaydı ve hata ayıklama için.
        </li>
        <li>
          <strong className="text-foreground">Biyometrik kilit:</strong> Face ID ya da
          parmak izi verisi cihazınızdan çıkmaz; {BRAND.name} bu veriye erişemez.
        </li>
        <li>
          <strong className="text-foreground">Oturum:</strong> oturum anahtarı
          cihazın güvenli anahtar deposunda şifreli tutulur.
        </li>
      </ul>

      <LegalHeading>Saklama süresi ve silme</LegalHeading>
      <p>
        Veriler, hesap aktif olduğu sürece saklanır. Çalışma alanı sahibi silme
        talebini <strong className="text-foreground">Hesap ve Veri</strong>{' '}
        ekranından; öğrenci, veli ve öğretmenler mobil uygulamada{' '}
        <strong className="text-foreground">Hesap › Hesabımı sil</strong>{' '}
        bölümünden açabilir. Adımlar ve giriş yapamayanlar için yol{' '}
        <Link href="/hesap-silme" className="underline underline-offset-4">
          hesap silme sayfasında
        </Link>
        .
      </p>
      <p>
        Talep açıldığı anda hiçbir veri silinmez:{' '}
        <strong className="text-foreground">30 günlük bir bekleme penceresi</strong>{' '}
        başlar. Bu süre, yanlışlıkla ya da yetkisiz açılmış bir talebin geri
        alınabilmesi içindir; talebinizi bu süre boyunca iptal edebilirsiniz.
        Pencere dolduktan sonra silme yürütülür ve size bildirilir.
      </p>
      <p>
        <strong className="text-foreground">Yedekler:</strong> veri kaybına karşı
        veritabanının her gece şifrelenmiş bir kopyası alınır ve erişimi kısıtlı,
        herkese kapalı ayrı bir depolama alanında saklanır. Her yedek{' '}
        <strong className="text-foreground">30 gün</strong> sonra kendiliğinden
        silinir. Bu yüzden silinen veriler, silmeden sonra en fazla 30 gün daha
        yedeklerde bulunabilir; bu kopyalar yalnız bir arıza ya da veri kaybı
        durumunda platformu geri yüklemek için kullanılır ve başka bir amaçla
        açılmaz.
      </p>
      <p>
        Denetim kayıtları ve yasal saklama yükümlülüğü bulunan ödeme kayıtları,
        kişisel veri içermeyecek şekilde anonimleştirilerek saklanabilir.
      </p>
      <p>
        <strong className="text-foreground">Giriş güvenliği kayıtlarında</strong> IP
        adresi, şehir ve tarayıcı bilgisi{' '}
        <strong className="text-foreground">90 gün</strong> sonra silinir. Olayın
        kendisi (&quot;şu tarihte giriş yapıldı&quot;) hesabınızın kendi geçmişi
        olarak kalır; bu kayıt, hesabınızda ne olduğunu sonradan
        gösterebilmemiz için gereklidir.
      </p>

      <LegalHeading>Haklarınız</LegalHeading>
      <p>
        KVKK kapsamında; verilerinize erişme, düzeltilmesini isteme, silinmesini isteme,
        işlemeye itiraz etme ve verilerinizin bir kopyasını talep etme haklarına
        sahipsiniz. Bu haklarınızı kullanmak için önce öğretmeninize ya da kurumunuza,
        gerekirse{' '}
        <a
          href={`mailto:${BRAND.contactEmail}`}
          className="text-primary underline underline-offset-4"
        >
          {BRAND.contactEmail}
        </a>{' '}
        adresine başvurabilirsiniz. Talepler en geç 30 gün içinde yanıtlanır.
      </p>

      <LegalHeading>Çerezler</LegalHeading>
      <p>
        Platform yalnızca çalışması için gereken çerezleri kullanır: oturum çerezi,
        aktif çalışma alanı tercihi ve arayüz tercihleri (tema, menü durumu). Reklam ya
        da üçüncü taraf takip çerezi kullanılmaz. Tanıtım sayfalarında ve uygulamanın
        tanıtım denemesinde hangi adımın kullanıldığı kimliksiz sayılır; bu sayım
        kişiyle eşleştirilmez ve 180 gün sonra silinir.
      </p>

      <LegalHeading>Güvenlik</LegalHeading>
      <p>
        Veriler şifreli bağlantı üzerinden iletilir ve erişim yetkileri veritabanı
        düzeyinde uygulanır. Şifreler geri döndürülemez biçimde saklanır; kimse
        şifrenizi göremez. Bir güvenlik ihlali durumunda etkilenen kullanıcılar ve
        yetkili kurum mevzuatın öngördüğü süre içinde bilgilendirilir.
      </p>
    </LegalShell>
  )
}
