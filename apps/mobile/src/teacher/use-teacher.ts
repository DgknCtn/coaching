import { useAuth } from '@/auth/session'

// ÖĞRETMEN BAĞLAMI — aktif çalışma alanı ve profil (web getTeacherContext'in
// mobil karşılığı). Çalışma alanı sunucudan gelen üyelikle çözülmüştür;
// veriyi RLS korur.
export function useTeacher(): { workspaceId: string; profileId: string; role: 'owner' | 'teacher'; fullName: string | null } | null {
  const { state } = useAuth()
  if (state.status !== 'signedIn' || state.access.kind !== 'ok' || state.access.area !== 'teacher') return null
  return {
    workspaceId: state.access.workspaceId,
    profileId: state.profile.id,
    // Sahip ve öğretmen aynı alanda birlikteyse sahip yetkisi geçerli.
    role: state.access.roles.includes('owner') ? 'owner' : 'teacher',
    fullName: state.profile.fullName,
  }
}
