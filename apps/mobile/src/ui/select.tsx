import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Icon } from './icon'
import { ListRow } from './list-row'
import { Sheet } from './sheet'
import { Text } from './text'

/** Sheet tabanlı seçim alanı (uzun listeler için Chips yerine). */
export function Select<T extends string>({
  label,
  options,
  value,
  onChange,
  placeholder = 'Seçin',
}: {
  label: string
  options: { value: T; label: string; description?: string }[]
  value: T | null
  onChange: (v: T) => void
  placeholder?: string
}) {
  const { c } = useTheme()
  const [open, setOpen] = useState(false)
  const current = options.find(o => o.value === value)
  return (
    <View style={styles.wrap}>
      <Text variant="small" style={{ fontWeight: '600' }}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? placeholder}`}
        accessibilityHint="Seçenekleri açar"
        onPress={() => setOpen(true)}
        style={[styles.field, { borderColor: c.border, backgroundColor: c.card }]}
      >
        <Text tone={current ? 'default' : 'muted'} style={styles.flex} numberOfLines={1}>
          {current?.label ?? placeholder}
        </Text>
        <Icon name={{ ios: 'chevron.up.chevron.down', android: 'unfold_more' }} size={16} color="mutedForeground" />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
        {options.map(o => (
          <ListRow
            key={o.value}
            title={o.label}
            subtitle={o.description}
            arrow={null}
            trailing={o.value === value ? <Icon name={{ ios: 'checkmark', android: 'check' }} size={18} color="primary" label="Seçili" /> : undefined}
            onPress={() => {
              onChange(o.value)
              setOpen(false)
            }}
          />
        ))}
      </Sheet>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  flex: { flex: 1 },
  field: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space[2], borderWidth: 1, borderRadius: radius.xl, borderCurve: 'continuous', paddingHorizontal: space[3] },
})
