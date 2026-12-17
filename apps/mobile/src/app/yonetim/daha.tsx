import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { router, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'

import { useAuth } from '@/auth/session'
import { adminMode } from '@/lib/admin-mode'
import { WebOnlyHeader, WebOnlyLink } from '@/features/web-only'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Text } from '@/ui/text'

// DAHA — yönetimin ikincil ekranları. Ağır editörler (blog, kütüphane,
// müfredat, fiyat tablosu, partner düzenleme) web panelinde (plan §8).
const ITEMS: { href: Href; title: string; body: string; icon: SymbolViewProps['name'] }[] = [
  { href: '/yonetim/gelir', title: 'Gelir', body: 'Aylık gelir, bekleyen ve başarısız ödemeler', icon: { ios: 'banknote', android: 'payments' } },
  { href: '/yonetim/guvenlik', title: 'Güvenlik', body: 'Giriş özeti, şüpheli kaynaklar, son olaylar', icon: { ios: 'lock.shield', android: 'shield' } },
  { href: '/yonetim/sistem', title: 'Sistem', body: 'Zamanlanmış işler, silme talepleri, veritabanı', icon: { ios: 'server.rack', android: 'dns' } },
  { href: '/yonetim/partnerler', title: 'Partnerler', body: 'Partnerler ve hakedişler', icon: { ios: 'person.2', android: 'handshake' } },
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
        {ITEMS.map(i => (
          <Pressable
            key={i.title}
            accessibilityRole="link"
            accessibilityLabel={`${i.title}. ${i.body}`}
            onPress={() => router.push(i.href)}
            style={({ pressed }) => [styles.item, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.85 : 1 }]}
          >
            <SymbolView name={i.icon} size={24} tintColor={c.primary} />
            <View style={styles.flex}>
              <Text style={{ fontWeight: '600' }}>{i.title}</Text>
              <Text variant="small" tone="muted">
                {i.body}
              </Text>
            </View>
            <Text tone="muted">›</Text>
          </Pressable>
        ))}
        <WebOnlyHeader />
        <WebOnlyLink
          title="Web yönetim paneli"
          body="Blog, kütüphane, müfredat, partner düzenleme ve ayrıntılı raporlar"
          path="/admin"
          icon={{ ios: 'safari', android: 'open_in_browser' }}
        />
        {hasPanel ? <Button label="Öğretmen paneline dön" variant="secondary" onPress={() => adminMode.exit()} /> : null}
        <Button label="Çıkış yap" variant="ghost" onPress={() => void signOut()} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[3] },
  item: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space[3], borderWidth: 1, borderRadius: radius.xl, padding: space[4] },
  flex: { flex: 1, gap: 2 },
})
