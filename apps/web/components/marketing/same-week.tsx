import { Check, Circle } from 'lucide-react'
import { NAME, PARENT_TRAIL, PARENT_WEEK, studentWeek, TODAY } from '@iz/shared/demo-week'
import { parentWeekLines } from '@iz/shared/parent-week'
import { WeekTrail } from '@/components/shared/week-trail'
import { STATUS_LABEL } from '@/lib/student-status'

// ÜÇ KİŞİ, AYNI HAFTA (web-ux-plan §3): bir öğrencinin haftası üç ekranda.
// Cümle ve iz ürünün kendi hesabından gelir; vitrin üründen ayrışamaz.

const card = 'flex flex-col rounded-[20px] border bg-card p-5'

export function SameWeek() {
  return (
    <section className="bg-canvas-warm px-6 py-16 md:py-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="max-w-xl text-2xl font-semibold tracking-tight text-balance sm:text-3xl">Üç kişi, aynı hafta.</h2>
        <p className="mt-3 max-w-xl leading-relaxed text-muted-foreground">Elif&apos;in haftası üç ekranda. Kimse kimseye “ne durumda?” diye sormaz.</p>
        <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <article className={card}>
            <h3 className="font-semibold">Siz: kim nerede?</h3>
            <ul className="mt-3 divide-y text-sm">
              {[
                ['Mert T.', '3 gündür teslim yok', 'text-destructive-foreground'],
                ['Asya Y.', STATUS_LABEL.takip_et, 'text-warning-foreground'],
                ['Elif K.', STATUS_LABEL.yolunda, 'text-success-foreground'],
              ].map(([name, state, tone]) => (
                <li key={name} className="flex items-center justify-between gap-3 py-3">
                  <span className="font-medium">{name}</span>
                  <span className={tone}>{state}</span>
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-3 text-sm text-muted-foreground">İlgi bekleyen en üstte durur.</p>
          </article>
          <article className={card}>
            <h3 className="font-semibold">Elif: bugün ne yapacağım?</h3>
            <ul className="mt-3 divide-y text-sm">
              {[
                ['Problemler', 'sayfa 42–48', true],
                ['Paragraf', '20 soru', false],
              ].map(([book, unit, done]) => (
                <li key={String(book)} className="flex items-center justify-between gap-3 py-3">
                  <span>
                    <span className="font-medium">{book}</span> <span className="text-muted-foreground">· {unit}</span>
                  </span>
                  {done ? <Check aria-label="Bitti" className="size-5 text-success" /> : <Circle aria-label="Bekliyor" className="size-5 text-muted-foreground" />}
                </li>
              ))}
            </ul>
            <WeekTrail days={studentWeek(1)} today={TODAY} className="mt-auto pt-3" />
          </article>
          <article className={card}>
            <h3 className="font-semibold">Velisi: nasıl gidiyor?</h3>
            <p className="mt-3 text-lg font-semibold leading-snug">{parentWeekLines(NAME, PARENT_WEEK).line}</p>
            <WeekTrail days={PARENT_TRAIL} today={TODAY} className="mt-auto pt-3" />
          </article>
        </div>
      </div>
    </section>
  )
}
