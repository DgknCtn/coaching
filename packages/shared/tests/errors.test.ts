import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { authErrorToTr, dbErrorToTr, GENERIC_DB_ERROR, inviteErrorToTr, setErrorReporter } from '../src/errors'

// `expected` olan hata log'a yazılır ama hata izleme servisine gitmez:
// yanlış şifre arıza değildir, gerçek arızaları gürültüde boğar.
const report = vi.fn()
beforeEach(() => {
  report.mockClear()
  setErrorReporter(report)
})
afterAll(() => setErrorReporter(null))

const reported = () => report.mock.calls.map(([error, context]) => ({ message: error.message, ...context }))

describe('olağan durum ve arıza ayrımı', () => {
  it('kullanıcıya özel metni olan durum olağandır', () => {
    authErrorToTr('Invalid login credentials')
    inviteErrorToTr('Invitation has expired')
    dbErrorToTr('Bu bölümdeki "Kümeler" bir ödevde kullanılmış, silinemez.')
    expect(reported().map(r => [r.source, r.expected])).toEqual([
      ['auth', true],
      ['invite', true],
      ['db', true],
    ])
  })

  it('genel mesaja düşen her şey arızadır', () => {
    authErrorToTr('Database error querying schema')
    inviteErrorToTr('function accept_invitation does not exist')
    dbErrorToTr('duplicate key value violates unique constraint "x"')
    dbErrorToTr('permission denied for table books')
    expect(reported().map(r => r.expected)).toEqual([false, false, false, false])
  })

  // Türkçe harf Postgres'in alıntıladığı girdiden geliyorsa mesaj bizim
  // yazdığımız uyarı değildir: ne ekrana çıkar ne de arıza gözden kaçar.
  it('alıntılanan girdideki Türkçe harf, ham hatayı iş kuralı yapmaz', () => {
    expect(dbErrorToTr('invalid input syntax for type uuid: "Ayşe Yılmaz"')).toBe(GENERIC_DB_ERROR)
    expect(reported()[0].expected).toBe(false)
  })
})
