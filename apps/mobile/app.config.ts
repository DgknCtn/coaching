import type { ExpoConfig } from 'expo/config'
import pkg from './package.json'

// İZ MOBİL — Expo yapılandırması (docs/mobile-plan.md §3, §7.3).
//
// YALNIZ PUBLIC DEĞERLER. Mobil pakete giren her şey telefona iner; servis
// anahtarı, HMAC sırrı, AI ya da ödeme anahtarı buraya ve uygulama koduna
// asla girmez (apps/web/tests/mobile-no-secrets.test.ts). İstemci yalnız
// EXPO_PUBLIC_* değişkenlerini okur.
//
// Ortam: APP_VARIANT = development | preview | production. Bundle kimliği ve
// uygulama adı K-13 kararına kadar geçici.

type Variant = 'development' | 'preview' | 'production'
const variant = (process.env.APP_VARIANT ?? 'development') as Variant

const BASE_ID = 'com.matematiginmuhendisi.iz'
const ID: Record<Variant, string> = {
  development: `${BASE_ID}.dev`,
  preview: `${BASE_ID}.preview`,
  production: BASE_ID,
}
const NAME: Record<Variant, string> = {
  development: 'İZ (dev)',
  preview: 'İZ (önizleme)',
  production: 'İZ',
}

// EAS PROJESİ (eas init, 14.12.2026): @dogukancetin/iz. Kimlik gizli değil;
// yapılandırmada SABİT durur, çünkü EAS CLI ve bulut derlemeleri
// .env.local'ı okumaz. Ortamdan verilirse (EXPO_PUBLIC_EAS_PROJECT_ID) o geçer.
const EAS_PROJECT_ID = '8a95079b-5c82-4ce6-97a4-eb47de6f3179'
const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || EAS_PROJECT_ID

// Adlar @iz/shared/design-tokens `fonts` ile aynı (tests/theme.test.tsx).
const GOOGLE = '../../node_modules/@expo-google-fonts'
const FONTS = [
  {
    family: 'Inter',
    files: [
      { path: `${GOOGLE}/inter/400Regular/Inter_400Regular.ttf`, weight: 400 },
      { path: `${GOOGLE}/inter/500Medium/Inter_500Medium.ttf`, weight: 500 },
      { path: `${GOOGLE}/inter/600SemiBold/Inter_600SemiBold.ttf`, weight: 600 },
      { path: `${GOOGLE}/inter/700Bold/Inter_700Bold.ttf`, weight: 700 },
    ],
  },
  {
    family: 'Bricolage Grotesque',
    files: [
      { path: `${GOOGLE}/bricolage-grotesque/600SemiBold/BricolageGrotesque_600SemiBold.ttf`, weight: 600 },
      { path: `${GOOGLE}/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf`, weight: 700 },
    ],
  },
]

const ICONS = [
  { name: 'Gece', file: 'gece', color: '#1F1712' },
  { name: 'Seftali', file: 'seftali', color: '#FBD3BC' },
]

const config: ExpoConfig = {
  name: NAME[variant],
  slug: 'iz',
  owner: 'dogukancetin',
  // TEK KAYNAK: package.json. Mağaza sürümü (1.0.0); derleme numarası
  // (buildNumber / versionCode) EAS'te uzaktan, production'da autoIncrement.
  version: pkg.version,
  // OTA uyumluluğu: yerel kodu etkileyen her değişiklik (paket, eklenti,
  // yapılandırma) parmak izini değiştirir; eski derlemeye uyumsuz JS gitmez.
  runtimeVersion: { policy: 'fingerprint' },
  updates: projectId ? { url: `https://u.expo.dev/${projectId}` } : { enabled: false },
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'iz',
  userInterfaceStyle: 'automatic',
  platforms: ['ios', 'android'],
  ios: {
    bundleIdentifier: ID[variant],
    // K-06 önerisi: v1'de yalnız iPhone (iPad'de uyumluluk modu).
    supportsTablet: false,
    infoPlist: {
      // Yalnız HTTPS ve işletim sisteminin şifrelemesi (V-06).
      ITSAppUsesNonExemptEncryption: false,
    },
    // PRIVACY MANIFEST (docs/mobile-plan.md §4.1, §4.3). İzleme yok; toplanan
    // veriler yalnız uygulama işlevi için ve kimlikle bağlı. Expo/RN
    // paketlerinin kendi manifestleri derlemede bununla birleşir; birleşik
    // çıktı prebuild sonrası kontrol edilir (V-04).
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1'] },
      ],
      NSPrivacyCollectedDataTypes: [
        'NSPrivacyCollectedDataTypeName',
        'NSPrivacyCollectedDataTypeEmailAddress',
        'NSPrivacyCollectedDataTypePhoneNumber',
        'NSPrivacyCollectedDataTypeUserID',
        'NSPrivacyCollectedDataTypePhotosorVideos',
        'NSPrivacyCollectedDataTypeOtherUserContent',
        'NSPrivacyCollectedDataTypeOtherFinancialInfo',
        'NSPrivacyCollectedDataTypePurchaseHistory',
        'NSPrivacyCollectedDataTypeDeviceID',
      ].map(type => ({
        NSPrivacyCollectedDataType: type,
        NSPrivacyCollectedDataTypeLinked: true,
        NSPrivacyCollectedDataTypeTracking: false,
        NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
      })).concat(
        // Hata izleme (Sentry, src/lib/sentry.ts): çökme raporu ve oturum
        // sağlığı. Kimlik eklenmez (sendDefaultPii kapalı, kayıt temizlenir)
        // → kimlikle BAĞLI DEĞİL. App Store "App Privacy" formu da böyle.
        ['NSPrivacyCollectedDataTypeCrashData', 'NSPrivacyCollectedDataTypeOtherDiagnosticData'].map(type => ({
          NSPrivacyCollectedDataType: type,
          NSPrivacyCollectedDataTypeLinked: false,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        }))
      ).concat(
        // Kimliksiz deneme sayacı (src/lib/measure.ts).
        [
          {
            NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeProductInteraction',
            NSPrivacyCollectedDataTypeLinked: false,
            NSPrivacyCollectedDataTypeTracking: false,
            NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAnalytics'],
          },
        ]
      ),
    },
  },
  android: {
    package: ID[variant],
    adaptiveIcon: {
      backgroundColor: '#F6EFE8',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Zamanlanmış yerel alarm yok; Play'in hassas izin beyanı gerekmesin (§4.2).
    blockedPermissions: ['android.permission.SCHEDULE_EXACT_ALARM', 'android.permission.USE_EXACT_ALARM'],
  },
  plugins: [
    'expo-router',
    // Hata izleme (K-12, AB bölgesi). Source map yüklemesi kuruluş, proje ve
    // sunucuyu DERLEME ORTAMINDAN okur (EAS env: SENTRY_ORG, SENTRY_PROJECT,
    // SENTRY_URL=https://de.sentry.io/, SENTRY_AUTH_TOKEN); burada yazılmaz
    // ki yapılandırma yalnız APP_VARIANT ve EXPO_PUBLIC_* okusun
    // (apps/web/tests/mobile-no-secrets.test.ts). DSN yoksa Sentry başlamaz.
    '@sentry/react-native/expo',
    // SDK 58.0.6'dan beri durum çubuğu ayarı yapılandırma eklentisiyle.
    'expo-status-bar',
    // Sistem pencerelerinin düğmeleri marka renginde (tests/android-accent.test.ts).
    ['./plugins/with-android-accent', { light: '#B8430F', dark: '#F0834E' }],
    // Yazı tipleri derlemeye gömülür (docs/mobil-ux-plan.md §4): açılışta
    // yükleme beklenmez, ağırlık dosyası ada göre seçilir. Ekran adı tek:
    // iOS dosyanın kendi aile adını, Android buradaki adı kullanır.
    ['expo-font', { ios: { fonts: FONTS.flatMap(f => f.files.map(d => d.path)) }, android: { fonts: FONTS.map(f => ({ fontFamily: f.family, fontDefinitions: f.files })) } }],
    // Öğrencinin bugünü ana ekranda (mobil-ux-plan U7); ad ve ders yazılmaz.
    [
      'expo-widgets',
      {
        enableAndroid: true,
        widgets: [
          {
            name: 'BugununIzi',
            displayName: 'Bugünün izi',
            description: 'Bugün kaç çalışman var, kaçı bitti.',
            ios: { supportedFamilies: ['systemSmall', 'systemMedium'], initialLayout: './src/widgets/today.ios.tsx' },
            android: { minWidth: 110, minHeight: 110, targetCellWidth: 2, targetCellHeight: 2, resizeMode: 'both', initialLayout: './src/widgets/today.android.tsx' },
          },
        ],
      },
    ],
    // Seçenekli simge: adlar src/features/icon-picker.tsx ile aynı.
    ['expo-alternate-app-icons', ICONS.map(i => ({ name: i.name, ios: `./assets/images/simge/${i.file}.png`, android: { foregroundImage: './assets/images/android-icon-foreground.png', backgroundColor: i.color } }))],
    // Bildirim izni kullanım anında, ön izin ekranından sonra istenir (§6.5).
    ['expo-notifications', { color: '#B8430F' }],
    // Oturum anahtarı Keychain/Keystore'da; Android yedeğine girmez.
    ['expo-secure-store', { configureAndroidBackup: true }],
    [
      'expo-image-picker',
      {
        // İzin metinleri Türkçe ve amaca özel; izin ilk kullanımda istenir (Apple 5.1.1).
        cameraPermission: "Hata Defteri'ne sorunun fotoğrafını eklemek için kamerayı kullanır.",
        photosPermission: "Hata Defteri'ne galeriden soru fotoğrafı seçmek için kullanılır.",
        microphonePermission: false,
      },
    ],
    [
      'expo-local-authentication',
      // İzin metni Türkçe ve amaca özel (Apple 5.1.1, docs/mobile-plan.md §4.1).
      { faceIDPermission: 'Uygulamayı Face ID ile açmanız için kullanılır.' },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#F6EFE8',
        image: './assets/images/splash-icon.png',
        imageWidth: 160,
        dark: { backgroundColor: '#0C0D10' },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    variant,
    // Push anahtarı EAS proje kimliğine bağlı; `eas init` sonrası ortamdan
    // gelir. Yoksa uygulama bildirim kaydını sessizce atlar.
    eas: projectId ? { projectId } : undefined,
  },
}

export default config
