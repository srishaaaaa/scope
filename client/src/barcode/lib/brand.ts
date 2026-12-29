// Store name used on labels and headings. Admin pages call setBrand() with the store's name; live bindings update everywhere.
export let BRAND_EN = 'SCOPE 13'
export let BRAND_MONOGRAM = 'S13'
export const setBrand = (name?: string | null) => {
  const n = (name || '').trim()
  if (!n) return
  BRAND_EN = n
  BRAND_MONOGRAM = n.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => (/^\d+$/.test(w) ? w : w[0].toUpperCase())).join('').slice(0, 4) || 'S13'
}
