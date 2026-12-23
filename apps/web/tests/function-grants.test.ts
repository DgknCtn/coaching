import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AUTHENTICATED_DEFINER_IZINLI } from './fixtures/authenticated-definer-allowlist'
import { REPO_ROOT } from './helpers/repo'

// ANON'A AÇILAN FONKSİYONLAR — KAPIYI AÇIK UNUTMA BEKÇİSİ (109)
//
// ============================================================
// NEDEN BU TEST VAR
//
// 109, anon'un çağırabildiği 155 fonksiyonu kapattı. Ama o migration
// bir KERELİK bir düzeltme: bundan sonra yazılacak her yeni fonksiyon,
// PostgreSQL'in varsayılanı gereği yine PUBLIC'e açık doğar.
//
// `ALTER DEFAULT PRIVILEGES` bunu büyük ölçüde kapatıyor ama tam
// garanti vermiyor: varsayılan yetkiler OLUŞTURAN ROLE bağlı, panelden
// başka bir rolle açılan fonksiyon kaçar.
//
// Asıl kaçak yolu ise daha basit: bir geliştiricinin mevcut bir
// migration'dan `GRANT EXECUTE ... TO anon, authenticated` satırını
// kopyalaması. O satır sessizce çalışır, hiçbir ekran bozulmaz ve
// yüzey yeniden açılır.
//
// Bu test kimlik bilgisi GEREKTİRMEZ ve her koşuda çalışır — canlıya
// bağlı testlerin aksine CI'da asla atlanmaz.
//
// NE TEST ETMEZ: canlının migration'larla aynı olduğunu. O,
// docs/production-readiness/baseline.md'deki salt okunur denetimin işi.
// ============================================================

const MIGRATIONS_DIR = join(REPO_ROOT, 'supabase/migrations')

/** 109'dan SONRAKİ dosyalar denetlenir: öncekiler zaten 109 ile kapandı. */
const FIRST_ENFORCED = 110

/**
 * Anon'a EXECUTE verilmesi meşru olan fonksiyonlar.
 *
 * İki kategori var ve ikisi de 109'un başlığında gerekçeli:
 *
 *   1. OTURUMSUZ AKIŞLAR — çağrıldıklarında henüz oturum yoktur.
 *   2. RLS POLİTİKALARININ ÇAĞIRDIKLARI — politika ifadesi, sorguyu
 *      yapan rolün bağlamında değerlendirilir; anon çağıramazsa RLS
 *      satırı süzemez ve sorgu 42501 ile patlar (108'in konusu).
 *
 * İkinci kategori 109'da `pg_policies` üzerinden TÜRETİLİYOR; burada
 * elle yazılı olmasının sebebi, bu testin veritabanına bağlanmaması.
 * Yeni bir politika yardımcısı eklenirse bu listeye de eklenmeli —
 * testin verdiği hata mesajı bunu söylüyor.
 */
const ANON_IZINLI = [
  // 1) Oturumsuz akışlar
  // check_rate_limit 165'te anon'dan alındı (O-02): sunucu servis istemcisiyle çağırır.
  'get_invitation_by_token', // app/invite/[token]/page.tsx:37 — oturumsuz sayfa
  // log_auth_event 165'te anon'dan alındı (O-04): sunucu servis istemcisiyle yazar.
  // app/koc/[slug]/page.tsx — koçun yayınladığı tanıtım sayfası (203).
  // Yalnız yayındaki sayfanın tanıtım alanlarını döner; kimlik döndürmez.
  'coach_page_public',
  // app/giris/ogrenci/actions.ts — kullanıcı adı + PIN girişi oturumsuz.
  // Yalnız true/false döner; 5 hatada 15 dk kilit VERİTABANINDA (119).
  'verify_student_pin',
  // verify_member_pin 165'te anon'dan alındı (O-03): giriş eylemi servis istemcisiyle çağırır.
  // app/(auth)/actions.ts — "PIN'imi unuttum" oturumsuz (143). Hiçbir şey
  // döndürmez; kullanıcı adının varlığını sızdırmaz.
  'request_pin_reset',
  // 2) RLS politikalarından çağrılanlar
  'can_read_library',
  'can_read_student',
  'current_partner_id',
  'current_profile_id',
  'is_library_workspace',
  'is_parent_of_student',
  'is_student_self',
  'is_workspace_member',
  'my_member_workspace_ids',
  'my_workspace_ids',
  'student_workspace_matches',
] as const

/**
 * Geçmişte anon'a açılmış, Denetim 2026-11'de 165 ile KAPATILMIŞ
 * fonksiyonlar. 165'ten önceki GRANT'leri tarihî kayıttır; 165 ve
 * sonrasında anon'a yeniden açılmaları ihlaldir (ANON_IZINLI'de değiller).
 * Son durumu tests/audit-grants.test.ts de ayrıca doğrular.
 */
const ANON_KAPATILAN_165 = ['check_rate_limit', 'verify_member_pin', 'log_auth_event']
const KAPATMA_MIGRATION = 165

function enforcedMigrations(): { name: string; sql: string }[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter(f => f.endsWith('.sql'))
    .filter(f => {
      const n = Number.parseInt(f.slice(0, 3), 10)
      return Number.isFinite(n) && n >= FIRST_ENFORCED
    })
    .sort()
    .map(name => ({
      name,
      sql: readFileSync(join(MIGRATIONS_DIR, name), 'utf8'),
    }))
}

/** Yorum satırları atılır — örnek SQL ve ROLLBACK blokları yorumda yaşıyor. */
function withoutComments(sql: string): string {
  return sql
    .split(/\r?\n/)
    .filter(line => !line.trimStart().startsWith('--'))
    .join('\n')
}

describe('fonksiyon yetkileri · anon yüzeyi kapalı kalır', () => {
  it('izin listesi iki kategoriyi de kapsıyor', () => {
    // Liste kazara boşalırsa ya da kısalırsa test bunu söylemeli;
    // aksi hâlde "ihlal yok" sonucu anlamsız olur.
    expect(ANON_IZINLI.length).toBeGreaterThanOrEqual(14)
  })

  it.each(enforcedMigrations().map(f => f.name))(
    '%s · izin listesi dışında anon GRANT yok',
    name => {
      const sql = withoutComments(
        enforcedMigrations().find(f => f.name === name)!.sql
      )

      // `TO anon`, `TO anon, authenticated`, `TO authenticated, anon` —
      // hepsi yakalanır.
      const grants = [
        ...sql.matchAll(
          /GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+(?:public\.)?([a-z0-9_]+)\s*\([^)]*\)\s*TO\s+([^;]+);/gi
        ),
      ]

      const ihlaller = grants
        .filter(m => /\banon\b/i.test(m[2]))
        .map(m => m[1])
        .filter(fn => !ANON_IZINLI.includes(fn as (typeof ANON_IZINLI)[number]))
        .filter(fn => !(ANON_KAPATILAN_165.includes(fn) && Number.parseInt(name.slice(0, 3), 10) < KAPATMA_MIGRATION))

      expect(
        ihlaller,
        `${name}: anon'a açılan fonksiyon izin listesinde değil -> ${ihlaller.join(', ')}. ` +
          'Gerçekten oturumsuz bir akış ya da bir RLS politikası mı çağırıyor? ' +
          'Öyleyse tests/function-grants.test.ts içindeki ANON_IZINLI listesine ' +
          'gerekçesiyle ekleyin; değilse GRANT satırını kaldırın.'
      ).toEqual([])
    }
  )

  it('toplu REVOKE geri alınmamış', () => {
    // `GRANT EXECUTE ON ALL FUNCTIONS ... TO anon` tek satırda 109'un
    // tamamını geri alır ve yukarıdaki fonksiyon-adı taraması bunu
    // göremez.
    const ihlaller: string[] = []

    for (const { name, sql } of enforcedMigrations()) {
      const code = withoutComments(sql)
      if (/GRANT\s+EXECUTE\s+ON\s+ALL\s+FUNCTIONS[^;]*\banon\b/i.test(code)) {
        ihlaller.push(name)
      }
      if (/ALTER\s+DEFAULT\s+PRIVILEGES[^;]*GRANT\s+EXECUTE[^;]*\banon\b/i.test(code)) {
        ihlaller.push(`${name} (varsayılan yetkiler)`)
      }
    }

    expect(
      ihlaller,
      `Toplu anon EXECUTE geri verilmiş: ${ihlaller.join(', ')}`
    ).toEqual([])
  })
})

// ============================================================
// DENETİM 2026-11 · Y-02 — authenticated yüzeyi
//
// 164'ten itibaren yeni fonksiyonlar istemci rollerine KAPALI doğar
// (varsayılan yetki kapandı). Bu yüzden authenticated'a erişim yalnız
// açık bir GRANT ile gelebilir ve bu bölüm her böyle GRANT'i denetler:
// SECURITY DEFINER bir fonksiyon authenticated'a açılıyorsa izin
// listesinde olmalı. Dinamik (EXECUTE format) GRANT ve varsayılan
// yetkiyi geri açmak yasak — bu test onları göremez.
//
// Mevcut durumun anlık görüntüsü izin listesinin kendisi: canlı
// katalogdan alındı. Canlıyı doğrulamak için
// docs/production-readiness/baseline.md'deki "authenticated definer"
// sorgusu kullanılır.
// ============================================================


const FIRST_AUTH_ENFORCED = 164

function migrationsFrom(n: number) {
  return readdirSync(MIGRATIONS_DIR)
    .filter(f => /^\d{3}_.*\.sql$/.test(f) && Number.parseInt(f.slice(0, 3), 10) >= n)
    .sort()
    .map(name => ({ name, sql: withoutComments(readFileSync(join(MIGRATIONS_DIR, name), 'utf8')) }))
}

/** Herhangi bir migration'da SECURITY DEFINER olarak tanımlanmış fonksiyon adları. */
function definerFunctions(): Set<string> {
  const out = new Set<string>()
  for (const f of readdirSync(MIGRATIONS_DIR).filter(f => f.endsWith('.sql'))) {
    const sql = withoutComments(readFileSync(join(MIGRATIONS_DIR, f), 'utf8'))
    for (const m of sql.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?([a-z0-9_]+)\s*\(([\s\S]*?)\$(fn|\$|[a-z_]*)\$/gi)) {
      if (/SECURITY\s+DEFINER/i.test(m[2])) out.add(m[1])
    }
  }
  return out
}

describe('fonksiyon yetkileri · authenticated yüzeyi izin listesinde (Y-02)', () => {
  const definers = definerFunctions()

  it('164 varsayılan yetkiyi istemci rollerine kapatıyor', () => {
    const sql = migrationsFrom(164).find(m => m.name.startsWith('164_'))?.sql ?? ''
    expect(sql).toMatch(/ALTER\s+DEFAULT\s+PRIVILEGES\s+FOR\s+ROLE\s+postgres\s+IN\s+SCHEMA\s+public\s+REVOKE\s+EXECUTE\s+ON\s+FUNCTIONS\s+FROM\s+PUBLIC,\s*anon,\s*authenticated/i)
  })

  it('izin listesi gerçek fonksiyonları içeriyor ve kapatılanları içermiyor', () => {
    expect(AUTHENTICATED_DEFINER_IZINLI.size).toBeGreaterThan(200)
    for (const kapali of ['settle_billing_order', 'fail_billing_order', '_copy_book_tree']) {
      expect(AUTHENTICATED_DEFINER_IZINLI.has(kapali), kapali).toBe(false)
    }
    // Eski adlar birikmesin: listedeki her ad bir migration'da tanımlı olmalı.
    const tanimsiz = [...AUTHENTICATED_DEFINER_IZINLI].filter(n => !definers.has(n))
    expect(tanimsiz, `Migration'larda SECURITY DEFINER tanımı bulunamadı: ${tanimsiz.join(', ')}`).toEqual([])
  })

  it.each(migrationsFrom(FIRST_AUTH_ENFORCED).map(m => m.name))(
    '%s · authenticated\'a açılan her SECURITY DEFINER izin listesinde',
    name => {
      const sql = migrationsFrom(FIRST_AUTH_ENFORCED).find(m => m.name === name)!.sql
      const grants = [...sql.matchAll(/GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+(?:public\.)?([a-z0-9_]+)\s*\([^)]*\)\s*TO\s+([^;]+);/gi)]
      const ihlaller = grants
        .filter(m => /\b(authenticated|public)\b/i.test(m[2]))
        .map(m => m[1])
        .filter(fn => definers.has(fn) && !AUTHENTICATED_DEFINER_IZINLI.has(fn))
      expect(
        ihlaller,
        `${name}: authenticated'a açılan SECURITY DEFINER izin listesinde değil -> ${ihlaller.join(', ')}. ` +
          'Gövde çağıranı denetliyorsa tests/fixtures/authenticated-definer-allowlist.ts listesine ekleyin; ' +
          'yalnız sunucudan çağrılıyorsa GRANT ... TO service_role yazın.'
      ).toEqual([])
    }
  )

  it('164 ve sonrası: dinamik GRANT ve varsayılan yetkiyi geri açma yok', () => {
    const ihlaller: string[] = []
    for (const { name, sql } of migrationsFrom(FIRST_AUTH_ENFORCED)) {
      if (/EXECUTE\s+format\(\s*'GRANT[^']*\b(authenticated|anon|PUBLIC)\b/i.test(sql)) ihlaller.push(`${name} (dinamik GRANT)`)
      if (/GRANT\s+EXECUTE\s+ON\s+ALL\s+FUNCTIONS[^;]*\b(authenticated|anon|PUBLIC)\b/i.test(sql)) ihlaller.push(`${name} (ALL FUNCTIONS)`)
      if (/ALTER\s+DEFAULT\s+PRIVILEGES[^;]*GRANT\s+EXECUTE[^;]*\b(authenticated|anon|PUBLIC)\b/i.test(sql)) ihlaller.push(`${name} (varsayılan yetki)`)
    }
    expect(ihlaller).toEqual([])
  })
})
