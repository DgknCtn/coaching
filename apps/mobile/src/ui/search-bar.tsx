import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import { inputText, MAX_FONT_SCALE, MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Icon } from './icon'

/** Arama kutusu; temizle düğmeli. Sıralama/eşleme çağıranın işi (`localeCompare(…, 'tr')`). */
export function SearchBar({ value, onChange, placeholder = 'Ara' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const { c } = useTheme()
  return (
    <View style={[styles.wrap, { backgroundColor: c.muted }]}>
      <Icon name={{ ios: 'magnifyingglass', android: 'search' }} size={18} color="mutedForeground" />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.mutedForeground}
        accessibilityLabel={placeholder}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="never"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[inputText, styles.input, { color: c.foreground }]}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Aramayı temizle" hitSlop={12} onPress={() => onChange('')}>
          <Icon name={{ ios: 'xmark.circle.fill', android: 'cancel' }} size={18} color="mutedForeground" />
        </Pressable>
      ) : null}
    </View>
  )
}

/** Türkçe duyarlı arama eşleşmesi: "ış" ↔ "IŞ", "i" ↔ "İ". */
export function matchesTr(text: string, query: string): boolean {
  const q = query.trim().toLocaleLowerCase('tr')
  return !q || text.toLocaleLowerCase('tr').includes(q)
}

const styles = StyleSheet.create({
  wrap: { minHeight: MIN_TOUCH - 4, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], borderRadius: radius.xl },
  input: { flex: 1, paddingVertical: space[2] },
})
