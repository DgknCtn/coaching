import type { Page } from '@playwright/test'

// Sayfa telefonda yana kaç piksel kayıyor? 0 ya da altı: kaymıyor.
//
// TAŞMA İKİ YERDE SAKLANIR, ikisine de bakılır:
//  - Belge (tanıtım sayfaları). Ölçü window.innerWidth DEĞİL, cihazın
//    genişliği: telefonda içerik taşınca tarayıcı sayfayı uzaklaştırır,
//    innerWidth de içerikle birlikte büyür ve ikisi eşit çıkar.
//  - <main> (paneller). Panel kabuğu kendi içinde kaydırdığı için taşma
//    belgeye hiç yansımaz; yalnız belgeye bakan test geçerken sayfa yana
//    kayar. Kaydırmayan <main> sayılmaz: orada taşan süs zaten kesilir.
export function horizontalOverflow(page: Page, deviceWidth: number): Promise<number> {
  return page.evaluate(width => {
    const main = document.querySelector('main')
    const scrolls = main !== null && /auto|scroll/.test(getComputedStyle(main).overflowX)
    return Math.max(document.documentElement.scrollWidth - width, scrolls ? main.scrollWidth - main.clientWidth : 0)
  }, deviceWidth)
}
