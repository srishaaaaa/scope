import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../lib/api';
import { useApp } from '../../context/App';
import { inr } from '../../lib/format';
import { BRAND, getStoredBarcodeSettings, newItemCode, normalizeBarcode, printLabels, isValidBarcodeValue } from '../../lib/barcode';
import { BarcodeSettingsDrawer, SheetPreviewModal, Sticker, Ic, useLabelSizes, useEscape } from './BarcodeParts';

export const vName = v => [v.size, v.color && v.color !== 'Default' ? v.color : null].filter(Boolean).join(' / ');

// Barcode Generator: pick an item (each size / colour is its own entry), give it a code, queue it, then generate + print.
// Generating saves the code against the item and, if ticked, receives that many pieces into stock in the same step.
export default function CreateBarcodeModal({ products, preselect, onClose, onDone }) {
  const { toast } = useApp();
  const sizes = useLabelSizes();
  const [settings, setSettings] = useState(getStoredBarcodeSettings());
  const [drawer, setDrawer] = useState(false); const [preview, setPreview] = useState(false);
  const [updateStock, setUpdateStock] = useState(false);
  const [assigned, setAssigned] = useState(null); // variantId -> barcode already saved
  const [sel, setSel] = useState(null); const [search, setSearch] = useState(''); const [open, setOpen] = useState(false);
  const [code, setCode] = useState(''); const [labels, setLabels] = useState('1');
  const [header, setHeader] = useState(BRAND); const [l1, setL1] = useState(''); const [l2, setL2] = useState(''); const [l3, setL3] = useState('Discount: 0%'); const [l4, setL4] = useState('');
  const [queue, setQueue] = useState([]); const [msg, setMsg] = useState(null); const [busy, setBusy] = useState(false);
  const box = useRef();
  const size = sizes.find(s => s.id === settings.selectedSizeId) || sizes[0];

  useEffect(() => { api('/admin/barcodes?limit=500').then(r => setAssigned(Object.fromEntries(r.filter(x => x.isActive).map(x => [x.variantId, x.barcodeValue])))).catch(() => setAssigned({})) }, []);
  useEscape(onClose, !drawer && !preview);
  useEffect(() => { const c = e => box.current && !box.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', c); return () => document.removeEventListener('mousedown', c) }, []);
  useEffect(() => { const was = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = was } }, []);

  const options = useMemo(() => (products || []).flatMap(p => (p.variants || []).map(v => {
    const vn = vName(v);
    return { key: `${p.id}:${v.id}`, productId: p.id, variantId: v.id, productName: p.name, variantName: vn, name: vn ? `${p.name} (${vn})` : p.name,
      category: p.category || '', price: v.priceOverride ?? p.price, stock: v.stock, barcode: assigned?.[v.id] || '' };
  })), [products, assigned]);
  const picked = sel && options.find(o => o.key === sel);
  const queuedFor = o => o && queue.find(q => q.variantId === o.variantId);

  const pick = o => {
    setSel(o.key); setSearch(o.name); setOpen(false); setMsg(null); setLabels('1');
    const q = queuedFor(o); // already queued: bring its values back, the fields here are the only place to edit it
    if (q) { setCode(q.barcodeValue); setHeader(q.header); setL1(q.line1); setL2(q.line2); setL3(q.line3); setL4(q.line4); return }
    setCode(o.barcode || newItemCode()); setL1(o.name); setL2(o.category);
    setL3(settings.showDiscount ? 'Discount: 0%' : `Price: ${inr(o.price)}`);
  };
  // Opened from an inventory row: reuse the existing code and default the label count to the stock on hand.
  const done = useRef(null);
  const preKey = preselect ? `${preselect.productId}:${preselect.variantId}` : null;
  useEffect(() => {
    if (!preKey || !assigned || done.current === preKey) return;
    const o = options.find(x => x.key === preKey);
    if (o) { done.current = preKey; pick(o); setLabels(String(Math.max(1, o.stock || 0))) }
  }, [preKey, assigned, options]); // eslint-disable-line react-hooks/exhaustive-deps

  const existing = picked?.barcode || null;
  const blocked = Boolean(existing) && sel !== preKey; // reprinting from the stock row is allowed
  const count = Math.max(0, parseInt(labels || '0', 10) || 0);
  const chosen = queue.filter(q => q.selected); const total = chosen.reduce((n, q) => n + q.noOfLabels, 0);
  const patch = (id, p) => setQueue(q => q.map(x => x.id === id ? { ...x, ...p } : x));
  const term = search.trim().toLowerCase();
  const list = useMemo(() => options.filter(o => !term || (picked && search === picked.name) || o.name.toLowerCase().includes(term) || o.barcode.toLowerCase().includes(term)).slice(0, 80), [options, term, search, picked]);

  const add = () => {
    if (!picked) return setMsg({ t: 'err', x: 'Please select an item first' });
    if (blocked) return setMsg({ t: 'err', x: `Barcode already exists for this item (${existing}). Please check in Stock Management.` });
    const c = normalizeBarcode(code);
    if (!c) return setMsg({ t: 'err', x: 'Item Code / Barcode is required' });
    if (!isValidBarcodeValue(c)) return setMsg({ t: 'err', x: 'A barcode is 4 to 32 letters, numbers, dashes or underscores' });
    const mine = queuedFor(picked);
    const dup = queue.find(q => q.barcodeValue === c && q !== mine);
    if (dup) return setMsg({ t: 'err', x: `Barcode ${c} is already used for ${dup.productName} in the queue. Click "Assign Code" for a fresh one.` });
    const row = { productId: picked.productId, productName: picked.productName, variantId: picked.variantId, variantName: picked.variantName, barcodeValue: c, priceText: inr(picked.price),
      noOfLabels: Math.max(1, count), header: header.trim(), line1: l1.trim(), line2: l2.trim(), line3: l3.trim(), line4: l4.trim() };
    // a second add of the same item updates its row (and keeps its tick) instead of duplicating it
    setQueue(q => mine ? q.map(x => x.id === mine.id ? { ...x, ...row } : x) : [...q, { ...row, id: `${Date.now()}${Math.random()}`, selected: true }]);
    setLabels('1'); setMsg(null);
  };

  const generate = async () => {
    if (!chosen.length) return setMsg({ t: 'err', x: 'Please add and select at least one item to generate barcodes' });
    setBusy(true); setMsg(null);
    try {
      for (const it of chosen) {
        await api('/admin/barcodes/receive', { method: 'POST', body: { variantId: it.variantId, quantity: updateStock ? it.noOfLabels : 0, customBarcode: it.barcodeValue, note: updateStock ? `Barcode Generator (${it.noOfLabels} labels)` : 'Barcode assigned' } });
        setAssigned(a => ({ ...a, [it.variantId]: it.barcodeValue }));
      }
      const text = `Successfully generated barcodes for ${chosen.length} items (${total} labels)${updateStock ? ' and updated stock' : ''}!`;
      setMsg({ t: 'ok', x: text }); toast(text); onDone?.(); setPreview(true);
    } catch (e) { setMsg({ t: 'err', x: e.message || 'Failed to receive stock with barcodes' }) } finally { setBusy(false) }
  };

  const scale = Math.min(230 / size.widthMm, 150 / size.heightMm);
  const perRow = size.labelsPerRow || 1;
  const field = (label, value, setter, ph) => <label className="bcx-f"><span>{label}</span><input value={value} placeholder={ph} onChange={e => setter(e.target.value)} /></label>;

  return createPortal(
    <div className="bcx bcx-ov" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="bcx-win gen" role="dialog" aria-modal="true" aria-label="Barcode Generator">
        <div className="bcx-head plain">
          <span className="bcx-badge"><Ic n="scan" size={19} /></span>
          <div className="bcx-ht"><h3>Barcode Generator</h3><p>Design, queue and print product labels</p></div>
          <button type="button" className="bcx-pill click" title="Barcode Settings" onClick={() => setDrawer(true)}><Ic n="printer" size={12} />{settings.printerType === 'label' ? 'Label Printer' : 'A4 Printer'}<s />{size.widthMm}×{size.heightMm} mm</button>
          <button type="button" className="bcx-ib" title="Barcode Settings" aria-label="Barcode settings" onClick={() => setDrawer(true)}><Ic n="gear" /></button>
          <button type="button" className="bcx-ib" aria-label="Close" onClick={onClose}><Ic n="x" /></button>
        </div>
        {msg && <div className={`bcx-status ${msg.t}`} role={msg.t === 'err' ? 'alert' : 'status'}><span><Ic n={msg.t === 'ok' ? 'check' : 'alert'} size={15} />{msg.x}</span><button type="button" aria-label="Dismiss" onClick={() => setMsg(null)}>✕</button></div>}

        <div className="bcx-work">
          <div className="bcx-grid">
            <aside className="bcx-studio">
              <div>
                <div className="bcx-row"><h4>Live Label</h4><span className="bcx-mm">{size.widthMm} × {size.heightMm} mm</span></div>
                <div className="bcx-stage">
                  <Sticker width={Math.max(140, Math.round(size.widthMm * scale))} height={Math.max(90, Math.round(size.heightMm * scale))} header={settings.showCompanyName ? header || BRAND : ''} code={code || `${BRAND_CODE}0000000`}
                    lines={[{ key: 'n', text: settings.showItemName ? l1 || picked?.name || 'Item Name' : '', cls: 'n' }, { key: 'l2', text: l2, cls: 's' }, { key: 'p', text: settings.showSalePrice ? l3 || (settings.showDiscount ? 'Discount: 0%' : 'Price: ₹0') : '', cls: 'p' }, { key: 'l4', text: l4, cls: 'x' }]} />
                  <p>{settings.printerType === 'label' ? `Thermal roll · ${perRow > 1 ? `${perRow} labels per row` : '1 label per row'}` : 'Regular printer · A4 sheet layout'}</p>
                </div>
                <div className="bcx-stats">{[['Labels', count], ['In Queue', queue.length], ['To Print', total]].map(([k, v]) => <div key={k}><b>{v}</b><small>{k}</small></div>)}</div>
                <button type="button" className={`bcx-btn wide ${blocked ? 'warn' : 'solid'}`} onClick={add}><Ic n="plus" size={15} /> {blocked ? 'Barcode Already Exists' : 'Add to Print Queue'}</button>
              </div>
            </aside>

            <div className="bcx-main">
              <section className="bcx-card">
                <div className="bcx-ch"><h3><Ic n="box" size={14} /> Product</h3>{picked && <span className="bcx-chip">{picked.name}</span>}</div>
                {blocked && <div className="bcx-exists"><Ic n="alert" size={18} /><div><p>Barcode already exists for this item: <code>{existing}</code></p><small>Barcode already exists. Please check in Stock Management to view, print, or manage this SKU.</small></div></div>}
                <div className="bcx-two">
                  <div className="bcx-f bcx-dd" ref={box}><span>Item Name <em>*</em></span>
                    <div className="bcx-ddi" onClick={() => setOpen(true)}><input value={search} placeholder="Enter / Select Item Name" aria-label="Item name" onFocus={() => setOpen(true)} onChange={e => { setSearch(e.target.value); setOpen(true) }} /><Ic n="chevron" size={14} /></div>
                    {open && <ul className="bcx-menu">{list.length ? list.map(o => (
                      <li key={o.key}><button type="button" onClick={() => pick(o)}>
                        <span><b>{o.name}</b><i className={o.barcode ? 'has' : 'none'}>{o.barcode ? `Barcode: ${o.barcode}` : 'No Barcode'}</i><small>{o.category || 'General'}</small></span>
                        <span><b>{inr(o.price)}</b><small>Stock: {o.stock}</small></span></button></li>)) : <li className="none">No matching products found.</li>}</ul>}
                  </div>
                  <label className="bcx-f"><span>Item Code <em>*</em></span><div className="bcx-code"><input value={code} placeholder="Enter Item Code" onChange={e => setCode(e.target.value)} /><button type="button" className="bcx-btn tint" onClick={() => setCode(newItemCode())}>Assign Code</button></div></label>
                </div>
              </section>

              <section className="bcx-card">
                <div className="bcx-ch"><h3><Ic n="text" size={14} /> Label Text</h3></div>
                <div className="bcx-count">
                  <div className="bcx-f"><span>No of Labels <em>*</em></span><div className="bcx-step">
                    <button type="button" aria-label="Fewer labels" onClick={() => setLabels(String(Math.max(1, count - 1)))}><Ic n="minus" size={13} /></button>
                    <input inputMode="numeric" aria-label="Number of labels" placeholder="1" value={labels} onChange={e => setLabels(e.target.value.replace(/[^0-9]/g, ''))} />
                    <button type="button" aria-label="More labels" onClick={() => setLabels(String(count + 1))}><Ic n="plus" size={13} /></button></div></div>
                  {field('Header', header, setHeader, 'Enter Header')}
                </div>
                <div className="bcx-two">{field('Line 1', l1, setL1, 'Enter Line 1')}{field('Line 2', l2, setL2, 'Enter Line 2')}{field('Line 3', l3, setL3, 'Enter Line 3')}{field('Line 4', l4, setL4, 'Enter Line 4')}</div>
              </section>

              <section className="bcx-card flush">
                <div className="bcx-ch"><h3><Ic n="list" size={14} /> Print Queue <span className="bcx-chip">{queue.length}</span></h3>
                  {queue.length > 0 && <label className="bcx-all"><input type="checkbox" checked={queue.every(q => q.selected)} onChange={e => setQueue(q => q.map(x => ({ ...x, selected: e.target.checked })))} /> Select all</label>}</div>
                {!queue.length ? (
                  <div className="bcx-empty"><span><Ic n="spark" size={20} /></span><b>Your print queue is empty</b><p>Pick a product, set the label count and tap “Add to Print Queue”.</p></div>
                ) : (<>
                  <div>{queue.map(q => (
                    <div key={q.id} className={`bcx-q ${q.selected ? '' : 'off'}`}>
                      <div className="bcx-qh">
                        <input type="checkbox" aria-label={`Select ${q.productName}`} checked={q.selected} onChange={e => patch(q.id, { selected: e.target.checked })} />
                        <span className="bcx-ini">{q.productName.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()}</span>
                        <div><b>{q.productName}</b><code>{q.barcodeValue}{q.variantName ? ` · ${q.variantName}` : ''}</code></div>
                        <em>Labels</em><strong>{q.noOfLabels}</strong>
                      </div>
                      <div className="bcx-qf">{['header', 'line1', 'line2', 'line3', 'line4'].map(k => <span key={k} title={q[k] || undefined} className={q[k] ? '' : 'ph'}>{q[k] || (k === 'header' ? 'Header' : `Line ${k.slice(-1)}`)}</span>)}</div>
                    </div>))}</div>
                  <div className="bcx-sum"><span><Ic n="info" size={14} /> {total} labels needed</span><span>{chosen.length} of {queue.length} selected</span></div>
                </>)}
              </section>
            </div>
          </div>
        </div>

        <div className="bcx-foot between">
          <button type="button" className="bcx-btn" onClick={onClose}>Close</button>
          <div>
            <label className="bcx-us" title="Check this to automatically increase stock by the number of labels printed."><input type="checkbox" checked={updateStock} onChange={e => setUpdateStock(e.target.checked)} /> <span className="l">Update Stock</span><span className="s">Stock+</span></label>
            {queue.length > 0 && <button type="button" className="bcx-btn line" onClick={() => setPreview(true)}>Preview</button>}
            <button type="button" className="bcx-btn solid" disabled={busy || !chosen.length} onClick={generate}>{busy ? <span>Generating...</span> : <><Ic n="printer" size={14} /><span className="l">Generate &amp; Print ({total})</span><span className="s">Print ({total})</span></>}</button>
          </div>
        </div>
      </div>
      {drawer && <BarcodeSettingsDrawer settings={settings} onChange={setSettings} onClose={() => setDrawer(false)} />}
      {preview && <SheetPreviewModal items={queue} size={size} onClose={() => setPreview(false)} onPrint={() => printLabels(chosen, size, settings)} />}
    </div>, document.body);
}
const BRAND_CODE = 'S13';
