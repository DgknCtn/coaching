import type { BookMapBook, BookMapSection, BookMapTarget, BookMapTest } from '@/lib/book-map'
import type { HomeworkTestState } from '@/lib/homework-status'

/** Revize 4.0'daki örnek kitap: 12 bölüm, 370 sayfa. [ad, tema, ilk, son] */
export const PARKUR: [string, string, number, number][] = [
  ['B1', 'T1', 2, 26], ['B2', 'T1', 28, 62], ['B3', 'T1', 64, 96], ['B4', 'T2', 98, 112],
  ['B5', 'T3', 114, 154], ['B6', 'T3', 156, 170], ['B7', 'T4', 172, 214], ['B8', 'T4', 216, 262],
  ['B9', 'T5', 264, 310], ['B10', 'T5', 312, 330], ['B11', 'T6', 332, 368], ['B12', 'T7', 370, 382],
]

export function mapTest(id: string, orderIndex: number, state: HomeworkTestState, page = false): BookMapTest {
  return {
    id,
    title: page ? `Sayfa ${orderIndex}` : `${orderIndex}. Test`,
    orderIndex,
    state,
    homeworkItemId: ['not_assigned', 'completed', 'no_test'].includes(state) ? null : `item-${id}`,
    pageStart: page ? orderIndex : null,
    pageEnd: page ? orderIndex : null,
  }
}

export function mapSection(id: string, title: string, tests: BookMapTest[], extra: Partial<BookMapSection> = {}): BookMapSection {
  return {
    id, title, orderIndex: 1, tests,
    completedCount: tests.filter(t => t.state === 'completed').length,
    pageStart: null, pageEnd: null, groupLabel: null, themeLabel: null, partId: null, partTitle: null,
    topicId: null, curriculumStatus: null, note: null, videoUrl: null, parentSectionId: null, parentTitle: null,
    testStart: null, testEnd: null, ...extra,
  }
}

export function mapBook(sections: BookMapSection[], extra: Partial<BookMapBook> = {}): BookMapBook {
  return {
    assignmentId: 'a1', bookId: 'b1', status: 'active', role: null, scopeId: null, title: 'Parkur', subject: 'Matematik',
    examType: null, levelExam: null, curriculumProgram: null, publisher: null, trackingMode: 'page',
    startDate: '2026-09-21', targetEndDate: '2027-05-31', sections,
    totalTests: sections.reduce((n, s) => n + s.tests.length, 0),
    completedTests: sections.reduce((n, s) => n + s.completedCount, 0),
    maxTestsPerSection: Math.max(0, ...sections.map(s => s.tests.length)),
    videoMode: 'none', videoUrl: null, videoDisplay: 'resource', target: null, interimTarget: null, ...extra,
  }
}

export function parkur(stateOf: (page: number) => HomeworkTestState = () => 'not_assigned', extra: Partial<BookMapBook> = {}): BookMapBook {
  return mapBook(
    PARKUR.map(([title, theme, from, to]) =>
      mapSection(
        title,
        title,
        Array.from({ length: to - from + 1 }, (_, i) => mapTest(`p${from + i}`, from + i, stateOf(from + i), true)),
        { pageStart: from, pageEnd: to, partTitle: theme }
      )
    ),
    extra
  )
}

/** Verilen bölümler DIŞINDA kalanlar hedefte. */
export function withoutSections(...out: string[]): BookMapTarget {
  return {
    id: 't1', kind: 'resource', startDate: '2026-09-21', targetDate: '2027-05-31', scopeType: 'sections',
    sectionIds: PARKUR.map(p => p[0]).filter(id => !out.includes(id)), unitIds: [],
  }
}
