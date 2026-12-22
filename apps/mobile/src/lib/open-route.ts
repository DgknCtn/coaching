import { router, type Href } from 'expo-router'

import { TABS, type Panel } from '@/features/panel-routes'

/**
 * Bildirimin ya da gelen kutusunun yolunu açar. Sekme kökü (ör. /onaylar)
 * açık ayrıntıların üstüne eklenmez: `push` ikinci bir sekme çubuğu açardı;
 * yığın kapatılır ve o sekmeye geçilir. Ayrıntı (ör. /hata-tekrar) yığına
 * eklenir, geri düğmesi bulunulan yere döner.
 */
export function openRoute(route: string, panel: Panel): void {
  const name = route.split(/[?#]/)[0].slice(1)
  if (TABS[panel].some(t => t.name === name)) router.dismissTo(route as Href)
  else router.navigate(route as Href)
}
