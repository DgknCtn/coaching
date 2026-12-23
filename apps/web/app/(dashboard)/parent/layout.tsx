import type { Metadata } from 'next'
import { Suspense } from 'react'
import { InstallHint } from '@/components/shared/install-hint'
import { ParentHeader } from './parent-header'
import { PageSlot } from '@/components/shared/page-slot'
import { getParentContext } from '@/lib/workspace'

/**
 * PANELLER ARAMA MOTORUNA KAPALI.
 *
 * Bu sayfalar oturum arkasında ve URL'leri öğrenci id'si taşıyor;
 * dizine girmeleri ne mümkün ne de istenir. robots.txt taramayı
 * engelliyor, bu etiket ise dış bir bağlantıdan keşfedilen adresin
 * dizine EKLENMESİNİ engelliyor — ikisi farklı şeydir ve ikisi de
 * gerekli.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
}


export default async function ParentLayout({ children }: { children: React.ReactNode }) {
  const { profile, linkedStudents, panels, workspaceId } = await getParentContext()


  return (
    <div className="flex min-h-screen flex-col">
      <Suspense fallback={<div className="h-[57px] border-b bg-sidebar" />}>
        <ParentHeader
          userName={profile.full_name}
          students={linkedStudents.map((l) => ({ id: l.students.id, name: l.students.full_name }))}
          workspaces={panels.map((p) => ({ id: p.workspaceId, name: p.name, panel: p.panel }))}
          activeWorkspaceId={workspaceId}
        />
      </Suspense>
      <main className="flex-1 [&_.rounded-lg.border.bg-card]:rounded-[20px]">
        <InstallHint />
        <PageSlot>{children}</PageSlot>
      </main>
    </div>
  )
}
