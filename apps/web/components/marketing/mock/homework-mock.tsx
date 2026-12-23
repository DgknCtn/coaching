'use client'

// İstemci bileşeni: STATE_STYLE istemci dosyasından gelir, sunucuda boş okunur.
import { Plus, Send } from 'lucide-react'
import { testStateLabel } from '@/lib/homework-status'
import { cn } from '@/lib/utils'
import { BookMapGrid, STATE_ICON, STATE_STYLE } from '@/components/shared/book-map-grid'
import { DEMO_BASKET, demoBook } from '../demo/tour-fixtures'
import { BrowserWindow } from './browser-window'

// ÖDEV VERME — gerçek Kitap Haritası (BookMapGrid, salt okunur) + sayfa
// aralığı satırı + haftalık plan sepeti. Renkler ve durum etiketleri
// uygulamanın kendisinden; örnek kitap tour-fixtures.ts'te.

export function HomeworkMock() {
  const book = demoBook()
  // En çok durum rengi görünen bölüm.
  const section = [...book.sections].sort((a, b) => new Set(b.tests.map(t => t.state)).size - new Set(a.tests.map(t => t.state)).size)[0]
  return (
    <BrowserWindow
      title="Ödev Ver · TYT Matematik Soru Bankası"
      label="Ödev verme ekranı: kitap haritasında testlerin durumu renklerle, sayfa aralığıyla ödeve ekleme ve haftalık plan sepeti"
    >
      <div className="grid gap-3 p-3 @2xl:grid-cols-[minmax(0,1fr)_13rem]">
        <div className="min-w-0 space-y-3">
          <div className="hidden max-h-[300px] overflow-hidden @lg:block">
            <BookMapGrid book={book} readOnly />
          </div>
          {/* Dar ekranda tek bölüm (web-ux-plan §5): tablo kesilmesin. */}
          <div className="rounded-lg border p-3 @lg:hidden">
            <p className="font-medium">{section.title}</p>
            <ul className="mt-2 grid grid-cols-3 gap-2">
              {section.tests.map((t, i) => {
                const Icon = STATE_ICON[t.state]
                return (
                  <li key={t.id} className={cn('flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 text-center text-xs', STATE_STYLE[t.state])}>
                    <span className="flex items-center gap-1 font-medium">
                      {Icon && <Icon aria-hidden className="size-3.5" />}
                      Test {i + 1}
                    </span>
                    {testStateLabel(t.state)}
                  </li>
                )
              })}
            </ul>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
            <span className="text-muted-foreground">Sayfalar</span>
            <span className="rounded-md border bg-background px-2 py-1 font-mono tabular-nums">2-10</span>
            <span className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 font-medium text-primary-foreground">
              <Plus className="size-3" />
              Ödeve ekle
            </span>
            <span className="text-muted-foreground">→ 9 sayfa ödeve eklendi</span>
          </div>
        </div>
        <div className="hidden space-y-2 rounded-lg border p-3 text-xs @2xl:block">
          <p className="font-medium">Haftalık Çalışma Planı</p>
          <p className="text-xs text-muted-foreground">Son teslim: sıradaki ders</p>
          <ul className="space-y-1.5 pt-1">
            {DEMO_BASKET.map(item => (
              <li key={item.unit} className="rounded-md border bg-background px-2 py-1.5">
                <p className="truncate text-xs font-medium text-primary">{item.book}</p>
                <p className="truncate text-xs text-muted-foreground">{item.unit}</p>
              </li>
            ))}
          </ul>
          <span className="mt-1 inline-flex w-full items-center justify-center gap-1 rounded-md bg-primary px-2 py-1.5 text-xs font-medium text-primary-foreground">
            <Send className="size-3" />
            Planı yayımla
          </span>
        </div>
      </div>
    </BrowserWindow>
  )
}
