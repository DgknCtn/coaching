import Image from 'next/image'
import { mascotAsset, type MascotPose } from '@iz/shared/mascot'
import { cn } from '@/lib/utils'

/** Çizimlerin kendi ölçüsü (public/brand/mascot-*.webp). */
const WIDTH = { wave: 755, hold: 686, cheer: 653 } as const
const HEIGHT = 640

/**
 * Sincap: karşılama, boş ekran ve başarı anında (web-ux-plan §8). Tablo ve
 * listelerde kullanılmaz. Süstür; anlamı yanındaki cümle taşır.
 */
export function Mascot({ pose, height, className, priority }: { pose: MascotPose; height: number; className?: string; priority?: boolean }) {
  const asset = mascotAsset(pose)
  return (
    <Image
      src={`/brand/mascot-${asset}.webp`}
      alt=""
      width={Math.round((WIDTH[asset] / HEIGHT) * height)}
      height={height}
      priority={priority}
      className={cn('shrink-0 select-none', className)}
    />
  )
}
