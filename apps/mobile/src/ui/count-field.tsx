import { View } from 'react-native'
import { TextField } from './text-field'

const MAX = 1000

/** Soru sayısı: rakam klavyesi, 0–1000. 0 yer tutucudur, silinmesi gerekmez. */
export function CountField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <View style={{ flex: 1 }}>
      <TextField
        label={label}
        value={value ? String(value) : ''}
        placeholder="0"
        keyboardType="number-pad"
        maxLength={4}
        selectTextOnFocus
        onChangeText={t => onChange(Math.min(MAX, Number(t.replace(/\D/g, ''))))}
        style={{ textAlign: 'center' }}
      />
    </View>
  )
}
