import type { SupabaseClient } from '@supabase/supabase-js'

// DENETİM KAYDI (051).
//
// NEDEN VAR: "bu ödevi kim sildi?", "bu daveti kim iptal etti?" sorularının
// cevabı yoktu. `created_by_profile_id` yalnız altı tabloda vardı,
// `updated_by` hiçbirinde yoktu, soft-delete de yoktu — silinen kayıt
// hiçbir iz bırakmadan gidiyordu.
//
// NE KAYDEDİLİR: geri alınamaz ya da bir başkasının verisini etkileyen
// eylemler. Okuma kaydedilmez, taslak kaydı kaydedilmez — her tıklamayı
// yazmak, tabloyu okunamaz ve pahalı yapardı. Denetim kaydı bir günlük
// değil, sorumluluk zinciridir.
//
// ASLA PATLAMAZ: RPC'nin kendisi hatayı yutuyor (051) ve burada da hata
// yakalanıyor. Denetim satırı yazılamadı diye ödev onayı geri alınmamalı;
// kullanıcı için çok daha kötü bir arıza olur.

/** Kaydedilen eylemler. Serbest metin değil, sabit liste. */
export type AuditAction =
  | 'homework.publish'
  | 'homework.approve'
  | 'homework.reject'
  | 'homework.revert'
  // R7-06.01 — aktif yükten çıkarma ve geri alma. Kayıt AUDIT'TE
  // TUTULMAK ZORUNDA: işlem öğrencinin borcunu değiştiriyor ve
  // "bu ödev neden düştü?" sorusunun yanıtı başka hiçbir yerde yok
  // (satır silinmediği için de kendi kendini anlatmıyor).
  | 'homework.release_from_active_load'
  | 'homework.restore_to_active_load'
  | 'student.archive'
  // M1.0-01 §1.1: arşivden dönüş ve test öğrencisinin kalıcı silinmesi.
  // Silmede öğrenci adı detail'a yazılır — satır gittikten sonra izin
  // tek kaynağı budur.
  | 'student.restore'
  | 'student.purge'
  // M1.0-01 §1.2–1.3: öğrenciye atanmış kaynağın temizliği.
  | 'assignment.delete'
  | 'assignment.archive'
  | 'assignment.unarchive'
  | 'assignment.scope_change'
  // M1.0-01 §4: Yayınlanan Ödevler sağ paneli — kalem bazlı işlemler.
  | 'homework.approve_items'
  | 'homework.complete_manually'
  | 'homework.release_items'
  | 'homework.carry_items'
  // Son işlemi geri al (206)
  | 'action.undo'
  | 'weekly_flow.transition'
  | 'homework_plan.due_change'
  | 'homework_plan.rename'
  | 'homework_plan.close'
  | 'calendar.connect'
  | 'calendar.disconnect'
  | 'calendar.match'
  // 137: test öğrencisinin finans kayıtlarının toptan silinmesi (SQL'de yazılır).
  | 'finance.purge_student'
  | 'book.archive'
  // R7 §7.3: hiç atanmamış havuz kaydının kalıcı silinmesi. Atanmış
  // kaynak silinemez, arşivlenir — bu yüzden iki ayrı eylem.
  | 'book.delete'
  | 'book.section_delete'
  | 'book.subsection_delete'
  | 'invite.create'
  | 'invite.revoke'
  | 'target.set'
  | 'target.clear'
  | 'curriculum.flow_save'
  // Ders & Görüşmeler (R7-04). Hizmet düzeni ve gerçekleşen oturum,
  // veli tarafındaki hizmet kaydının ve finans tahakkukunun kaynağı;
  // "bu ders neden yapılmadı sayıldı" sorusunun izi burada kalır.
  | 'service.create'
  | 'service.status'
  | 'service.update'
  | 'payment.notice'
  | 'session.outcome'
  | 'session.reschedule'
  | 'session.makeup'
  // M1.0-02: hizmet kartı üç nokta menüsü ve elle eklenen oturum.
  | 'service.delete'
  | 'service.duplicate'
  | 'service.main_contact'
  | 'session.create'
  // Haftalık Akış (R7/05). Haftanın açılışı, kapanışı ve resmi son
  // teslimin değişmesi izlenebilir olmalı: kapanış anında çekilen
  // "zamanında teslim" fotoğrafı bir daha değişmiyor, dolayısıyla o
  // fotoğrafı hangi kararın ürettiği sonradan sorulabilir.
  | 'flow.open'
  | 'flow.close'
  | 'flow.due_change'
  | 'workspace.switch'
  | 'book.outline_import'
  | 'book.import'
  // Kütüphane (069).
  | 'book.library_copy'
  | 'book.library_submit'
  | 'book.library_approve'
  | 'book.library_reject'
  | 'book.library_import'
  // Faturalama (056). Para hareketi denetim kaydının asıl sebebidir:
  // "bu abonelik ne zaman, hangi planla açıldı" sorusunun cevabı burada.
  | 'billing.checkout_started'
  | 'billing.order_created'
  | 'billing.order_paid'
  | 'billing.subscription_cancelled'

/**
 * Eylemlerin Türkçe karşılıkları — yönetim panelindeki aktivite akışı
 * için.
 *
 * SQL TARAFINDA DA YAZILAN EYLEMLER VAR (billing.*, data.*); bunlar
 * AuditAction birleşiminde görünmüyor ama audit_events'te bulunuyor.
 * Bu yüzden anahtar tipi AuditAction değil string — akış, bilmediği bir
 * eylemi ham hâliyle basmak yerine `auditActionLabel` üzerinden geçirir.
 */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  'homework.publish': 'Ödev verdi',
  'homework.approve': 'Ödev onayladı',
  'homework.reject': 'Ödev reddetti',
  'homework.revert': 'Ödev onayını geri aldı',
  'homework.release_from_active_load': 'Ödevi aktif yükten çıkardı',
  'homework.restore_to_active_load': 'Ödevi yeniden aktifleştirdi',
  'student.archive': 'Öğrenci arşivledi',
  'student.restore': 'Öğrenciyi arşivden geri aldı',
  'student.purge': 'Öğrenciyi kalıcı sildi',
  'assignment.delete': 'Kullanılmamış kaynağı sildi',
  'assignment.archive': 'Kaynağı öğrenciden kaldırdı (arşiv)',
  'assignment.unarchive': 'Kaynağı arşivden geri aldı',
  'assignment.scope_change': 'Kaynağın ders/kapsamını değiştirdi',
  'homework.approve_items': 'Seçili çalışmaları onayladı',
  'homework.complete_manually': 'Çalışmaları tamamlandı işaretledi',
  'homework.release_items': 'Çalışmaları aktif yükten çıkardı',
  'homework.carry_items': 'Açık çalışmaları haftaya devretti',
  'action.undo': 'Son işlemini geri aldı',
  'weekly_flow.transition': 'Haftayı kapatıp yeni haftayı açtı',
  'homework_plan.due_change': 'Ödev planının teslimini değiştirdi',
  'homework_plan.rename': 'Ödev planının açıklamasını değiştirdi',
  'homework_plan.close': 'Ödev planını kapattı',
  'calendar.connect': 'Google Takvimi bağladı',
  'calendar.disconnect': 'Google Takvim bağlantısını kopardı',
  'calendar.match': 'Takvim etkinliğini öğrenciyle eşledi',
  'finance.purge_student': 'Öğrencinin finans kayıtlarını temizledi',
  'book.archive': 'Kitap arşivledi',
  'book.delete': 'Kitap sildi (atanmamış kayıt)',
  'book.section_delete': 'Kitap bölümü sildi',
  'book.subsection_delete': 'Kitap alt bölümü sildi',
  'book.outline_import': 'Kitap içindekiler aktardı',
  'book.import': 'Yedekten kitap aktardı',
  'book.library_copy': 'Kütüphaneden kitap ekledi',
  'book.library_submit': 'Kitabı kütüphaneye önerdi',
  'book.library_approve': 'Kütüphane önerisini onayladı',
  'book.library_reject': 'Kütüphane önerisini reddetti',
  'book.library_import': 'Kütüphaneye yedekten kitap aktardı',
  'invite.create': 'Davet oluşturdu',
  'invite.revoke': 'Daveti iptal etti',
  'target.set': 'Hedef belirledi',
  'target.clear': 'Hedefi kaldırdı',
  'curriculum.flow_save': 'Müfredat akışını kaydetti',
  'service.create': 'Hizmet tanımladı',
  'service.status': 'Hizmet durumunu değiştirdi',
  'service.update': 'Hizmet düzenini değiştirdi',
  'payment.notice': 'Veli ödeme bildirimini sonuçlandırdı',
  'session.outcome': 'Görüşme durumunu işaretledi',
  'session.reschedule': 'Görüşmenin planını değiştirdi',
  'session.makeup': 'Telafi oluşturdu',
  'service.delete': 'Kullanılmamış hizmeti sildi',
  'service.duplicate': 'Hizmeti çoğalttı',
  'service.main_contact': 'Ana temas hizmetini seçti',
  'session.create': 'Oturum ekledi',
  'flow.open': 'Haftalık akış açtı',
  'flow.close': 'Haftalık akışı kapattı',
  'flow.due_change': 'Haftanın son teslimini değiştirdi',
  'workspace.switch': 'Çalışma alanı değiştirdi',
  'billing.checkout_started': 'Ödeme başlattı',
  'billing.order_created': 'Sipariş oluşturdu',
  'billing.order_paid': 'Ödeme tamamlandı',
  'billing.payment_failed': 'Ödeme başarısız oldu',
  'billing.trial_started': 'Deneme başladı',
  'billing.subscription_cancelled': 'Planı iptal etti',
  'data.deletion_request': 'Veri silme talebi açtı',
  'data.deletion_cancel': 'Veri silme talebini geri aldı',
}

/** Bilinmeyen eylemde ham anahtarı döner — akış boş satır göstermez. */
export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABEL[action] ?? action
}

export interface AuditInput {
  workspaceId: string
  action: AuditAction
  entityType?: string
  entityId?: string | null
  /**
   * Serbest bağlam. KİŞİSEL VERİ KOYULMAZ — bu tablo uzun ömürlü ve
   * silme taleplerinde temizlenmesi gereken bir yer olmamalı. Sayılar,
   * tarihler ve id'ler yeterli.
   */
  detail?: Record<string, unknown>
}

export async function logAudit(
  supabase: SupabaseClient,
  { workspaceId, action, entityType, entityId, detail }: AuditInput
): Promise<void> {
  try {
    await supabase.rpc('log_audit_event', {
      p_workspace_id: workspaceId,
      p_action: action,
      p_entity_type: entityType ?? null,
      p_entity_id: entityId ?? null,
      p_detail: detail ?? {},
    })
  } catch (error) {
    // Sessizce yutulmaz, ama akışı da durdurmaz.
    console.error(
      '[audit] olay kaydedilemedi:',
      JSON.stringify({ action, message: (error as Error)?.message })
    )
  }
}
