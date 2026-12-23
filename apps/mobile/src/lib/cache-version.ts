import * as Application from 'expo-application'
import * as Updates from 'expo-updates'

/**
 * Telefonda saklanan sorgu sonuçlarının sürümü. Ekranların beklediği veri
 * biçimi sürümle değişebilir; eski sürümün sakladığı veri yeni ekrana
 * verilmez, internetten yeniden okunur.
 */
export const CACHE_VERSION = [Application.nativeApplicationVersion, Application.nativeBuildVersion, Updates.updateId].filter(Boolean).join('+')
