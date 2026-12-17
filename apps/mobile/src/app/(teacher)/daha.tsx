import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { router, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'

import { useAuth } from '@/auth/session'
import { adminMode } from '@/lib/admin-mode'
import { confirmBiometric } from '@/features/biometric-lock'
import { useTeacher } from '@/teacher/use-teacher'
import { WebOnlyHeader, WebOnlyLink } from '@/features/web-only'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Text } from '@/ui/text'

// DAHA — öğretmenin ikincil ekranları. Satışla ilgili hiçbir şey (abonelik,
// plan, fiyat) burada yok (Apple 3.1.1).
type Item = { href: Href; title: string; body: string; icon: SymbolViewProps['name']; ownerOnly?: boolean }
const ITEMS: Item[] = [
  { href: '/kitaplar', title: 'Kitaplar', body: 'Çalışma alanının kitapları', icon: { ios: 'books.vertical', android: 'library_books' } },
  { href: '/ayarlar', title: 'Ayarlar', body: 'Adınız, çalışma alanı adı, bildirimler ve şifre', icon: { ios: 'gearshape', android: 'settings' } },
  { href: '/donemler', title: 'Dönemler', body: 'Aktif dönem ve dönem tarihleri', icon: { ios: 'calendar.badge.clock', android: 'date_range' } },
  { href: '/destek', title: 'Destek', body: 'Talep açın, yanıtları görün', icon: { ios: 'questionmark.bubble', android: 'support_agent' } },
  { href: '/finans', title: 'Finans', body: 'Ders ücretleri, bakiyeler ve tahsilatlar', icon: { ios: 'banknote', android: 'payments' }, ownerOnly: true },
  { href: '/hesap-veri', title: 'Hesap ve veri', body: 'Çalışma alanının ve hesabın silinmesi', icon: { ios: 'trash', android: 'delete' }, ownerOnly: true },
  { href: '/guvenlik', title: 'Hesap hareketleri', body: 'Giriş, çıkış ve şifre olayları', icon: { ios: 'list.bullet.rectangle', android: 'history' } },
  { href: '/hesap', title: 'Güvenlik ve hukuki', body: 'Biyometrik kilit, gizlilik, koşullar, çıkış', icon: { ios: 'lock.shield', android: 'shield' } },
]

export default function More() {
  const { c } = useTheme()
  const t = useTeacher()
  const { state } = useAuth()
  const isAdmin = state.status === 'signedIn' && !!state.isAdmin
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="heading" accessibilityRole="header">
          Daha
        </Text>
        {ITEMS.filter(i => !i.ownerOnly || t?.role === 'owner').map(i => (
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
        {isAdmin ? (
          // Yalnız platform yöneticisi görür (sunucu: is_platform_admin, aal2).
          // Geçiş biyometrik onay ister (plan §8).
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yönetici paneli. Platformun durumu, müşteriler ve sistem"
            onPress={() => void confirmBiometric('Yönetici paneline geç').then(ok => ok && adminMode.enter())}
            style={({ pressed }) => [styles.item, { backgroundColor: c.card, borderColor: c.primary, opacity: pressed ? 0.85 : 1 }]}
          >
            <SymbolView name={{ ios: 'gauge.with.dots.needle.33percent', android: 'monitoring' }} size={24} tintColor={c.primary} />
            <View style={styles.flex}>
              <Text style={{ fontWeight: '600' }}>Yönetici paneli</Text>
              <Text variant="small" tone="muted">
                Platformun durumu, müşteriler ve sistem
              </Text>
            </View>
            <Text tone="muted">›</Text>
          </Pressable>
        ) : null}
        {/* F5 → v1.1: ağır editörler web panelinde (features/web-only.tsx). */}
        <WebOnlyHeader />
        <WebOnlyLink
          title="Kitap yapısı ve eşleme"
          body="Bölümler, sayfa aralıkları, müfredat eşlemesi ve kitap yedeği"
          path="/teacher/books"
          icon={{ ios: 'text.book.closed', android: 'menu_book' }}
        />
        <WebOnlyLink
          title="Müfredat şablonları"
          body="Konu listeleri ve resmî müfredat bağları"
          path="/teacher/curriculum"
          icon={{ ios: 'list.bullet.indent', android: 'format_list_bulleted' }}
        />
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
