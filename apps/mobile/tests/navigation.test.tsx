import { useState } from 'react'
import { Text, TextInput } from 'react-native'
import { Slot, router } from 'expo-router'
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library'

import * as TeacherLayout from '@/app/(teacher)/_layout'
import * as TeacherTabs from '@/app/(teacher)/(teacher-tabs)/_layout'
import { DETAILS, TABS } from '@/features/panel-routes'
import { openRoute } from '@/lib/open-route'

// GERÇEK yerleşimler, sahte ekranlar: bildirimin ve derin bağlantının nereye
// açıldığı, geri dönüşün nereye gittiği burada sınanır.
const mounted: string[] = []
const Plain = (name: string) =>
  function Screen() {
    useState(() => mounted.push(name))
    return <Text>{`ekran:${name}`}</Text>
  }
function Form() {
  const [v, setV] = useState('')
  return <TextInput accessibilityLabel="Not" value={v} onChangeText={setV} />
}
const app = {
  _layout: () => <Slot />,
  '(teacher)/_layout': TeacherLayout,
  '(teacher)/(teacher-tabs)/_layout': TeacherTabs,
  ...Object.fromEntries(TABS.teacher.map(t => [`(teacher)/(teacher-tabs)/${t.name}`, Plain(t.name)])),
  ...Object.fromEntries(DETAILS.teacher.map(d => [`(teacher)/${d.name}`, d.name === 'odev-ver' ? Form : Plain(d.name)])),
}
const open = (initialUrl: string) => renderRouter(app, { initialUrl })
const go = (fn: () => void) => act(async () => fn())

beforeEach(() => {
  mounted.length = 0
})

test('ayrıntı doğrudan açılsa da altında sekmeler vardır; geri panele döner', async () => {
  const r = await open('/destek-talep?id=1')
  expect(r.getPathnameWithParams()).toBe('/destek-talep?id=1')
  await go(() => router.back())
  expect(r.getPathname()).toBe('/bugun')
})

test('bildirim sekme köküyse açık ayrıntılar kapanır, ikinci sekme çubuğu açılmaz', async () => {
  const r = await open('/ogrenciler')
  await go(() => router.push('/ogrenci?id=1'))
  await go(() => router.push('/ogrenci-erisim?id=1'))
  await go(() => openRoute('/onaylar', 'teacher'))
  expect(r.getPathname()).toBe('/onaylar')
  await go(() => openRoute('/takvim', 'teacher'))
  expect(r.getPathname()).toBe('/takvim')
  const panel = r.getRouterState()?.routes[0].state?.routes[0].state
  expect(panel?.routes.map(x => x.name)).toEqual(['(teacher-tabs)'])
})

test('bildirim ayrıntıysa bulunulan yerin üstüne açılır, geri oraya döner', async () => {
  const r = await open('/takvim')
  await go(() => openRoute('/finans-ogrenci?id=7', 'teacher'))
  expect(r.getPathnameWithParams()).toBe('/finans-ogrenci?id=7')
  await go(() => router.back())
  expect(r.getPathname()).toBe('/takvim')
})

test('açılışta yalnız görünen sekme kurulur; gezilen sekme bellekte kalır', async () => {
  await open('/bugun')
  expect(mounted).toEqual(['bugun'])
  await go(() => router.navigate('/takvim'))
  await go(() => router.navigate('/bugun'))
  await go(() => router.navigate('/takvim'))
  expect(mounted).toEqual(['bugun', 'takvim'])
})

// Simülatörde görüldü: iOS alttan açılan ekrana geri düğmesi koymuyor; form
// açıkken dokunulan bildirimin ekranı ancak aşağı çekilerek kapanıyordu.
test('form açıkken bildirimin ekranı "Kapat" ile forma döner, yazılan durur', async () => {
  const leftButtons = () => screen.container.queryAll(n => !!n.props.headerLeftBarButtonItems).flatMap(n => n.props.headerLeftBarButtonItems)
  const r = await open('/bugun')
  await go(() => router.push('/odev-ver?id=1'))
  await fireEvent.changeText(screen.getByLabelText('Not'), 'yarım')
  await go(() => openRoute('/destek-talep?id=1', 'teacher'))
  expect(leftButtons().map(b => b.title)).toEqual(['Vazgeç', 'Kapat'])
  await go(() => leftButtons()[1].onPress())
  expect(r.getPathname()).toBe('/odev-ver')
  expect(screen.getByLabelText('Not').props.value).toBe('yarım')
})

// Simülatörde görüldü: gizli sekme olarak açılan form kapanınca bellekte
// kalıyor, yeniden açılınca önceki yazılanlarla geliyordu.
test('kapanan form yeniden açılınca boştur', async () => {
  await open('/bugun')
  await go(() => router.push('/odev-ver?id=1'))
  await fireEvent.changeText(screen.getByLabelText('Not'), 'eski')
  await go(() => router.back())
  await go(() => router.push('/odev-ver?id=1'))
  expect(screen.getByLabelText('Not').props.value).toBe('')
})
