import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'

import { ROLES } from '@/features/onboarding-copy'
import { onboarding } from '@/lib/onboarding'
import { MIN_TOUCH, space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { Icon } from '@/ui/icon'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

// R0 · Rol seçimi (docs/mobile-plan.md §5.3).
export default function RoleSelect() {
  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="hero" tone="primary" accessibilityRole="header">
          İZ
        </Text>
        <Text variant="heading">İZ&apos;e hoş geldiniz</Text>
        <Text variant="title">Öğretmen, öğrenci ve veliyi aynı haftada buluşturan ödev ve çalışma takibi.</Text>
        <Text tone="muted">Size uygun tanıtımı göstermemiz için seçin.</Text>
      </View>
      <View style={styles.cards}>
        {ROLES.map(r => (
          <Card
            key={r.role}
            accessibilityRole="button"
            accessibilityLabel={`${r.title}. ${r.body}`}
            onPress={() => {
              void Haptics.selectionAsync()
              onboarding.setRole(r.role)
              router.push('/tanitim')
            }}
            style={styles.card}
          >
            <Icon name={r.icon} size={28} color="primary" />
            <View style={styles.cardText}>
              <Text variant="title">
                {r.title}
              </Text>
              <Text variant="small" tone="muted">
                {r.body}
              </Text>
            </View>
          </Card>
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
  },
  cardText: { flex: 1, gap: space[1] },
  note: { textAlign: 'center' },
})
