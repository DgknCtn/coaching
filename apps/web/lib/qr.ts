import 'server-only'

import QRCode from 'qrcode'

// QR KODU — sunucuda SVG olarak üretilir, <img> ile data: URI gösterilir.
// İstemciye paket inmez ve dangerouslySetInnerHTML gerekmez (projede
// yalnız JSON-LD'ye izinli). CSP img-src 'data:' izin veriyor.
export async function qrDataUri(text: string): Promise<string> {
  const svg = await QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}
