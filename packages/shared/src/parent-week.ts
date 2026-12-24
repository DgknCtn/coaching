import { countAsObject } from './work-summary'

// VELİNİN TEK CÜMLESİ (docs/mobil-ux-plan.md §6.3). Kötü haftada suçlayan
// dil yok: azalma "daha az" diye yazılmaz, yalnız geçen haftanın sayısı verilir.

export interface ParentWeek {
  /** Açık çalışma haftasının işi ve gönderileni. */
  total: number
  done: number
  /** Pazartesiden bugüne gönderilen; bu hafta ve geçen haftanın aynı günü. */
  soFar: number
  lastSoFar: number
}

export function parentWeekLines(fullName: string, w: ParentWeek): { line: string; compare: string | null } {
  const name = fullName.trim().split(/\s+/)[0]
  return { line: line(name, w), compare: compare(w) }
}

function line(name: string, { total, done }: ParentWeek): string {
  if (total === 0) return `${name} için bu hafta verilmiş ödev yok.`
  if (done === 0) return `${name} bu haftanın ${total} çalışmasına henüz başlamadı.`
  if (total === 1) return `${name} bu haftanın tek çalışmasını bitirdi.`
  return `${name} bu hafta ${total} çalışmanın ${done >= total ? 'hepsini' : countAsObject(done)} bitirdi.`
}

function compare({ soFar, lastSoFar }: ParentWeek): string | null {
  // Geçen hafta teslim yoksa (ilk haftada geçen hafta da yoktur) kıyas söylenmez.
  if (lastSoFar === 0) return null
  if (soFar > lastSoFar) return `Geçen haftanın aynı gününden ${soFar - lastSoFar} çalışma fazla.`
  if (soFar === lastSoFar) return 'Geçen haftanın aynı günüyle aynı.'
  return `Geçen haftanın aynı gününde ${lastSoFar} çalışma bitmişti.`
}
