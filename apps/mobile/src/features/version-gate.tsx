import { useEffect, useState, type ReactNode } from 'react'
import { Linking, Platform, StyleSheet, View } from 'react-native'
import * as Application from 'expo-application'

import { versionAtLeast } from '@iz/shared/version'
import { api } from '@/lib/api'
import { setRemoteConfig } from '@/lib/remote-config'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

// ZORUNLU GÜNCELLEME VE BAKIM (docs/mobile-plan.md §7.3). Sürüm kuralı
// sunucudan gelir (/api/mobile/config). Sunucuya ulaşılamazsa uygulama
// açılır: çevrimdışı kullanım bir kontrol yüzünden kilitlenmemeli.

type Config = {
  minVersion: Record<'ios' | 'android', string>
  storeUrl: Record<'ios' | 'android', string | null>
  maintenance: string | null
  signup?: boolean
  purchase?: { ios: string | null; android: string | null }
}

export function VersionGate({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<Config | null>(null)

  useEffect(() => {
    void api<Config>('/api/mobile/config').then(res => {
      if (!res.ok) return
      setConfig(res.data)
      setRemoteConfig(res.data)
    })
  }, [])

  const platform = Platform.OS === 'ios' ? 'ios' : 'android'
  const version = Application.nativeApplicationVersion ?? '0.0.0'

  if (config?.maintenance) {
    return (
      <Screen center>
        <Text variant="heading">Kısa bir bakım</Text>
        <Text tone="muted">{config.maintenance}</Text>
      </Screen>
    )
  }

  if (config && !versionAtLeast(version, config.minVersion[platform])) {
    const url = config.storeUrl[platform]
    return (
      <Screen center>
        <View style={styles.block}>
          <Text variant="heading">Güncelleme gerekli</Text>
          <Text tone="muted">
            İZ&apos;in bu sürümü artık desteklenmiyor. Devam etmek için uygulamayı{' '}
            {platform === 'ios' ? 'App Store' : 'Google Play'}&apos;den güncelleyin.
          </Text>
          {url ? <Button label="Güncelle" onPress={() => void Linking.openURL(url)} /> : null}
          <Text variant="caption" tone="muted">
            Yüklü sürüm: {version}
          </Text>
        </View>
      </Screen>
    )
  }

  return <>{children}</>
}

const styles = StyleSheet.create({ block: { gap: space[4] } })
