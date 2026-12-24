import { describe, expect, it } from 'vitest'
import { countAsObject } from '../src/work-summary'
import { parentWeekLines, type ParentWeek } from '../src/parent-week'

it.each([
  [1, "1'ini"], [2, "2'sini"], [3, "3'ünü"], [4, "4'ünü"], [5, "5'ini"], [6, "6'sını"], [7, "7'sini"], [8, "8'ini"], [9, "9'unu"],
  [10, "10'unu"], [20, "20'sini"], [30, "30'unu"], [40, "40'ını"], [100, "100'ünü"], [0, "0'ını"],
])('%i → %s', (n, text) => expect(countAsObject(n)).toBe(text))

const week = (o: Partial<ParentWeek> = {}): ParentWeek => ({ total: 12, done: 9, soFar: 9, lastSoFar: 6, ...o })

describe('parentWeekLines', () => {
  it('tek cümle ve geçen haftanın aynı günüyle kıyas', () => {
    expect(parentWeekLines('Elif Kaplan', week())).toEqual({
      line: "Elif bu hafta 12 çalışmanın 9'unu bitirdi.",
      compare: 'Geçen haftanın aynı gününden 3 çalışma fazla.',
    })
  })
  it('geçen hafta teslim yoksa kıyas yok: ilk haftasındaki öğrencinin geçen haftası da yoktur', () => {
    expect(parentWeekLines('Elif', week({ soFar: 4, lastSoFar: 0 })).compare).toBeNull()
  })
  it('hepsi ve hiçbiri', () => {
    expect(parentWeekLines('Elif', week({ done: 12 })).line).toBe('Elif bu hafta 12 çalışmanın hepsini bitirdi.')
    expect(parentWeekLines('Elif', week({ done: 0 })).line).toBe('Elif bu haftanın 12 çalışmasına henüz başlamadı.')
    expect(parentWeekLines('Elif', week({ total: 1, done: 1 })).line).toBe('Elif bu haftanın tek çalışmasını bitirdi.')
  })
  it('azaldıysa suçlamaz: yalnız geçen haftanın sayısını söyler', () => {
    expect(parentWeekLines('Elif', week({ soFar: 3, lastSoFar: 5 })).compare).toBe('Geçen haftanın aynı gününde 5 çalışma bitmişti.')
    expect(parentWeekLines('Elif', week({ soFar: 5, lastSoFar: 5 })).compare).toBe('Geçen haftanın aynı günüyle aynı.')
    expect(parentWeekLines('Elif', week({ soFar: 0, lastSoFar: 0 })).compare).toBeNull()
  })
  it('açık hafta yoksa uydurmaz', () => {
    expect(parentWeekLines('Elif', week({ total: 0, done: 0 })).line).toBe('Elif için bu hafta verilmiş ödev yok.')
  })
})
