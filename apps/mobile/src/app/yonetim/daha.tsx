import { ScrollView, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { useAuth } from '@/auth/session'
import { adminMode } from '@/lib/admin-mode'
import { WebOnlyHeader, WebOnlyLink } from '@/features/web-only'
import { space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Text } from '@/ui/text'

// DAHA — yönetimin mobilde henüz olmayan bölümleri web panelinde açılır
// (sistem tarayıcısında; orada da yönetici + iki aşamalı doğrulama gerekir).
const WEB: { title: string; body: string; path: string; icon: { ios: string; android: string } }[] = [
  { title: 'Müşteriler ve çalışma alanları', body: 'Lisans durumu, öğrenci limiti, askıya alma', path: '/admin/musteriler', icon: { ios: 'building.2', android: 'domain' } },
  { title: 'Kullanıcılar', body: 'Arama, rol, iki aşamalı doğrulama, son giriş', path: '/admin/kullanicilar', icon: { ios: 'person.3', android: 'group' } },
  { title: 'Destek talepleri', body: 'Yanıtla, kapat', path: '/admin/talepler', icon: { ios: 'bubble.left.and.bubble.right', android: 'forum' } },
  { title: 'Gelir', body: 'Ödemeler, bekleyenler, başarısız tahsilat, mutabakat', path: '/admin/gelir', icon: { ios: 'banknote', android: 'payments' } },
  { title: 'Güvenlik', body: 'Şüpheli girişler, hız sınırı, denetim kaydı', path: '/admin/guvenlik', icon: { ios: 'lock.shield', android: 'shield' } },
  { title: 'Sistem', body: 'Zamanlanmış işler, veritabanı, saklama', path: '/admin/sistem', icon: { ios: 'server.rack', android: 'dns' } },
  { title: 'Partnerler', body: 'Partner listesi ve hakedişler', path: '/admin/partnerler', icon: { ios: 'person.2.badge.gearshape', android: 'handshake' } },
]

export default function AdminMore() {
  const { c } = useTheme()
  const { state, signOut } = useAuth()
  const hasPanel = state.status === 'signedIn' && state.access.kind === 'ok'
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="heading" accessibilityRole="header">
          Daha
        </Text>
        {hasPanel ? <Button label="Öğretmen paneline dön" variant="secondary" onPress={() => adminMode.exit()} /> : null}
        <WebOnlyHeader />
        {WEB.map(w => (
          <WebOnlyLink key={w.path} title={w.title} body={w.body} path={w.path} icon={w.icon as never} />
        ))}
        <Button label="Çıkış yap" variant="ghost" onPress={() => void signOut()} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[3] },
})
