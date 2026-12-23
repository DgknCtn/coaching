import { isStreakMilestone, type Streak } from './streak'

// GÜN BİTTİ (docs/mobil-ux-plan.md §6.2): o an ne yazılır. Ne zaman bittiğine
// `week-day.ts` bakar. Metin yalnız doğru veriyle kurulur; bilinmeyen şey
// söylenmez.

export function dayDoneText(works: number, streak: Streak | null): { title: string; message: string } {
  const days = streak?.current ?? 0
  if (isStreakMilestone(days)) {
    return { title: `${days} günlük iz`, message: works === 1 ? 'Bugünün çalışması bitti.' : `Bugünün ${works} çalışması da bitti.` }
  }
  const trail = days > 1 ? ` ${days} günlük izin sürüyor.` : days === 1 ? ' İzin bugün başladı.' : ''
  return { title: 'Bugünün işi bitti', message: `${works} çalışma tamam.${trail}` }
}
