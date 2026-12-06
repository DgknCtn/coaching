// ÖĞRETMEN PANELİ KLAVYE KISAYOLLARI (İnceleme raporu §6.8).
//
// Saf mantık burada (vitest node ortamında sınanır); olay dinleyicisi
// components/shared/keyboard-shortcuts.tsx'te. Gmail/GitHub alışkanlığı:
// "g" ardından bir harf sayfaya gider, "?" listeyi açar. Yazı yazılan
// bir alandayken ve Ctrl/Cmd/Alt basılıyken hiçbiri çalışmaz.

export type GoShortcut = { key: string; href: string; label: string }

export const GO_SHORTCUTS: GoShortcut[] = [
  { key: 'd', href: '/teacher', label: 'Dashboard' },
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
