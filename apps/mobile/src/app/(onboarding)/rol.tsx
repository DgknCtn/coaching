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

// Rol seçimi: denemenin hangi örnekle açılacağını belirler.
export default function RoleSelect() {
  return (
    <Screen>
      <Text variant="heading" accessibilityRole="header" style={styles.header}>
        İZ’i nasıl kullanacaksınız?
      </Text>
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
            <Text variant="title">{r.title}</Text>
            <Text variant="small" tone="muted">
              {r.body}
            </Text>
          </View>
        </Card>
      ))}
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { marginTop: space[6] },
  card: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space[4] },
  cardText: { flex: 1, gap: space[1] },
})
