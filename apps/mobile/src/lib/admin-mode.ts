import { useSyncExternalStore } from 'react'

// YÖNETİCİ MODU (P8). Hem öğretmen hem platform yöneticisi olan hesap
// açılışta öğretmen panelinde başlar; yönetici paneline "Daha → Yönetici
// paneli" ile AÇIKÇA geçer. İki bölüm aynı anda açık olsaydı yönlendirici
// girişte hangisine gideceğini kendisi seçerdi (simülatörde görüldü).
// Yalnız yönetici olan hesap (çalışma alanı yok) doğrudan yönetici
// panelindedir. Durum yalnız bellekte: uygulama yeniden açılınca öğretmen
// panelinden başlanır.

let on = false
const listeners = new Set<() => void>()

export const adminMode = {
  enter() {
    on = true
    listeners.forEach(l => l())
  },
  exit() {
    on = false
    listeners.forEach(l => l())
  },
  get: () => on,
}

export function useAdminMode(): boolean {
  return useSyncExternalStore(
    cb => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => on
  )
}

/**
 * Yönetici paneli açık mı: yalnız yöneticiyse (panel yok) her zaman;
 * öğretmen/öğrenci/veli paneli de varsa yalnız yönetici moduna geçilince.
 */
export function adminPanelOpen(isAdmin: boolean, area: string | null, modeOn: boolean): boolean {
  return isAdmin && (!area || modeOn)
}
