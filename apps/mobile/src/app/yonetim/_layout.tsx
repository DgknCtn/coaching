import { useEffect, useState } from 'react'
import { usePreventScreenCapture } from 'expo-screen-capture'

import { adminMode } from '@/lib/admin-mode'
import { biometricAvailable } from '@/features/biometric-lock'
import { RoleTabs, type TabDef } from '@/features/role-tabs'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'

// YÖNETİCİ PANELİ (P8, plan §8). Web /admin'in "cepten yönetim" alt kümesi.
// Güvenlik: veriyi her RPC kendisi korur (yönetici + iki aşamalı doğrulama);
// burada ek olarak ekran görüntüsü kapalı, biyometrik kilit zorunlu
// (features/biometric-lock), oturum 12 saat hareketsizlikte kapanır.
export const unstable_settings = { anchor: 'panel' }

const TABS: TabDef[] = [
  { name: 'panel', title: 'Panel', icon: { ios: 'gauge.with.dots.needle.33percent', android: 'monitoring' } },
  { name: 'musteriler', title: 'Müşteriler', icon: { ios: 'building.2', android: 'domain' } },
  { name: 'talepler', title: 'Talepler', icon: { ios: 'bubble.left.and.bubble.right', android: 'forum' } },
  { name: 'kullanicilar', title: 'Kullanıcılar', icon: { ios: 'person.3', android: 'group' } },
  { name: 'talep', title: 'Talep', icon: { ios: 'bubble.left', android: 'chat' }, hidden: true },
  { name: 'gelir', title: 'Gelir', icon: { ios: 'banknote', android: 'payments' }, hidden: true },
  { name: 'guvenlik', title: 'Güvenlik', icon: { ios: 'lock.shield', android: 'shield' }, hidden: true },
  { name: 'sistem', title: 'Sistem', icon: { ios: 'server.rack', android: 'dns' }, hidden: true },
  { name: 'partnerler', title: 'Partnerler', icon: { ios: 'person.2', android: 'handshake' }, hidden: true },
  { name: 'calisma-alani', title: 'Çalışma alanı', icon: { ios: 'building.2', android: 'domain' }, hidden: true },
  { name: 'daha', title: 'Daha', icon: { ios: 'ellipsis.circle', android: 'more_horiz' } },
]

export default function AdminLayout() {
  usePreventScreenCapture('yonetim')
  const [bio, setBio] = useState<'checking' | 'ok' | 'missing'>('checking')
  useEffect(() => {
    let alive = true
    void biometricAvailable().then(ok => alive && setBio(ok ? 'ok' : 'missing'))
    return () => {
      alive = false
    }
  }, [])
  if (bio === 'checking') return null
  if (bio === 'missing') {
    return (
      <Screen center>
        <EmptyState
          icon={{ ios: 'faceid', android: 'fingerprint' }}
          title="Biyometrik doğrulama gerekli"
          description="Yönetici paneli yalnız Face ID ya da parmak izi kurulu cihazda açılır. Cihaz ayarlarından kurup yeniden deneyin."
        />
        <Button label="Geri dön" variant="secondary" onPress={() => adminMode.exit()} />
      </Screen>
    )
  }
  return <RoleTabs tabs={TABS} />
}
