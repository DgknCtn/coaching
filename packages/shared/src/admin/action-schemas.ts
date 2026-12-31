import { z } from 'zod'

// YÖNETİM İŞLEMİ ŞEMALARI (128) — web /admin ve mobil yönetici paneli.
// Sınırlar veritabanındakilerle AYNI; asıl denetim RPC'de. Bu katman
// yanlış girdiyi ağa çıkmadan yakalar, alan düzeyinde Türkçe mesaj verir.

export const reason = z
  .string()
  .trim()
  .min(10, 'Gerekçe en az 10 karakter olmalı.')
  .max(500, 'Gerekçe en fazla 500 karakter olabilir.')

export const uuid = z.uuid('Geçersiz kayıt.')

export const extendTrialSchema = z.object({
  workspaceId: uuid,
  days: z.coerce.number().int().min(1, 'En az 1 gün.').max(30, 'En fazla 30 gün.'),
  reason,
})

export const setStatusSchema = z.object({
  workspaceId: uuid,
  status: z.enum(['active', 'suspended']),
  reason,
})

export const grantLicenseSchema = z.object({
  workspaceId: uuid,
  studentCount: z.coerce.number().int().min(1, 'En az 1 öğrenci.').max(1000, 'En fazla 1000 öğrenci.'),
  months: z.coerce.number().int().min(1, 'En az 1 ay.').max(24, 'En fazla 24 ay.'),
  reason,
})

export const studentLimitSchema = z.object({
  workspaceId: uuid,
  limit: z.coerce.number().int().min(1, 'En az 1.').max(10000, 'En fazla 10000.'),
  reason,
})

export const resolveOrderSchema = z.object({
  orderId: uuid,
  outcome: z.enum(['paid', 'failed']),
  reason,
})


/** Yönetim kaydındaki eylem anahtarlarının okunur adı. */
export const ADMIN_ACTION_LABEL: Record<string, string> = {
  'workspace.extend_trial': 'Deneme uzatıldı',
  'workspace.suspend': 'Askıya alındı',
  'workspace.reactivate': 'Yeniden açıldı',
  'workspace.student_limit': 'Öğrenci limiti değişti',
  'license.grant': 'Lisans verildi',
  'order.mark_paid': 'Sipariş ödendi sayıldı',
  'order.mark_failed': 'Sipariş başarısız sayıldı',
  // 129:
  'partner.update': 'Partner güncellendi',
  'partner.commissions_paid': 'Partner hakedişi ödendi',
  'library.approve': 'Kütüphane önerisi onaylandı',
  'library.reject': 'Kütüphane önerisi reddedildi',
  // 154:
  'library.bulk_publish': 'Koç havuzundan kütüphaneye yayınlandı',
  // 136:
  'workspace.delete': 'Çalışma alanı kalıcı silindi',
  'partner.delete': 'Partner silindi',
  'user.delete': 'Kullanıcı silindi',
  // 149:
  'blog.publish': 'Blog yazısı yayınlandı',
  'blog.unpublish': 'Blog yazısı geri çekildi',
  'blog.delete': 'Blog yazısı silindi',
  // 180, 185, 186:
  'partner.discount': 'Partner indirim oranı değişti',
  'pricing.update': 'Fiyatlar güncellendi',
  'curriculum.save': 'Resmî müfredat güncellendi',
  'exam_distribution.import': 'Sınav konu dağılımları güncellendi',
}

export function adminActionLabel(action: string): string {
  return ADMIN_ACTION_LABEL[action] ?? action
}
