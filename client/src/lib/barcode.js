import JsBarcode from 'jsbarcode';
import { api } from './api';

// Barcode helpers ported from the Mahalashmi POS: CODE128 rendering, thermal-dot-accurate label barcodes, label sizes,
// A4 label-sheet layout and the per-device printing settings.

/** Normalise any scanned or typed barcode to one consistent UPPERCASE, trimmed string. */
export const normalizeBarcode = code => (code ?? '').trim().toUpperCase();

export const BRAND = 'SCOPE 13';
export const BRAND_MONOGRAM = 'S13';

export const DEFAULT_LABEL_SIZES = [
  { id: '2_38x25', name: '38 × 25 mm (Tag / Jewelry)', labelsPerRow: 1, widthMm: 38, heightMm: 25, horizontalGapMm: 0 },
  { id: '1_50x25', name: '50 × 25 mm (Standard Compact)', labelsPerRow: 1, widthMm: 50, heightMm: 25, horizontalGapMm: 0 },
  { id: '2_50x25', name: '50 × 38 mm (Retail Standard)', labelsPerRow: 1, widthMm: 50, heightMm: 38, horizontalGapMm: 0 },
  { id: '1_60x40', name: '60 × 40 mm (Shipping)', labelsPerRow: 1, widthMm: 60, heightMm: 40, horizontalGapMm: 0 },
  { id: '1_100x50', name: '100 × 50 mm (Large Carton / Box)', labelsPerRow: 1, widthMm: 100, heightMm: 50, horizontalGapMm: 0 },
  { id: '2up_50x25', name: '50 × 25 mm × 2 (2-Up Roll, Candidate A)', labelsPerRow: 2, widthMm: 50, heightMm: 25, horizontalGapMm: 2 },
  { id: '2up_50x30', name: '50 × 30 mm × 2 (2-Up Roll, Candidate B)', labelsPerRow: 2, widthMm: 50, heightMm: 30, horizontalGapMm: 2 },
  { id: '3up_33x22', name: '33 × 22 mm (3-Up Triple Roll)', labelsPerRow: 3, widthMm: 33, heightMm: 22, horizontalGapMm: 2 },
  { id: '3up_33x25', name: '33 × 25 mm × 3 (3-Up Roll, Candidate A)', labelsPerRow: 3, widthMm: 33, heightMm: 25, horizontalGapMm: 2 },
  { id: '3up_38x25', name: '38 × 25 mm × 3 (3-Up Roll, Candidate B)', labelsPerRow: 3, widthMm: 38, heightMm: 25, horizontalGapMm: 2 },
  { id: '4up_25x25', name: '25 × 25 mm × 4 (4-Up Roll, Candidate A)', labelsPerRow: 4, widthMm: 25, heightMm: 25, horizontalGapMm: 2 },
  { id: '4up_30x20', name: '30 × 20 mm × 4 (4-Up Roll, Candidate B)', labelsPerRow: 4, widthMm: 30, heightMm: 20, horizontalGapMm: 2 },
];

export const DEFAULT_BARCODE_SETTINGS = { printerType: 'label', selectedSizeId: '2_38x25', showSalePrice: true, showCompanyName: true, showItemName: true, showDiscount: false };
const SETTINGS_KEY = 'scope13_barcode_settings';

export function getStoredBarcodeSettings() {
  try { const raw = localStorage.getItem(SETTINGS_KEY); if (raw) return { ...DEFAULT_BARCODE_SETTINGS, ...JSON.parse(raw) } } catch { /* ignore */ }
  return { ...DEFAULT_BARCODE_SETTINGS };
}
export function saveStoredBarcodeSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)) } catch { /* ignore */ } }

// Custom label sizes live on the server (shared by every device); a local copy keeps the sync lookups below instant.
let customSizes = [];
const listeners = new Set();
export const getStoredCustomSizes = () => customSizes;
export const getAllLabelSizes = () => [...DEFAULT_LABEL_SIZES, ...customSizes];
export const onSizesChange = fn => { listeners.add(fn); return () => listeners.delete(fn) };
const setSizes = list => { customSizes = list; listeners.forEach(f => f(list)) };
export const loadCustomSizes = () => api('/admin/barcodes/sizes').then(l => { setSizes(l); return l }).catch(() => customSizes);
export const createCustomSize = async size => { const s = await api('/admin/barcodes/sizes', { method: 'POST', body: size }); setSizes([...customSizes.filter(x => x.id !== s.id), s]); return s };
export const deleteCustomSize = async id => { await api('/admin/barcodes/sizes/' + id, { method: 'DELETE' }); setSizes(customSizes.filter(x => x.id !== id)) };

/** Render a CODE128 barcode straight into an <svg> element. */
export function renderBarcodeSvg(svg, value, o = {}) {
  if (!svg || !value) return;
  try {
    JsBarcode(svg, String(value).trim(), { format: 'CODE128', width: o.width ?? 1.5, height: o.height ?? 36, displayValue: o.displayValue ?? true, fontSize: o.fontSize ?? 11, font: o.font ?? 'monospace',
      textMargin: o.textMargin ?? 1, margin: o.margin ?? 4, lineColor: o.lineColor ?? '#000000', background: o.background ?? '#ffffff' });
  } catch (e) { console.error('[renderBarcodeSvg]', e) }
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const isValidBarcodeValue = v => /^[A-Z0-9_-]{4,32}$/i.test(String(v).trim());
export const newItemCode = () => `${BRAND_MONOGRAM}${Math.floor(1000000 + Math.random() * 9000000)}`;

function barcodeSvgString(value, o) {
  if (typeof document === 'undefined' || !value) return '';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  renderBarcodeSvg(svg, value, o);
  return svg.outerHTML;
}

/**
 * Prints the ticked queue rows through a hidden iframe: exactly what each row holds (header, line 1-4).
 * A roll printer gets one page per row of stickers at the full roll width; a regular printer gets an A4 grid.
 */
export function printLabels(items, size, settings) {
  const isThermal = settings.printerType === 'label';
  const isSmall = size.heightMm <= 25, isLarge = size.heightMm >= 40;
  const barHeightPx = Math.max(16, Math.round(size.heightMm * 0.32 * 3.7795));
  const barWidth = Math.max(0.8, Math.min(1.7, Math.round((Math.max(30, (size.widthMm - 4) * 3.7795) / 120) * 100) / 100));
  const barFont = Math.max(6, Math.min(9.5, Math.round(size.heightMm * 0.2 * 10) / 10));
  const f = { header: isSmall ? '7pt' : isLarge ? '10.5pt' : '8.5pt', title: isSmall ? '6pt' : isLarge ? '9pt' : '7.5pt',
    tag: isSmall ? '5.5pt' : isLarge ? '8.5pt' : '7pt', price: isSmall ? '8pt' : isLarge ? '12pt' : '9.5pt' };

  const stickers = [];
  for (const it of items) {
    const full = `${it.productName}${it.variantName ? ` (${it.variantName})` : ''}`;
    const svg = barcodeSvgString(it.barcodeValue, { width: barWidth, height: barHeightPx, fontSize: barFont, font: 'Arial, sans-serif', margin: 0, textMargin: 1.5, displayValue: true });
    const tag = esc(it.line2.trim()), extra = esc(it.line4.trim());
    const html = `<div class="label-sticker">
      ${settings.showCompanyName ? `<div class="header">${esc(it.header.trim() || BRAND)}</div>` : ''}
      ${settings.showItemName ? `<div class="prod-title">${esc(it.line1.trim() || full)}</div>` : ''}
      <div class="barcode-box">${svg}</div>
      ${tag || settings.showSalePrice ? `<div class="footer${tag && settings.showSalePrice ? '' : ' single'}">${tag ? `<span class="tag">${tag}</span>` : ''}${settings.showSalePrice ? `<span class="price">${esc(it.line3.trim() || it.priceText)}</span>` : ''}</div>` : ''}
      ${extra ? `<div class="extra">${extra}</div>` : ''}
    </div>`;
    for (let i = 0; i < Math.max(1, it.noOfLabels); i++) stickers.push(html);
  }
  if (!stickers.length) return;

  const columns = isThermal ? Math.max(1, size.labelsPerRow || 1) : 1;
  const gapMm = size.horizontalGapMm || 0;
  const rowW = (size.widthMm * columns + gapMm * (columns - 1)).toFixed(2);
  const pageH = (size.heightMm + (isThermal ? size.verticalGapMm || 0 : 0)).toFixed(2);
  let body;
  if (isThermal) {
    const rows = [];
    for (let i = 0; i < stickers.length; i += columns) rows.push(`<div class="sticker-row">${stickers.slice(i, i + columns).join('')}</div>`);
    body = rows.join('');
  } else body = `<div class="a4-container">${stickers.join('')}</div>`;

  const doc = `<!DOCTYPE html><html><head><title>${BRAND} Barcode Labels</title><style>
    @page { ${isThermal ? `size: ${rowW}mm ${pageH}mm; margin: 0mm !important; marks: none !important;` : 'size: A4 portrait; margin: 10mm !important;'} }
    * { box-sizing: border-box; margin: 0; padding: 0 }
    html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact }
    .a4-container { display: flex; flex-wrap: wrap; align-content: flex-start; gap: 3mm 4mm }
    .sticker-row { display: flex; flex-direction: row; align-items: flex-start; gap: ${gapMm}mm; width: ${rowW}mm; ${isThermal ? `height: ${pageH}mm; overflow: hidden; justify-content: flex-start;` : ''} break-inside: avoid !important; page-break-inside: avoid !important }
    .sticker-row + .sticker-row { ${isThermal ? 'break-before: page !important; page-break-before: always !important;' : ''} }
    .label-sticker { width: ${size.widthMm}mm !important; height: ${size.heightMm}mm !important; max-width: ${size.widthMm}mm !important; max-height: ${size.heightMm}mm !important; padding: ${isSmall ? '0.6mm 1.2mm' : '1.0mm 1.6mm'}; display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center; overflow: hidden; flex-shrink: 0; break-inside: avoid !important; page-break-inside: avoid !important; background: #fff; ${isThermal ? '' : 'border: 0.2mm dashed #bbb;'} }
    .header { font-size: ${f.header}; font-weight: 900; letter-spacing: 0.3px; text-transform: uppercase; line-height: 1.1; color: #000; flex-shrink: 0 }
    .prod-title { font-size: ${f.title}; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 98%; margin-top: 0.3mm; color: #111; line-height: 1.1 }
    .barcode-box { position: relative; width: 100%; flex: 1; min-height: 0; margin: 0.4mm 0 }
    /* the whole symbol, number included, scales to the space left between the text lines */
    .barcode-box svg { position: absolute; left: 1%; top: 0; width: 98%; height: 100% }
    .footer { width: 100%; display: flex; justify-content: space-between; align-items: center; border-top: 0.6pt solid #000; padding-top: 0.5mm; line-height: 1; flex-shrink: 0 }
    .footer.single { justify-content: center }
    .extra { font-size: ${f.tag}; font-weight: 600; color: #444; line-height: 1.1; margin-top: 0.3mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 98%; flex-shrink: 0 }
    .tag { font-size: ${f.tag}; font-weight: 700; color: #444; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-right: 1mm }
    .price { font-size: ${f.price}; font-weight: 900; white-space: nowrap; flex-shrink: 0; color: #000 }
  </style></head><body data-gramm="false">${body}</body></html>`;

  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  iframe.setAttribute('aria-hidden', 'true'); iframe.tabIndex = -1;
  document.body.appendChild(iframe);
  const d = iframe.contentWindow?.document;
  if (!d) { iframe.remove(); return }
  d.open(); d.write(doc); d.close();
  const cleanup = () => { try { iframe.remove() } catch { /* already gone */ } };
  setTimeout(() => {
    try { iframe.contentWindow.onafterprint = cleanup; iframe.contentWindow.focus(); iframe.contentWindow.print() } catch (e) { console.warn('print failed', e) } finally { setTimeout(cleanup, 2500) }
  }, 200);
}
