'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'

// Konu satırı ekleme: resmî müfredattan ya da öğretmenin konularından
// seçilir; listede yoksa adı yazılır. Sınav penceresi ve Sınav Konu
// Dağılımları ortak kullanır.

export interface PickedRow {
  label: string
  themeId: string | null
  outcomeId: string | null
  topicId: string | null
}
export interface RowOption {
  key: string
  group: string
  label: string
  row: PickedRow
}

export function RowPicker({ options, onAdd }: { options: RowOption[]; onAdd: (row: PickedRow) => void }) {
  const [free, setFree] = useState(options.length === 0)
  const [text, setText] = useState('')
  const groups = [...new Set(options.map(o => o.group))]
  if (!free) {
    return (
      <NativeSelect
        aria-label="Konu ekle"
        value=""
        onChange={e => {
          if (e.target.value === 'yaz') return setFree(true)
          const o = options.find(x => x.key === e.target.value)
          if (o) onAdd(o.row)
        }}
      >
        <option value="">+ Konu ekle</option>
        {groups.map(g => (
          <optgroup key={g} label={g}>
            {options.filter(o => o.group === g).map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
          </optgroup>
        ))}
        <option value="yaz">Listede yok, kendim yazacağım</option>
      </NativeSelect>
    )
  }
  const add = () => {
    if (!text.trim()) return
    onAdd({ label: text.trim(), themeId: null, outcomeId: null, topicId: null })
    setText('')
  }
  return (
    <div className="flex gap-2">
      <Input aria-label="Konu adı" value={text} maxLength={300} placeholder="Konu adı" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
      <Button type="button" variant="outline" disabled={!text.trim()} onClick={add}>Ekle</Button>
      {options.length > 0 && <Button type="button" variant="ghost" onClick={() => setFree(false)}>Listeden</Button>}
    </div>
  )
}
