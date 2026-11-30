import type { SupabaseClient } from '@supabase/supabase-js'
import { deriveBatchState, isOpenBatch } from '../homework-status'
import { CONTACT_KIND_LABEL, contactKindOf, type ServiceLike } from '../service-structure'
import { listResult, singleResult } from '../data-result'
import type { MistakeReason } from '../mistakes/reasons'

// VELİNİN ÖĞRENCİ ÖZETİ — web (/parent) ve mobil (Özet, Ödemeler) için TEK
// yükleyici (docs/mobile-plan.md §3.2). Her bölüm kendi sonucunu taşır
// ({ ok, data }): bir sorgu düşerse yalnız o bölüm "alınamadı" der, sayfa
// boş veri gibi okumaz. Veri yalnız görüntülemedir; RLS veliye yalnız bağlı
// olduğu öğrenciyi okutur.

/** Supabase iç içe select'i tek kayıt için de dizi tipinde çözebiliyor. */
type Nested<T> = T | T[] | null
function one<T>(value: Nested<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

/** Veli Hata Defteri özeti (parent_mistake_summary RPC). */
export interface ParentNotebookSummary {
  questions_7d: number
  net_7d: number
  active_days_7d: number
  reviews_7d: number
  in_review: number
  learned: number
  top_reason: MistakeReason | null
}

export async function loadParentStudent(
  db: SupabaseClient,
  ctx: { workspaceId: string; studentId: string; monthStart: string }
) {

  // YANITLAR BÜTÜN OLARAK ALINIYOR, `{ data }` DİYE AYRIŞTIRILMIYOR
  // (PRD · B01).
  //
  // Eskiden her sorgunun yalnız `data`sı alınıyor, `error` hiç
  // okunmuyordu. Hata sessizce null'a, null da `?? []` ile boş
  // diziye dönüşüyordu. Ölçülen sonucu: ödev sorgusu düştüğünde
  // gecikme sayısı 0 çıkıyor ve veliye "Her şey yolunda"
  // gösteriliyordu. Aşağıda her yanıt `listResult`/`singleResult`
  // ile hata ve başarı olarak ayrılıyor.
  const [
    bookProgressRes,
    batchesRes,
    allBatchesRes,
    weeklyRes,
    teacherRes,
    sessionsRes,
    servicesRes,
    countersRes,
    noticeRes,
    paymentRes,
    notebookRes,
  ] = await Promise.all([
    db
      .from('student_book_progress_view')
      .select('*')
      .eq('student_id', ctx.studentId)
      .eq('workspace_id', ctx.workspaceId),
    db
      .from('homework_batches')
      .select(
        `id, title, description, due_date, status,
         homework_items(
           id, status, rejected_at, book_id, section_id,
           books(title, tracking_mode),
           book_sections(title),
           book_tests(order_index)
         )`
      )
      .eq('student_id', ctx.studentId)
      .eq('workspace_id', ctx.workspaceId)
      .eq('status', 'active')
      .order('due_date', { ascending: false })
      .limit(10),
    // DURUM KARARI LİSTEDEN AYRI (068 · rapor bulgusu 5).
    //
    // Yukarıdaki liste en yeni 10 grubu getiriyor; dolayısıyla ilk
    // 10'un dışında kalanlar EN ESKİ, yani gecikme riski en yüksek
    // gruplar. "Her şey yolunda" kararı o listeden türetildiğinde,
    // aylardır açık duran bir ödev velinin ekranına hiç yansımadan
    // olumlu bir mesaj gösterilebiliyordu.
    //
    // Bu sorgu SINIRSIZ ama hafif: yalnız tarih ve kalem durumları.
    // Sınır listede kalır, karara sızmaz.
    db
      .from('homework_batches')
      .select('id, due_date, homework_items(status, rejected_at)')
      .eq('student_id', ctx.studentId)
      .eq('workspace_id', ctx.workspaceId)
      .eq('status', 'active'),
    db
      .from('student_weekly_homework_summary_view')
      .select('*')
      .eq('student_id', ctx.studentId)
      .eq('workspace_id', ctx.workspaceId)
      .maybeSingle(),
    // Gecikme uyarısında "kime yazayım?" sorusunu yanıtlamak için.
    // profiles RLS'i veliye kapalıysa isim null döner ve uyarı genel
    // metne düşer — ekran bozulmaz.
    db
      .from('students')
      .select('profiles:primary_teacher_profile_id(full_name)')
      .eq('id', ctx.studentId)
      .maybeSingle(),
    // BU AYIN HİZMETLERİ (R7-04 §8: "Veli, içinde bulunulan ay kaç
    // hizmet planlandığını ve kaçının yapıldığını TARİH/SAAT ile
    // görür").
    //
    // Erişim 074'ün `service_sessions_read_self` politikasından
    // geliyor; veli için yeni bir kapı açılmadı.
    //
    // 082'nin ay atfı burada da geçerli: telafi asıl ayın
    // listesinde görünür. Veli ile öğretmen aynı ay için farklı
    // liste görmemeli.
    db
      .from('student_service_session_view')
      // service_id M1.0-05 için: veli özetinde "5 Ekim · Online
      // Matematik · 1 ders · ✓ Yapıldı" biçimindeki hizmet adı
      // bağlanabilsin diye (tutar yine gösterilmiyor, 066 korunur).
      .select(
        'id, planned_at, current_planned_at, actual_at, duration_minutes, status, origin_planned_at, service_id'
      )
      .eq('student_id', ctx.studentId)
      .eq('workspace_id', ctx.workspaceId)
      .eq('attributed_month', ctx.monthStart)
      .order('planned_at'),
    db
      .from('student_services')
      .select('id, kind, participation, medium')
      .eq('student_id', ctx.studentId)
      .eq('workspace_id', ctx.workspaceId),
    db
      .from('student_service_month_view')
      .select('planlanan, yapilan')
      .eq('student_id', ctx.studentId)
      .eq('workspace_id', ctx.workspaceId)
      .eq('ay', ctx.monthStart),
    // Bekleyen bildirim varsa tuş yerine "onay bekleniyor" yazar.
    db
      .from('parent_payment_notices')
      .select('id, created_at')
      .eq('student_id', ctx.studentId)
      .eq('month_start', ctx.monthStart)
      .eq('status', 'pending')
      .maybeSingle(),
    // ÖDEME DURUMU FONKSİYONDAN, TABLODAN DEĞİL. Finans tabloları
    // veliye kapalı (066); fonksiyon yalnız üç kelimeden birini
    // döndürüyor, hiçbir koşulda tutar sızdırmıyor.
    db.rpc('student_month_payment_state', {
      p_student_id: ctx.studentId,
      p_month_start: ctx.monthStart,
    }),
    // Hata defteri + soru özeti (161). Yalnız toplu sayılar; fonksiyon
    // yoksa (migration uygulanmadan) kart çizilmez, panel etkilenmez.
    db.rpc('parent_mistake_summary', { p_student_id: ctx.studentId }),
  ])

  const bookProgress = listResult(bookProgressRes, 'parent.book_progress')
  const batches = listResult(batchesRes, 'parent.recent_batches')
  const allBatches = listResult(allBatchesRes, 'parent.batch_states')
  const weekly = singleResult(weeklyRes, 'parent.weekly_summary')
  const teacher = singleResult(teacherRes, 'parent.teacher_name')
  const sessions = listResult(sessionsRes, 'parent.month_sessions')
  const services = listResult(servicesRes, 'parent.services')
  const counters = listResult(countersRes, 'parent.month_counters')
  const notice = singleResult(noticeRes, 'parent.payment_notice')
  const payment = singleResult(paymentRes, 'parent.payment_state')

  // Özet, SINIRSIZ listeden türer (yukarıdaki yorum). Gruplar
  // deriveBatchState ile tek bir duruma indirgeniyor; "onay
  // bekleyen" iş öğrencinin gecikmesi sayılmıyor.
  //
  // SORGU DÜŞTÜYSE ÖZET YOK — SIFIR DEĞİL. `null`, "gecikme sayısı
  // bilinmiyor" demek; 0 ise "gecikme yok" demek. İkisini aynı
  // değerle taşımak, bu dosyanın yanlış olumlu özet üretmesinin
  // sebebiydi.
  const batchSummary = allBatches.ok
    ? (() => {
        const states = allBatches.data.map(b =>
          deriveBatchState({
            dueDate: b.due_date as string | null,
            items: (b.homework_items ?? []) as { status: string; rejected_at: string | null }[],
          })
        )
        return {
          overdue: states.filter(st => st === 'overdue').length,
          open: states.filter(isOpenBatch).length,
          total: states.length,
        }
      })()
    : null

  // Ay sayaçları: iki sorgunun İKİSİ de gelmeli. Yalnız biri gelirse
  // "2 / 5 hizmet yapıldı" cümlesi eksik veriyle kurulmuş olurdu.
  const monthCounts =
    counters.ok && sessions.ok
      ? {
          planned: counters.data.reduce((sum, c) => sum + Number(c.planlanan ?? 0), 0),
          done: counters.data.reduce((sum, c) => sum + Number(c.yapilan ?? 0), 0),
        }
      : null

  return {
    bookProgress,
    batches,
    weekly,
    sessions,
    // M1.0-05: oturum satırında hizmet adı görünsün ("5 Ekim · Online
    // Birebir Ders · ..."). Tutar YİNE gösterilmiyor (066) — bu yalnız
    // hangi hizmetin hangi oturumu olduğunu söylüyor.
    serviceLabelByServiceId: services.ok
      ? Object.fromEntries(
          services.data.map(s => [
            s.id as string,
            `${s.medium === 'yuz_yuze' ? 'Yüz yüze' : 'Online'} ${CONTACT_KIND_LABEL[contactKindOf(s as unknown as ServiceLike)]}`,
          ])
        )
      : {},
    batchSummary,
    monthCounts,
    // Ödeme rozeti ve bildirim düğmesi için. Bu iki sorgu düşerse
    // rozet görünmez — "ödenmedi" ya da "ödendi" gibi YANLIŞ bir
    // hüküm üretilmez, yalnız bilgi eksik kalır. Hata raporlanıyor.
    hasOpenNotice: notice.ok && Boolean(notice.data),
    paymentState: payment.ok ? ((payment.data as string | null) ?? null) : null,
    notebook: notebookRes.error ? null : ((notebookRes.data as ParentNotebookSummary | null) ?? null),
    // İsim yalnız uyarı metnini kişiselleştiriyor; gelmezse metin
    // genel hâline düşer, anlamı değişmez.
    teacherName: teacher.ok
      ? (one(
          (teacher.data as { profiles: Nested<{ full_name: string }> } | null)?.profiles ?? null
        )?.full_name ?? null)
      : null,
  }
}

export type ParentStudentData = Awaited<ReturnType<typeof loadParentStudent>>
