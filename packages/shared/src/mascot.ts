// SİNCAP (mobil-ux-plan §3, §4.3): karşılama, boş ekran ve başarı anında
// görünür; tablo ve listelerde görünmez. Çizimi henüz gelmemiş poz "hold"a
// düşer (K-U2): yeni çizim gelince yalnız ASSETS değişir.

export const MASCOT_POSES = ['wave', 'hold', 'cheer', 'sleep', 'search', 'point'] as const
export type MascotPose = (typeof MASCOT_POSES)[number]
export type MascotAsset = 'wave' | 'hold' | 'cheer'

const ASSETS: Partial<Record<MascotPose, MascotAsset>> = { wave: 'wave', hold: 'hold', cheer: 'cheer' }

export function mascotAsset(pose: MascotPose): MascotAsset {
  return ASSETS[pose] ?? 'hold'
}
