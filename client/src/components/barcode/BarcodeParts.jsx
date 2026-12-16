import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BRAND, DEFAULT_LABEL_SIZES, getAllLabelSizes, saveStoredBarcodeSettings, renderBarcodeSvg, createCustomSize, deleteCustomSize, loadCustomSizes, onSizesChange,
} from '../../lib/barcode';

const PATHS = {
  scan: 'M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M11 8v8M14 8v8M17 8v8',
  scanline: 'M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10',
  camera: 'M4 8a2 2 0 0 1 2-2h1.5L9 4h6l1.5 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  x: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5 10 17.5 19 7',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  printer: 'M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v7H7z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1',
  box: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  text: 'M5 7V5h14v2M12 5v14M9 19h6',
  list: 'M10 6h11M10 12h11M10 18h11M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2',
  chevron: 'M6 9l6 6 6-6',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.01',
  alert: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v6M12 16.5v.01',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16v4M17 18h4',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  tag: 'M3 12V4h8l10 10-8 8zM8 9v.01',
  file: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  cart: 'M3 4h2l2.4 11h11l2-8H6.2M9 20.5v.01M17 20.5v.01',
};
export function Ic({ n, size = 16 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[n]} /></svg>;
}

// Re-renders when the shared list of custom label sizes changes.
export function useLabelSizes() {
  const [sizes, setSizes] = useState(getAllLabelSizes());
  useEffect(() => { loadCustomSizes().then(() => setSizes(getAllLabelSizes())); return onSizesChange(() => setSizes(getAllLabelSizes())) }, []);
  return sizes;
}

export function useEscape(fn, on = true) {
  useEffect(() => {
    if (!on) return;
    const k = e => e.key === 'Escape' && fn();
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [fn, on]);
}

export function BarcodeSvg({ value, width, height, fontSize, className = '', style }) {
  const ref = useRef();
  useEffect(() => { if (ref.current && value) renderBarcodeSvg(ref.current, value, { width, height, fontSize, displayValue: false, margin: 0 }) }, [value, width, height, fontSize]);
  return <svg ref={ref} className={className} preserveAspectRatio="none" style={style} />;
}

// One sticker on screen. The text lines are placed first and the bars get the height that is left.
export function Sticker({ width, height, header, code, lines }) {
  const fs = (k, min) => Math.max(min, Math.round(height * k));
  const top = header ? [{ key: 'h', text: header, size: fs(0.075, 8), cls: 'h' }] : [];
  const codeLine = { key: 'c', text: code, size: fs(0.068, 7), cls: 'c' };
  const sizes = { n: fs(0.075, 7.5), s: fs(0.066, 7), p: fs(0.08, 8), x: fs(0.062, 6.5) };
  const below = lines.filter(l => l.text).map(l => ({ ...l, size: sizes[l.cls] }));
  const lh = l => Math.ceil(l.size * 1.2);
  const padY = Math.max(6, Math.round(height * 0.06)), padX = Math.max(8, Math.round(width * 0.05)), gap = Math.max(1, Math.round(height * 0.012));
  const textH = [...top, codeLine, ...below].reduce((a, l) => a + lh(l), 0);
  const barH = Math.max(18, height - padY * 2 - textH - gap * (top.length + below.length + 1) - 4);
  const line = l => <span key={l.key} className={`bcx-ln ${l.cls}`} style={{ fontSize: l.size, lineHeight: `${lh(l)}px`, height: lh(l) }}>{l.text}</span>;
  const barW = Math.max(0.82, Math.min(1.85, Math.round(((width * 0.8) / ((code.length + 2) * 11 + 2)) * 100) / 100));
  return (
    <div className="bcx-sticker" style={{ width, height, padding: `${padY}px ${padX}px`, gap }}>
      {top.map(line)}
      <div className="bcx-bars">
        <div style={{ height: barH }}><BarcodeSvg value={code} width={barW} height={barH} fontSize={fs(0.08, 7)} style={{ width: '88%', height: barH }} /></div>
        {line(codeLine)}
      </div>
      {below.length > 0 && <div className="bcx-below" style={{ gap }}>{below.map(line)}</div>}
    </div>
  );
}

// Printer, label size and which fields appear on the label. Saved on this device.
export function BarcodeSettingsDrawer({ onClose, settings, onChange }) {
  const sizes = useLabelSizes();
  const [custom, setCustom] = useState(false);
  const upd = p => { const n = { ...settings, ...p }; saveStoredBarcodeSettings(n); onChange(n) };
  useEscape(onClose, !custom);
  const title = (n, t, hint) => <div className="bcx-st"><span><i>{n}</i>{t}</span>{hint && <em>{hint}</em>}</div>;
  const remove = async s => {
    if (!confirm(`Delete the size "${s.name}"?`)) return;
    await deleteCustomSize(s.id);
    if (settings.selectedSizeId === s.id) upd({ selectedSizeId: DEFAULT_LABEL_SIZES[0].id });
  };
  const toggles = [['showCompanyName', 'Company Name', BRAND], ['showItemName', 'Item Name', 'Product title under the code'], ['showSalePrice', 'Sale Price', 'Price / Line 3 in ₹'], ['showDiscount', 'Discount / MRP', 'Show discount instead of price']];
  return createPortal(
    <div className="bcx bcx-ov right" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <aside className="bcx-drawer" role="dialog" aria-modal="true" aria-label="Barcode settings">
        <div className="bcx-head">
          <span className="bcx-badge"><Ic n="gear" size={18} /></span>
          <div className="bcx-ht"><small>Label Studio</small><h3>Barcode Settings</h3></div>
          <button type="button" className="bcx-ib" aria-label="Close" onClick={onClose}><Ic n="x" /></button>
        </div>
        <div className="bcx-dbody">
          <div>
            {title(1, 'Printer', 'Pick one')}
            <div className="bcx-printers">
              {[['label', 'Label Printer', 'Thermal roll', 'tag'], ['regular', 'Regular Printer', 'A4 sheet', 'file']].map(([k, l, sub, ic]) => (
                <button key={k} type="button" aria-pressed={settings.printerType === k} className={settings.printerType === k ? 'on' : ''} onClick={() => upd({ printerType: k })}>
                  <span><Ic n={ic} size={15} /></span><b>{l}</b><small>{sub}</small>
                  {settings.printerType === k && <i><Ic n="check" size={10} /></i>}
                </button>))}
            </div>
          </div>
          <div>
            {title(2, 'Label Size', `${sizes.length} sizes`)}
            <div className="bcx-sizes">
              {sizes.map(s => (
                <div key={s.id} className={`bcx-size ${settings.selectedSizeId === s.id ? 'on' : ''}`}>
                  <button type="button" aria-pressed={settings.selectedSizeId === s.id} onClick={() => upd({ selectedSizeId: s.id })}><i /><span>{s.name}</span></button>
                  <code>{s.widthMm}×{s.heightMm}</code>
                  {s.isCustom && <><em>Custom</em><button type="button" className="del" title={`Delete ${s.name}`} aria-label={`Delete ${s.name}`} onClick={() => remove(s)}><Ic n="trash" size={12} /></button></>}
                </div>))}
              <button type="button" className="bcx-custom" onClick={() => setCustom(true)}><Ic n="plus" size={13} /> Create Custom Size <Ic n="info" size={12} /></button>
            </div>
          </div>
          <div>
            {title(3, 'Print On Label')}
            <div className="bcx-toggles">
              {toggles.map(([k, l, sub]) => (
                <button key={k} type="button" role="switch" aria-checked={!!settings[k]} onClick={() => upd({ [k]: !settings[k] })}>
                  <span><b>{l}</b><small>{sub}</small></span><i className={settings[k] ? 'on' : ''} />
                </button>))}
            </div>
          </div>
        </div>
        <div className="bcx-foot"><button type="button" className="bcx-btn solid wide" onClick={onClose}><Ic n="check" size={14} /> Done</button></div>
      </aside>
      {custom && <CustomSizeModal onClose={() => setCustom(false)} onCreated={s => upd({ selectedSizeId: s.id })} />}
    </div>, document.body);
}

export function CustomSizeModal({ onClose, onCreated }) {
  const [f, setF] = useState({ name: '', perRow: 1, w: '50', h: '38', gap: '2', vgap: '0' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEscape(onClose);
  const n = Number(f.perRow), w = parseFloat(f.w) || 50, h = parseFloat(f.h) || 25, gap = parseFloat(f.gap) || 2;
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const save = async e => {
    e.preventDefault(); setErr('');
    const name = f.name.trim(), wv = parseFloat(f.w), hv = parseFloat(f.h);
    if (!name) return setErr('Please enter a custom size name');
    const all = getAllLabelSizes();
    if (all.some(s => s.name.trim().toLowerCase() === name.toLowerCase())) return setErr(`A label size with the name "${name}" already exists. Please choose a distinct name.`);
    if (!(wv > 0) || !(hv > 0)) return setErr('Please enter valid width and height dimensions in mm');
    const same = all.find(s => s.widthMm === wv && s.heightMm === hv && s.labelsPerRow === n);
    if (same) return setErr(`A label size with dimensions ${wv} × ${hv} mm (${n} per row) already exists: "${same.name}".`);
    setBusy(true);
    try { const s = await createCustomSize({ name, labelsPerRow: n, widthMm: wv, heightMm: hv, horizontalGapMm: parseFloat(f.gap) || 0, verticalGapMm: Math.max(0, parseFloat(f.vgap) || 0) }); onCreated(s); onClose() }
    catch (x) { setErr(x.message) } finally { setBusy(false) }
  };
  return createPortal(
    <div className="bcx bcx-ov top" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="bcx-win mid" role="dialog" aria-modal="true" aria-label="Create Custom Size">
        <div className="bcx-head"><div className="bcx-ht"><h3>Create Custom Size</h3></div><button type="button" className="bcx-ib" aria-label="Close" onClick={onClose}><Ic n="x" /></button></div>
        <form onSubmit={save} className="bcx-form">
          <div className="bcx-fbody">
            <p className="bcx-note"><Ic n="info" size={15} /><span>For best results in generic flow, configure labels in Printer Settings as well</span></p>
            {err && <p className="bcx-err" role="alert">{err}</p>}
            <div className="bcx-cs">
              <div className="bcx-cs-fields">
                <label className="bcx-f"><span>Custom Size Name</span><input autoFocus required placeholder="e.g. custom 50x38" value={f.name} onChange={set('name')} /></label>
                <label className="bcx-f"><span>Labels Per Row</span><select value={f.perRow} onChange={set('perRow')}>{[1, 2, 3].map(x => <option key={x} value={x}>{x}</option>)}</select></label>
                <label className="bcx-f"><span>Label Width (mm)</span><input type="number" step="0.1" required value={f.w} onChange={set('w')} /></label>
                <label className="bcx-f"><span>Label Height (mm)</span><input type="number" step="0.1" required value={f.h} onChange={set('h')} /></label>
                <label className="bcx-f"><span>Horizontal Gap (mm)</span><input type="number" step="0.1" value={f.gap} onChange={set('gap')} /><small>ℹ Use 0 when label size is configured in printer settings</small></label>
                <label className="bcx-f"><span>Row Gap / Space Between Rows (mm)</span><input type="number" step="0.1" min="0" value={f.vgap} onChange={set('vgap')} /><small>ℹ Die-cut gap between rows on the roll. Keep 0 if your printer detects the gap itself</small></label>
              </div>
              <div className="bcx-cs-prev">
                <span>Preview ({n})</span>
                <div>
                  {Array.from({ length: n }, (_, i) => (
                    <div key={i} className="bcx-cs-lbl" style={{ width: n === 1 ? 150 : n === 2 ? 105 : 80 }}>
                      {i === 0 && <><i className="v">{h}mm</i><i className="w">{w}mm</i></>}
                      <b>Header</b><u /><code>Item Code</code><small>Line 1</small><small>Line 2</small>
                    </div>))}
                  {n > 1 && gap > 0 && <em>Gap: {gap}mm</em>}
                </div>
              </div>
            </div>
          </div>
          <div className="bcx-foot end"><button type="button" className="bcx-btn" onClick={onClose}>Cancel</button><button className="bcx-btn solid" disabled={busy}>{busy ? 'Saving…' : 'Save Custom Size'}</button></div>
        </form>
      </div>
    </div>, document.body);
}

// Print preview of every label, one card per printed label, then print.
export function SheetPreviewModal({ items, size, onClose, onPrint }) {
  const labels = items.filter(i => i.selected).flatMap(it => Array.from({ length: Math.max(1, it.noOfLabels || 1) }, () => it));
  const k = Math.min(4.8, 195 / size.widthMm), cw = Math.max(130, Math.round(size.widthMm * k)), ch = Math.max(85, Math.round(size.heightMm * k));
  const s = labels.length === 1 ? '' : 's';
  useEscape(onClose);
  return createPortal(
    <div className="bcx bcx-ov top" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="bcx-win big" role="dialog" aria-modal="true" aria-label="Print Preview">
        <div className="bcx-head">
          <span className="bcx-badge"><Ic n="eye" size={19} /></span>
          <div className="bcx-ht"><small>Label Studio</small><h3>Print Preview</h3></div>
          <span className="bcx-pill">{labels.length} label{s} · {size.widthMm} × {size.heightMm} mm</span>
          <button type="button" className="bcx-ib" aria-label="Close" onClick={onClose}><Ic n="x" /></button>
        </div>
        <div className="bcx-sheet">
          {labels.map((l, i) => (
            <figure key={`${l.id}-${i}`}>
              <figcaption>Page {i + 1}</figcaption>
              <Sticker width={cw} height={ch} header={l.header} code={l.barcodeValue} lines={[{ key: 'l1', text: l.line1, cls: 'n' }, { key: 'l2', text: l.line2, cls: 's' }, { key: 'l3', text: l.line3, cls: 'p' }, { key: 'l4', text: l.line4, cls: 'x' }]} />
            </figure>))}
        </div>
        <div className="bcx-foot between">
          <span className="bcx-ready">{labels.length} page{s} ready to print · {size.name}</span>
          <div><button type="button" className="bcx-btn" onClick={onClose}>Close</button><button type="button" className="bcx-btn solid" onClick={() => { onClose(); onPrint() }}><Ic n="printer" size={15} /> Print Labels</button></div>
        </div>
      </div>
    </div>, document.body);
}
