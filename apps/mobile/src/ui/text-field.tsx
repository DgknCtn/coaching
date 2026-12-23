import type { ComponentProps } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { inputText, MAX_FONT_SCALE, MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Text } from './text'

// React 19: `ref` sıradan bir prop (forwardRef gerekmez).
export function TextField({
  label,
  error,
  style,
  ...rest
}: ComponentProps<typeof TextInput> & { label: string; error?: string | null }) {
  const { c } = useTheme()
  return (
    <View style={styles.wrap}>
      {/* Görünen etiket erişilebilirlik ağacında yok: kutu aynı adı taşıyor
          (accessibilityLabel). Aksi halde VoiceOver alan adını iki kez okur,
          dokunmatik otomasyon da kutu yerine etikete dokunur (Maestro'da
          yazılan metin kutuya girmiyordu). */}
      <Text
        variant="small"
        style={{ fontWeight: '600' }}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        placeholderTextColor={c.mutedForeground}
        style={[
          styles.input,
          inputText,
          { color: c.foreground, backgroundColor: c.card, borderColor: error ? c.destructive : c.border },
          style,
        ]}
        {...rest}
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
  input: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderRadius: radius.xl,
    borderCurve: 'continuous',
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
})
