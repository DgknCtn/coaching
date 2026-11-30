import { Chips } from '@/ui/chips'
import { setSelectedChild, type LinkedStudent } from './queries'

// Birden çok bağlı öğrenci varsa üstte seçim; tek öğrencide görünmez.
export function ChildPicker({ children, selected }: { children: LinkedStudent[]; selected: LinkedStudent | null }) {
  if (children.length < 2) return null
  return (
    <Chips
      label="Öğrenci"
      options={children.map(c => ({ value: c.id, label: c.full_name }))}
      value={selected?.id ?? null}
      onChange={v => v && setSelectedChild(v)}
    />
  )
}
