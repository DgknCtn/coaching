import { StyleSheet, View } from 'react-native'
import { Text } from './text'

// Baş harfli avatar; renk addan türetilir (aynı ad hep aynı renk).
// Tüm renklerde beyaz metin AA kontrastı sağlar (koyu tonlar seçildi).
const HUES = ['#B8430F', '#1479B0', '#14874E', '#7C3AED', '#A3367A', '#0F766E', '#9A5B00', '#4F46E5'] as const

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const pick = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts.slice(0, 1)
  return pick.map(p => Array.from(p)[0] ?? '').join('').toLocaleUpperCase('tr') || '?'
}

export function avatarColor(name: string): string {
  let h = 0
  for (const ch of name) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
  return HUES[h % HUES.length]
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(name) }]}
    >
      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: size * 0.38, lineHeight: size * 0.5 }} maxFontSizeMultiplier={1}>
        {initials(name)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({ circle: { alignItems: 'center', justifyContent: 'center' } })
