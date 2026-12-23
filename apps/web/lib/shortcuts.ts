// ÖĞRETMEN PANELİ KLAVYE KISAYOLLARI (İnceleme raporu §6.8).
//
// Saf mantık burada (vitest node ortamında sınanır); olay dinleyicisi
// components/shared/keyboard-shortcuts.tsx'te. Gmail/GitHub alışkanlığı:
// "g" ardından bir harf sayfaya gider, "?" listeyi açar. Yazı yazılan
// bir alandayken ve Ctrl/Cmd/Alt basılıyken hiçbiri çalışmaz.

export type GoShortcut = { key: string; href: string; label: string }

export const GO_SHORTCUTS: GoShortcut[] = [
  { key: 'd', href: '/teacher', label: 'Bugün' },
  { key: 'o', href: '/teacher/students', label: 'Öğrenciler' },
  { key: 'g', href: '/teacher/gorusmeler', label: 'Ders & Görüşmeler' },
  { key: 'k', href: '/teacher/books', label: 'Kitaplar' },
  { key: 'm', href: '/teacher/curriculum', label: 'Müfredat' },
  { key: 'f', href: '/teacher/finans', label: 'Finans' },
  { key: 'a', href: '/teacher/ayarlar', label: 'Ayarlar' },
]

/** "g" ile ikinci harf arasında beklenen en uzun süre. */
export const SEQUENCE_TIMEOUT_MS = 1200

const STUDENT_PAGE = /^\/teacher\/students\/([0-9a-f-]{36})(?:\/|$)/

/** Öğrenci sayfasındaysak "n" o öğrencinin ödev planlamasını açar. */
export function newHomeworkHref(pathname: string): string | null {
  const m = STUDENT_PAGE.exec(pathname)
  return m ? `/teacher/students/${m[1]}/homework/new` : null
}

export type ShortcutAction = { kind: 'go'; href: string } | { kind: 'help' } | { kind: 'pending' } | null

/**
 * Tek bir tuş basışının sonucu. `pendingG`: bir önceki basış "g" idi ve
 * süre dolmadı. Dönen 'pending' çağırana "g'yi hatırla" der.
 */
export function resolveShortcut(key: string, pendingG: boolean, pathname: string): ShortcutAction {
  if (pendingG) {
    const hit = GO_SHORTCUTS.find(s => s.key === key)
    return hit ? { kind: 'go', href: hit.href } : null
  }
  if (key === 'g') return { kind: 'pending' }
  if (key === '?') return { kind: 'help' }
  if (key === 'n') {
    const href = newHomeworkHref(pathname)
    return href ? { kind: 'go', href } : null
  }
  return null
}

/** Odak yazı alanındaysa kısayol yok: "g" harfi metne girmeli. */
export function isTypingTarget(el: { tagName?: string; isContentEditable?: boolean; type?: string } | null): boolean {
  if (!el) return false
  if (el.isContentEditable) return true
  const tag = (el.tagName ?? '').toUpperCase()
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag !== 'INPUT') return false
  // Onay kutusu ve düğme benzeri girişlerde yazı yazılmaz.
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes((el.type ?? 'text').toLowerCase())
}

// ------------------------------------------------------------
// KOMUT PALETİ (Ctrl/Cmd + K) — öğrenci ve sayfa araması
// ------------------------------------------------------------

export type PaletteItem = { kind: 'student' | 'page'; label: string; hint?: string; href: string }

const PALETTE_PAGES: PaletteItem[] = [
  ...GO_SHORTCUTS.map(s => ({ kind: 'page' as const, label: s.label, href: s.href })),
  { kind: 'page', label: 'Yeni Öğrenci', href: '/teacher/students/new' },
  { kind: 'page', label: 'Onaylar ve görevler', href: '/teacher/tasks' },
  { kind: 'page', label: 'Soru & Hata Takibi', href: '/teacher/hata-defteri' },
  { kind: 'page', label: 'Tanıtım sayfam', href: '/teacher/tanitim' },
  { kind: 'page', label: 'Destek', href: '/teacher/destek' },
]

/** Türkçe büyük/küçük harf ve aksan farkını yok sayan arama anahtarı. */
export function searchKey(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
}

/**
 * Sorguya uyan öğeler: önce öğrenciler (en sık aranan), sonra sayfalar.
 * Kelime başında eşleşen önce gelir ("de" → "Deniz", sonra "Ademoğlu").
 */
export function paletteItems(
  query: string,
  students: { id: string; fullName: string; gradeLevel?: string | null }[],
  limit = 8
): PaletteItem[] {
  const q = searchKey(query.trim())
  const studentItems: PaletteItem[] = students.map(s => ({
    kind: 'student',
    label: s.fullName,
    hint: s.gradeLevel ?? undefined,
    href: `/teacher/students/${s.id}`,
  }))
  const all = [...studentItems, ...PALETTE_PAGES]
  if (!q) return [...studentItems.slice(0, 5), ...PALETTE_PAGES].slice(0, limit)
  const score = (label: string) => {
    const k = searchKey(label)
    if (k.startsWith(q)) return 0
    if (k.split(/\s+/).some(w => w.startsWith(q))) return 1
    return k.includes(q) ? 2 : -1
  }
  return all
    .map((item, i) => ({ item, s: score(item.label), i }))
    .filter(x => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .slice(0, limit)
    .map(x => x.item)
}
