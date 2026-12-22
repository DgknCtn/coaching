import { Stack, router } from 'expo-router'
import { act, renderRouter } from 'expo-router/testing-library'
import * as ParentLayout from '@/app/(parent)/_layout'
import * as ParentTabs from '@/app/(parent)/(parent-tabs)/_layout'
import * as StudentLayout from '@/app/(student)/_layout'
import * as StudentTabs from '@/app/(student)/(student-tabs)/_layout'
import * as TeacherLayout from '@/app/(teacher)/_layout'
import * as TeacherTabs from '@/app/(teacher)/(teacher-tabs)/_layout'
import * as AdminLayout from '@/app/yonetim/_layout'
import * as AdminTabs from '@/app/yonetim/(admin-tabs)/_layout'
import { DETAILS, TABS, type Panel } from '@/features/panel-routes'

jest.mock('@/features/biometric-lock', () => ({ biometricAvailable: async () => true }))
jest.mock('@/student/outbox-sync', () => ({ useOutboxSync: () => {} }))
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: undefined }) }))

// AYNI ADLI EKRANLAR. Yol grubu içermez: /kitaplar hem öğretmende hem velide,
// /bildirimler üç rolde de var. Yönlendirici bulunulan gruba en çok benzeyeni
// seçer; yanlışını seçerse rol koruması durdurur ve dokunuş boşa gider
// (simülatörde görüldü: öğretmende Güvenlik ve hukuki açılmıyordu). Bu yüzden
// bütün roller birlikte kurulur.
const ROLES = {
  teacher: { dir: '(teacher)', path: '', layout: TeacherLayout, tabsLayout: TeacherTabs },
  student: { dir: '(student)', path: '', layout: StudentLayout, tabsLayout: StudentTabs },
  parent: { dir: '(parent)', path: '', layout: ParentLayout, tabsLayout: ParentTabs },
  admin: { dir: 'yonetim', path: '/yonetim', layout: AdminLayout, tabsLayout: AdminTabs },
}
const roles = Object.keys(ROLES) as Panel[]
const Empty = () => null

function app(signedInAs: Panel) {
  const files: Record<string, unknown> = {
    _layout: () => (
      <Stack>
        {roles.map(r => (
          <Stack.Protected key={r} guard={r === signedInAs}>
            <Stack.Screen name={ROLES[r].dir} />
          </Stack.Protected>
        ))}
      </Stack>
    ),
  }
  // Eşitlikte listede önce gelen kazanır: girilen rol en sona konur ki sıra
  // sayesinde doğru çıkmasın.
  for (const r of [...roles].sort((a, b) => Number(a === signedInAs) - Number(b === signedInAs))) {
    const { dir, layout, tabsLayout } = ROLES[r]
    files[`${dir}/_layout`] = layout
    files[`${dir}/(${r}-tabs)/_layout`] = tabsLayout
    for (const t of TABS[r]) files[`${dir}/(${r}-tabs)/${t.name}`] = Empty
    for (const d of DETAILS[r]) files[`${dir}/${d.name}`] = Empty
  }
  return files as Parameters<typeof renderRouter>[0]
}

test.each(roles)('%s: her ekranı kendi panelinde açılır (sekmeden ve ayrıntıdan)', async role => {
  const { dir, path } = ROLES[role]
  const home = `${path}/${TABS[role][0].name}`
  const detail = `${path}/${DETAILS[role][0].name}`
  const r = await renderRouter(app(role), { initialUrl: home })
  const wrong: string[] = []
  // Uygulamadaki gibi: sekmeye dönülür (lib/open-route), ayrıntı üste açılır.
  const screens = [
    ...TABS[role].map(t => ({ to: `${path}/${t.name}`, go: router.dismissTo })),
    ...DETAILS[role].map(d => ({ to: `${path}/${d.name}`, go: router.push })),
  ]
  for (const from of [home, detail]) {
    for (const { to, go } of screens) {
      await act(async () => router.dismissTo(home as never))
      if (from !== home) await act(async () => router.push(from as never))
      await act(async () => go(to as never))
      if (r.getPathname() !== to || r.getSegments()[0] !== dir) wrong.push(`${from} → ${to}`)
    }
  }
  expect(wrong).toEqual([])
})
