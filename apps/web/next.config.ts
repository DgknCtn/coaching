// Canlı, müfredat çatısından (tymm-mufredat dalı) önceki hâlde; 07.12.2026 yerel test.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

/**
 * Güvenlik başlıkları (Faz 1).
 *
 * Bunlar bugüne kadar hiç tanımlı değildi. Reşit olmayan öğrencilerin
 * akademik verisini işleyen bir üründe temel eksikti.
 *
 * CSP ARTIK VAR — ama nonce'suz ve bilinçli olarak.
 *
 * NEDEN NONCE DEĞİL: nonce her istekte üretilmek zorunda, bu da
 * middleware'in her sayfayı DİNAMİK render etmeye zorlaması demek.
 * Tanıtım sayfası, giriş, kayıt ve beş hukuki metin şu anda statik
 * (build çıktısında ○). Nonce'a geçmek bunların hepsini sunucu
 * render'ına çevirir; güvenlik için ödenecek bedel, ürünün en hızlı
 * sayfalarının yavaşlaması olurdu.
 *
 * NE KAZANDIRIYOR: bu kod tabanında hiç üçüncü taraf script ya da iframe
 * yok (arandı, sıfır sonuç). Dolayısıyla script-src
 * 'self' DIŞARIDAN script yüklenmesini tamamen kapatıyor — XSS'in
 * pratikteki ana taşıyıcısı bu. 'unsafe-inline' yalnız Next.js'in kendi
 * önyükleme script'i için gerekiyor ve satır içi script enjeksiyonuna
 * kapı bırakıyor; bunu da kapatmak istendiğinde doğru adım nonce
 * DEĞİL, statik sayfaların dinamikleşmesini göze alan ayrı bir karar.
 *
 * object-src 'none' ve base-uri 'self' burada asıl değeri veriyor:
 * ikisi de eklenti tabanlı ve <base> etiketiyle yapılan saldırıları
 * kesiyor ve hiçbir maliyeti yok.
 */

/**
 * Supabase, tarayıcıdan DOĞRUDAN çağrılıyor (auth yenileme, realtime
 * yok ama REST var). connect-src'ye proje adresi yazılmazsa uygulama
 * giriş yapamaz hâle gelir — CSP'nin uygulamayı sessizce bozduğu
 * klasik durum. Adres derleme zamanında ortamdan okunuyor; sabit
 * yazılsaydı proje taşındığında fark edilmeden kırılırdı.
 */
const supabaseOrigin = originOf(process.env.NEXT_PUBLIC_SUPABASE_URL)

/**
 * Hata kayıtlarının gittiği adres (Sentry, AB). Yazılmazsa tarayıcıdaki
 * hatalar CSP'ye takılır ve hiçbir belirti vermeden kaybolur. DSN
 * tanımlı değilse izin de açılmaz.
 */
const sentryOrigin = originOf(process.env.NEXT_PUBLIC_SENTRY_DSN)

function originOf(raw: string | undefined): string {
  if (!raw) return ''
  try {
    return new URL(raw).origin
  } catch {
    return ''
  }
}

const csp = [
  "default-src 'self'",
  // 'unsafe-eval' ÜRETİMDE YOK: Next.js üretim derlemesi buna ihtiyaç
  // duymuyor. GELİŞTİRMEDE VAR: dev paketleyicisi modülleri eval ile
  // yüklüyor; engellenince sayfa hidrate olmuyor ve giriş formu JS'siz
  // yedek POST'a düşüp "sayfa yenileniyor" gibi görünüyordu.
  process.env.NODE_ENV === 'production'
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  // Tailwind ve next-themes satır içi stil yazıyor.
  "style-src 'self' 'unsafe-inline'",
  // data: — OG görseli ve ikonlar; blob: — istemcide üretilen yedek
  // dosyasının indirilmesi.
  // Supabase kökeni — Hata Defteri fotoğrafları imzalı Storage adresinden gelir.
  ["img-src 'self' data: blob:", supabaseOrigin].filter(Boolean).join(' '),
  "font-src 'self' data:",
  ["connect-src 'self'", supabaseOrigin, sentryOrigin].filter(Boolean).join(' '),
  // Ödeme sağlayıcısına form gönderimi: iyzico ödeme sayfasına POST
  // ediliyor. Yazılmazsa ödeme akışı CSP tarafından durdurulur.
  "form-action 'self' https://sandbox-api.iyzipay.com https://api.iyzipay.com https://sandbox-cpp.iyzipay.com https://cpp.iyzipay.com",
  // X-Frame-Options'ın modern karşılığı; ikisi birlikte duruyor çünkü
  // eski tarayıcılar yalnız ilkini biliyor.
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "upgrade-insecure-requests",
].join('; ')
const securityHeaders = [
  // Tarayıcının içerik türünü tahmin etmesini engeller (MIME sniffing).
  { key: "X-Content-Type-Options", value: "nosniff" },

  // Uygulama başka bir sitenin iframe'ine gömülemez — clickjacking savunması.
  { key: "X-Frame-Options", value: "DENY" },

  // Dış bağlantılara tam URL sızmasın; öğrenci id'si taşıyan yollar var.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },

  // Kullanılmayan güçlü tarayıcı yeteneklerini kapat.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },

  // HTTPS'e kilitle. Yalnız HTTPS üzerinden gönderildiğinde etkilidir,
  // yerel geliştirmede zararsızdır. `preload` BİLİNÇLİ OLARAK YOK:
  // preload listesine girmek geri alması zor bir taahhüttür ve alan adı
  // kesinleşmeden yapılmamalı.
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },

  { key: "Content-Security-Policy", value: csp },
];

const nextConfig: NextConfig = {
  // Derleme anı (sitemap lastModified, İnceleme raporu B5): istek anı
  // değil, dağıtımın kendisi. Değer derlemede gömülür.
  env: { BUILD_TIME: new Date().toISOString() },
  // Sunucu kimliğini gizle: saldırgana bedava bilgi verilmez.
  poweredByHeader: false,

  // Ortak paket TypeScript olarak duruyor. Sayfalardan çağrılınca Next
  // kendisi çeviriyor; instrumentation-client.ts'ten çağrılınca çevirmiyor.
  transpilePackages: ["@iz/shared"],

  experimental: {
    // lucide-react barrel dosyasından import ediliyor (ör. `import { Check,
    // Clock3 } from 'lucide-react'`). Bu ayar olmadan geliştirme derlemesi
    // paketin tamamını çözümlemek zorunda kalıyor. Yalnız derleme/bundle
    // düzeyinde çalışır — çalışma zamanı davranışı aynıdır.
    optimizePackageImports: ["lucide-react"],

    // KİTAP HAVUZU YEDEĞİ SUNUCU EYLEMİNE METİN OLARAK GİDİYOR.
    //
    // Next.js'in varsayılan sunucu eylemi gövde sınırı 1 MB. İçe aktarma
    // arayüzü ise baştan beri 4 MB vaat ediyordu (MAX_FILE_BYTES) ve
    // 1 MB'ı aşan gerçek bir yedek denendiğinde istek PLATFORM düzeyinde
    // reddediliyordu: eylem hiç çalışmadığı için hata yakalanamıyor,
    // kullanıcı toast yerine "Bir hata oluştu" tam sayfa hatası görüyordu.
    //
    // Sınır, arayüzün vaadiyle eşitlendi. 100+ kitaplık bir havuzun JSON'u
    // birkaç yüz KB; 4 MB bunun kat kat üstünde ve dosya boyutu zaten
    // istemcide de sunucuda da ayrıca denetleniyor.
    serverActions: {
      bodySizeLimit: "4mb",
    },
  },

  // SENTRY ÇEKİRDEĞİ SUNUCU PAKETİNE BİR KEZ GİRSİN.
  //
  // Mobil uygulama SDK'nın 10. sürümünü kullandığı için npm, 11. sürümün
  // çekirdeğini altı pakete ayrı ayrı kuruyor. Hepsi gömülünce sunucu
  // açılışı 123 ms uzuyordu; tek kopyayla 61 ms (5 MB → 1,8 MB). Kopyalar
  // aynı sürüm. İki uygulama aynı sürüme geçince bu blok silinebilir.
  webpack(config, { nextRuntime }) {
    if (nextRuntime !== "nodejs") return config;
    const nested = join(dirname(require.resolve("@sentry/nextjs/package.json")), "node_modules");
    for (const name of ["@sentry/core", "@sentry/conventions"]) {
      const copy = join(nested, name);
      if (existsSync(copy)) config.resolve.alias[name] = copy;
    }
    return config;
  },

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

/**
 * SENTRY DERLEME ADIMI: kaynak haritalarını yükler ki hata kaydında
 * sıkıştırılmış kod yerine gerçek satır görünsün.
 *
 * SENTRY_AUTH_TOKEN yalnız Vercel'de. Yoksa harita ÜRETİLMEZ; varsa
 * yüklendikten sonra yayından silinir. İki durumda da kaynak kod
 * tarayıcıya açılmaz.
 *
 * Anahtar değişince yeni DERLEME gerekir. Vercel, apps/web'e dokunmayan
 * kaydı atlar ("Skipped - Not affected"): boş kayıt yetmez, Redeploy gerekir.
 */
export default withSentryConfig(nextConfig, {
  org: "dogukan-cetin",
  project: "iz-web",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,

  // Sentry'deki bir arıza ya da süresi dolmuş anahtar yayını durdurmasın.
  errorHandler: (error) => {
    console.warn("[sentry] kaynak haritaları yüklenemedi:", error.message);
  },

  // Yalnız hata izleme (lib/sentry/options.ts): sayfaları, paketleri ve
  // middleware'i sarmalamaya gerek yok, hatalar instrumentation.ts'ten
  // geliyor. Kapalı özelliklerin kodu tarayıcıya da inmesin.
  autoInstrument: false,
  buildTimeInstrumentation: false,
  routeManifestInjection: false,
  suppressOnRouterTransitionStartWarning: true,
  // Yalnız derlemede: Turbopack (`next dev`) bu ayarı görünce uyarı basıyor.
  ...(process.env.NODE_ENV === "production" && {
    bundleSizeOptimizations: { excludeDebugStatements: true, excludeTracing: true },
  }),
});
