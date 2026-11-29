/**
 * Bölümdeki seçili birimler (Revize 2.0.1 §1). Bölüm içi "Ödeve ekle",
 * kutu boşken bunları alır — seçim yapılan yerde tek tık.
 */
export function selectedInSection(section: { tests: { id: string }[] }, selected: Set<string>): string[] {
  return section.tests.filter((t) => selected.has(t.id)).map((t) => t.id)
}
