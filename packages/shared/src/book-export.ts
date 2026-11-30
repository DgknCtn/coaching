import type { SupabaseClient } from '@supabase/supabase-js'

// KİTAP HAVUZU YEDEĞİ (R4 §8) — web /teacher/books/export ve mobil dışa
// aktarma için ortak sorgu ve CSV üretimi. Dosya cihazda/sunucuda üretilir;
// veri RLS altında, yalnız kendi çalışma alanı.

export const BOOK_EXPORT_SELECT = `
      id, title, subject, publisher, level_exam, exam_type, edition_year,
      tracking_mode, video_mode, video_url, description, status,
      book_sections(
        id, title, order_index, note, video_url,
        parent_section_id, test_start, test_end,
        book_tests(id, title, order_index, page_start, page_end)
      )
    `

export interface ExportSection {
  id: string
  title: string
  order_index: number
  note: string | null
  video_url: string | null
  /** R7-03: alt bölüm hiyerarşisi ve basılı test aralığı. */
  parent_section_id: string | null
  test_start: number | null
  test_end: number | null
  book_tests: { id: string; title: string; order_index: number; page_start: number | null; page_end: number | null }[]
}

export interface ExportBook {
  id: string
  title: string
  subject: string
  publisher: string | null
  level_exam: string | null
  exam_type: string | null
  edition_year: number | null
  tracking_mode: string
  video_mode: string
  video_url: string | null
  description: string | null
  status: string
  book_sections: ExportSection[]
}

function csvCell(value: unknown): string {
  if (value == null) return ''
  let s = String(value)

  // Formül enjeksiyonu: Excel/Sheets `=`, `+`, `-`, `@` ile başlayan bir
  // hücreyi formül olarak yorumlar. Kitap adı `=HYPERLINK(...)` gibi bir
  // metin taşıyorsa dosyayı açan kişide çalışırdı. Tek tırnak öneki
  // hücreyi metne sabitler ve tabloda görünmez.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`

  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(books: ExportBook[]): string {
  const header = [
    'kitap_id', 'kitap_adi', 'ders', 'yayin', 'seviye_sinav', 'baski_yili',
    'takip_turu', 'video_modu', 'video_baglantisi', 'aciklama', 'durum',
    'bolum_adi', 'bolum_sirasi', 'bolum_notu',
    // R7-03: yedek, alt bölüm hiyerarşisini ve basılı aralığı kaybetmemeli.
    'ust_bolum_adi', 'ilk_test', 'son_test',
    'birim_adi', 'birim_sirasi',
    'sayfa_baslangic', 'sayfa_bitis',
  ]
  const rows: string[] = [header.join(',')]

  for (const book of books) {
    const bookCells = [
      book.id, book.title, book.subject, book.publisher, book.level_exam, book.edition_year,
      book.tracking_mode, book.video_mode, book.video_url, book.description, book.status,
    ]
    const sections = [...(book.book_sections ?? [])].sort((a, b) => a.order_index - b.order_index)
    const titleById = new Map(sections.map(s => [s.id, s.title]))

    if (sections.length === 0) {
      rows.push([...bookCells, '', '', '', '', '', '', '', '', '', ''].map(csvCell).join(','))
      continue
    }

    for (const section of sections) {
      const sectionCells = [
        section.title,
        section.order_index,
        section.note,
        section.parent_section_id ? (titleById.get(section.parent_section_id) ?? '') : '',
        section.test_start,
        section.test_end,
      ]
      const tests = [...(section.book_tests ?? [])].sort((a, b) => a.order_index - b.order_index)
      if (tests.length === 0) {
        rows.push([...bookCells, ...sectionCells, '', '', '', ''].map(csvCell).join(','))
        continue
      }
      for (const test of tests) {
        rows.push(
          [
            ...bookCells,
            ...sectionCells,
            test.title, test.order_index, test.page_start, test.page_end,
          ].map(csvCell).join(',')
        )
      }
    }
  }

  return rows.join('\n')
}

/** Çalışma alanının (silinmemiş) bütün kitapları, yedek biçiminde. */
export async function loadBookExport(db: SupabaseClient, workspaceId: string): Promise<ExportBook[]> {
  const { data, error } = await db.from('books').select(BOOK_EXPORT_SELECT).eq('workspace_id', workspaceId).order('title').limit(1000)
  if (error) throw new Error('Yedek alınamadı.')
  return (data ?? []) as unknown as ExportBook[]
}
