// Yönetim ekranlarındaki plan/durum adları (web /admin ile aynı).
export const PLAN_LABEL: Record<string, string> = { trial: 'Deneme', licensed: 'Lisanslı', institution: 'Kurumsal' }
export const STATUS_LABEL: Record<string, string> = { active: 'Aktif', suspended: 'Askıda', archived: 'Arşivlendi' }
export const ROLE_LABEL: Record<string, string> = { owner: 'Sahip', teacher: 'Öğretmen' }
export const ORDER_LABEL: Record<string, string> = { paid: 'Ödendi', failed: 'Başarısız', cancelled: 'İptal edildi' }
export const label = (map: Record<string, string>, v: string | null | undefined) => (v ? (map[v] ?? v) : '—')
