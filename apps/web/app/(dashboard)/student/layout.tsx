import type { Metadata } from 'next'
import { InstallHint } from '@/components/shared/install-hint'
import { AppSidebar } from '@/components/shared/app-sidebar'
import { PageSlot } from '@/components/shared/page-slot'
import { getSidebarCollapsed } from '@/lib/sidebar-prefs'
import { FocusBar } from './focus-bar'
import { getStudentContext } from '@/lib/workspace'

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


export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const { student, panels, workspaceId } = await getStudentContext()
  const collapsed = await getSidebarCollapsed()

  return (
    <div className="flex min-h-screen">
      <AppSidebar
        title={student.full_name}
        role="student"
        roleLabel="Öğrenci"
        userName={student.full_name}
        // B18: birden fazla kurum/panel varsa seçici; yoksa hiç çizilmez.
        workspaces={panels.map((p) => ({ id: p.workspaceId, name: p.name, panel: p.panel }))}
        activeWorkspaceId={workspaceId}
        defaultCollapsed={collapsed}
      />
      <main className="flex-1 overflow-auto bg-canvas-warm [&_.rounded-lg.border.bg-card]:rounded-[20px] dark:bg-background pt-14 md:pt-0">
        <InstallHint />
        <PageSlot>{children}</PageSlot>
        <FocusBar studentId={student.id} />
      </main>
    </div>
  )
}
