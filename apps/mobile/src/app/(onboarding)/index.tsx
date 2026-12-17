import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import * as Haptics from 'expo-haptics'

import { ROLES } from '@/features/onboarding-copy'
import { onboarding } from '@/lib/onboarding'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

// R0 · Rol seçimi (docs/mobile-plan.md §5.3).
export default function RoleSelect() {
  const { c } = useTheme()
  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="display" tone="primary" accessibilityRole="header">
          İZ
        </Text>
        <Text variant="heading">İZ&apos;e hoş geldiniz</Text>
        <Text variant="lead">Öğretmen, öğrenci ve veliyi aynı haftada buluşturan ödev ve çalışma takibi.</Text>
        <Text tone="muted">Size uygun tanıtımı göstermemiz için seçin.</Text>
      </View>
      <View style={styles.cards}>
        {ROLES.map(r => (
          <Pressable
            key={r.role}
            accessibilityRole="button"
            accessibilityLabel={`${r.title}. ${r.body}`}
            onPress={() => {
              void Haptics.selectionAsync()
              onboarding.setRole(r.role)
              router.push('/tanitim')
            }}
            style={({ pressed }) => [
              styles.card,
              { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <SymbolView name={r.icon} size={28} tintColor={c.primary} />
            <View style={styles.cardText}>
              <Text variant="lead" style={{ fontWeight: '600' }}>
                {r.title}
              </Text>
              <Text variant="small" tone="muted">
                {r.body}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
      <Text variant="small" tone="muted" style={styles.note}>
        Hesabınızı öğretmeniniz ya da kurumunuz oluşturur.
      </Text>
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { gap: space[2], marginTop: space[6] },
  cards: { gap: space[3] },
  card: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
    padding: space[4],
    borderWidth: 1,
    borderRadius: radius.xl,
  },
  cardText: { flex: 1, gap: space[1] },
  note: { textAlign: 'center' },
})
