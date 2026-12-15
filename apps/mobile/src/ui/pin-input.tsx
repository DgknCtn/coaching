import { useRef } from 'react'
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native'
import { radius, space, useTheme } from '@/theme/tokens'
import { Text } from './text'

// PIN / tek kullanımlık kod: görünmez tek bir alan + kutular. Yapıştırma ve
// SMS/OTP otomatik doldurma tek alanda doğal çalışır; kutular yalnız görüntü.
export function PinInput({
  value,
  onChange,
  length = 6,
  secure = true,
  label,
  error,
  onComplete,
}: {
  value: string
  onChange: (v: string) => void
  length?: number
  secure?: boolean
  label: string
  error?: string
  onComplete?: (v: string) => void
}) {
  const { c } = useTheme()
  const ref = useRef<TextInputInstance>(null)
  const set = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, length)
    onChange(next)
    if (next.length === length) onComplete?.(next)
  }
  return (
    <View style={styles.wrap}>
      <Pressable accessible={false} onPress={() => ref.current?.focus()} style={styles.row}>
        {Array.from({ length }, (_, i) => {
          const filled = i < value.length
          const active = i === Math.min(value.length, length - 1)
          return (
            <View
              key={i}
              style={[styles.box, { borderColor: error ? c.destructive : active ? c.primary : c.border, backgroundColor: c.card }]}
            >
              <Text variant="title" accessibilityElementsHidden importantForAccessibility="no">
                {filled ? (secure ? '•' : value[i]) : ''}
              </Text>
            </View>
          )
        })}
      </Pressable>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={set}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        secureTextEntry={secure}
        accessibilityLabel={`${label}, ${length} haneli`}
        accessibilityHint={error}
        caretHidden
        style={styles.hidden}
      />
      {error ? (
        <Text variant="small" tone="destructive" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  row: { flexDirection: 'row', gap: space[2], justifyContent: 'center' },
  box: { width: 46, height: 54, borderWidth: 1.5, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  hidden: { position: 'absolute', opacity: 0.011, width: '100%', height: 54 },
})
