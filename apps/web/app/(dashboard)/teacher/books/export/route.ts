// Kitap havuzu yedeği (R4 §8).
//
// 100-120 kitaplık havuz bir kez emek verilerek kurulacağı için kayıtların
// kaybolmaması kritik kabul edilir. Bu uç nokta kitaplar + bölümler +
// testleri Supabase dışına indirilebilir tek bir dosyaya çıkarır.
// İçe aktarma bilinçli olarak kapsam dışı: önce güvenli export yeterlidir.

import { NextRequest, NextResponse } from 'next/server'
import { getTeacherContext } from '@/lib/workspace'
import { BOOK_EXPORT_SELECT, toCsv, type ExportBook } from '@iz/shared/book-export'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  // getTeacherContext yetkisiz kullanıcıyı zaten yönlendiriyor; export
  // yalnızca kendi çalışma alanının verisini döner.
  const { supabase, workspaceId } = await getTeacherContext()

  const format = request.nextUrl.searchParams.get('format') === 'csv' ? 'csv' : 'json'

  let query = supabase
    .from('books')
    .select(BOOK_EXPORT_SELECT)
    .eq('workspace_id', workspaceId)
    .order('title')
    .limit(1000)

  // EK-05: tüm kataloğu taşımak zorunlu değil. `?ids=` (tek/seçili kitap)
  // ya da havuz ekranının filtreleri (aynı searchParams anahtarları) ile
  // yalnız gereken kitaplar dışa aktarılır; dosya küçük kalır.
  const sp = request.nextUrl.searchParams
  const ids = (sp.get('ids') ?? '')
    .split(',')
    .map(x => x.trim())
    .filter(x => /^[0-9a-f-]{36}$/i.test(x))
    .slice(0, 200)
  if (ids.length > 0) query = query.in('id', ids)
  const q = sp.get('q')?.replace(/[%,()]/g, ' ').trim()
  if (q) query = query.or(`title.ilike.%${q}%,publisher.ilike.%${q}%`)
  for (const [param, column] of [
    ['subject', 'subject'],
    ['level', 'level_exam'],
    ['publisher', 'publisher'],
    ['tracking', 'tracking_mode'],
    ['program', 'curriculum_program'],
    ['type', 'resource_type'],
  ] as const) {
    const v = sp.get(param)
    if (v) query = query.eq(column, v)
  }
  const year = sp.get('year')
  if (year && /^\d{4}$/.test(year)) query = query.eq('edition_year', Number(year))

  const { data, error } = await query

  if (error) {
    return NextResponse.json({ error: 'Yedek alınamadı.' }, { status: 500 })
  }

  const books = (data ?? []) as unknown as ExportBook[]
  const stamp = new Date().toISOString().slice(0, 10)

  if (format === 'csv') {
    // BOM: Excel'in UTF-8 Türkçe karakterleri doğru açması için.
    return new NextResponse('﻿' + toCsv(books), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="kitap-havuzu-${stamp}.csv"`,
      },
    })
  }

  return new NextResponse(
    JSON.stringify({ exported_at: new Date().toISOString(), book_count: books.length, books }, null, 2),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="kitap-havuzu-${stamp}.json"`,
      },
    }
  )
}
