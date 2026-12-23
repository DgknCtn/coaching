import { Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Application from 'expo-application'
import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { supabase } from './supabase'

// BİLDİRİMLER (docs/mobile-plan.md §6). Sistem izni yalnız kullanıcı
// "Bildirimleri aç" dediğinde istenir; açılışta istem yok. İzin verilmese de
// uygulama tam çalışır. Anahtar kaydı register_push_token (168) ile:
// sahip sunucuda oturumdan belirlenir.

const TOKEN_KEY = 'push.token.v1'

/** Olaylar ve hangi role gösterildikleri — sunucudaki tercih listesiyle aynı (169). */
export const PUSH_EVENTS = [
  { event: 'homework_published', role: 'student', label: 'Yeni ödev geldiğinde' },
  { event: 'homework_reviewed', role: 'student', label: 'Ödevin onaylandığında ya da geri gönderildiğinde' },
  { event: 'homework_submitted', role: 'teacher', label: 'Öğrenci ödev teslim ettiğinde' },
  { event: 'support_reply', role: 'teacher', label: 'Destek talebinize yanıt geldiğinde' },
  { event: 'payment_notice', role: 'teacher', label: 'Veli ödeme bildirdiğinde (çalışma alanı sahibi)' },
  { event: 'lead_received', role: 'teacher', label: 'Tanıtım sayfanızdan ön görüşme isteği geldiğinde' },
  { event: 'session_reminder', role: 'teacher', label: 'Görüşmeden 1 saat önce' },
  { event: 'session_reminder', role: 'student', label: 'Dersten 1 saat önce' },
  { event: 'review_due', role: 'student', label: 'Hata Defteri tekrar günü (sabah)' },
  { event: 'payment_received', role: 'parent', label: 'Öğretmen ödemenizi kaydettiğinde' },
  { event: 'parent_weekly', role: 'parent', label: 'Haftalık özet (Pazar sabahı; e-postayı da kapatır)' },
] as const
export type PushRole = 'teacher' | 'student' | 'parent'

// Uygulama açıkken de bildirim üstten görünür.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
})

/**
 * BİLDİRİM EYLEMLERİ (plan §10, P6e). Düğme uygulamayı DOĞRU EKRANDA açar;
 * arka planda hiçbir işlem yapılmaz. Kilit ekranından tek dokunuşla onay
 * bilinçli olarak YOK: çocuk verisi üzerinde işlem uygulama içinde,
 * biyometrik kilit ve onay akışından geçerek yapılır. Kategori adları
 * sunucudaki EVENT_CATEGORY ile aynı (apps/web/lib/push/dispatch.ts).
 */
export const NOTIFICATION_ACTIONS: Record<string, { action: string; title: string; route: string }> = {
  onay: { action: 'open-approvals', title: 'Onaylara git', route: '/onaylar' },
  tekrar: { action: 'start-review', title: 'Tekrara başla', route: '/hata-tekrar' },
  odev: { action: 'open-week', title: 'Haftamı aç', route: '/haftam' },
}

/** Dokunulan eylem düğmesinin ekranı; düğme değilse (bildirime dokunuş) null. */
export function routeFromAction(actionIdentifier: string | null | undefined): string | null {
  if (!actionIdentifier) return null
  return Object.values(NOTIFICATION_ACTIONS).find(a => a.action === actionIdentifier)?.route ?? null
}

async function ensureCategories() {
  for (const [category, a] of Object.entries(NOTIFICATION_ACTIONS)) {
    await Notifications.setNotificationCategoryAsync(category, [
      { identifier: a.action, buttonTitle: a.title, options: { opensAppToForeground: true } },
    ]).catch(() => {})
  }
}

async function ensureChannels() {
  await ensureCategories()
  if (Platform.OS !== 'android') return
  // Kanal adları sunucudaki EVENT_CHANNEL ile aynı (apps/web/lib/push/dispatch.ts).
  // eslint-disable-next-line import/namespace -- AndroidImportance yerel enum; kural onu göremiyor.
  await Notifications.setNotificationChannelAsync('odevler', { name: 'Ödevler', importance: Notifications.AndroidImportance.DEFAULT })
  // eslint-disable-next-line import/namespace -- AndroidImportance yerel enum; kural onu göremiyor.
  await Notifications.setNotificationChannelAsync('onaylar', { name: 'Onaylar', importance: Notifications.AndroidImportance.DEFAULT })
  // eslint-disable-next-line import/namespace -- AndroidImportance yerel enum; kural onu göremiyor.
  await Notifications.setNotificationChannelAsync('hesap', { name: 'Hesap ve destek', importance: Notifications.AndroidImportance.DEFAULT })
  // eslint-disable-next-line import/namespace -- AndroidImportance yerel enum; kural onu göremiyor (üstteki satırlarla aynı yanlış alarm).
  await Notifications.setNotificationChannelAsync('dersler', { name: 'Ders hatırlatmaları', importance: Notifications.AndroidImportance.HIGH })
}

function projectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null
}

export type PushPermission = 'granted' | 'denied' | 'undetermined'

export async function pushPermission(): Promise<PushPermission> {
  const p = await Notifications.getPermissionsAsync()
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied'
}

/** İzin varsa bu cihazın anahtarını oturumdaki hesaba bağlar (istem göstermez). */
export async function registerPushIfPermitted(): Promise<boolean> {
  try {
    if ((await pushPermission()) !== 'granted') return false
    await ensureChannels()
    const id = projectId()
    if (!id) return false
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id })
    const { error } = await supabase.rpc('register_push_token', {
      p_token: token,
      p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
      p_app_version: Application.nativeApplicationVersion ?? null,
    })
    if (error) return false
    await AsyncStorage.setItem(TOKEN_KEY, token)
    return true
  } catch {
    // Simülatör, ağ ya da yapılandırma: bildirim olmadan devam.
    return false
  }
}

/** Kullanıcı "Bildirimleri aç" dediğinde: sistem istemi, sonra kayıt. */
export async function requestPushPermission(): Promise<PushPermission> {
  await ensureChannels()
  const p = await Notifications.requestPermissionsAsync()
  if (p.granted) await registerPushIfPermitted()
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied'
}

/** Çıkıştan ÖNCE: bu cihaz artık bu hesaba bildirim almaz. */
export async function unregisterPush(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY)
    if (token) await supabase.rpc('unregister_push_token', { p_token: token })
    await AsyncStorage.removeItem(TOKEN_KEY)
  } catch {
    // Çıkış engellenmez; ölü anahtar gönderici tarafından temizlenir.
  }
}

/** Bildirime dokununca açılacak ekran: yalnız uygulama içi yol kabul edilir. */
export function routeFromNotification(data: unknown): string | null {
  const route = (data as { route?: unknown } | null)?.route
  return typeof route === 'string' && /^\/[a-z0-9-]+(\?id=[0-9a-f-]{36})?$/.test(route) ? route : null
}
