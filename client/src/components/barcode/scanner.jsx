import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Ic, useEscape } from './BarcodeParts';
import { api } from '../../lib/api';
import { normalizeBarcode, BRAND } from '../../lib/barcode';

export const SCAN_EVENT = 'scope13:scan';

// Web Audio beep: a short high note for a good scan, a low buzz for a failed one.
export function beep(ok = true) {
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = new C(), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = ok ? 'sine' : 'square'; o.frequency.setValueAtTime(ok ? 1800 : 300, ctx.currentTime);
    g.gain.setValueAtTime(0.15, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + (ok ? 0.08 : 0.25));
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + (ok ? 0.08 : 0.25));
  } catch { /* audio is restricted until the first tap */ }
}

// Hardware (keyboard-wedge) scanners "type" the code very fast and finish with Enter. This tells that burst apart from a person typing
// (under ~45 ms between keys, at least 4 characters), removes the injected text from the field it landed in, and hands the code over.
export function useHardwareScanner(onScan, enabled = true) {
  const buf = useRef({ code: '', last: 0, input: null });
  const cb = useRef(onScan); cb.current = onScan;
  useEffect(() => {
    if (!enabled) return;
    const down = e => {
      const now = Date.now(), diff = now - buf.current.last, t = e.target;
      const field = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (e.key === 'Enter') {
        const code = buf.current.code.trim();
        if (code.length >= 4 && diff < 150) {
          e.preventDefault(); e.stopPropagation();
          const el = buf.current.input;
          if (field && el && el.value && el.value.endsWith(code)) { const proto = Object.getPrototypeOf(el); Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, el.value.slice(0, -code.length)); el.dispatchEvent(new Event('input', { bubbles: true })) }
          buf.current = { code: '', last: 0, input: null };
          cb.current(normalizeBarcode(code)); return;
        }
        buf.current = { code: '', last: 0, input: null }; return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (diff > 45) buf.current = { code: e.key, last: now, input: field ? t : null };
        else { buf.current.code += e.key; buf.current.last = now; if (field) buf.current.input = t }
      }
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, [enabled]);
}

export const lookup = code => api('/admin/barcodes/lookup?code=' + encodeURIComponent(code));

// Camera scanner (phones and laptops): decodes barcodes with ZXing and stops every camera track when closed.
function CameraScanner({ onCode, onClose }) {
  const video = useRef(), controls = useRef(), stream = useRef();
  const [devices, setDevices] = useState([]); const [deviceId, setDeviceId] = useState(''); const [err, setErr] = useState('');
  const stop = useCallback(() => {
    try { controls.current?.stop() } catch { /* already stopped */ } controls.current = null;
    const s = stream.current || video.current?.srcObject; try { s?.getTracks().forEach(t => { t.stop(); t.enabled = false }) } catch { /* ignore */ }
    stream.current = null; if (video.current) video.current.srcObject = null;
  }, []);
  const close = useCallback(() => { stop(); onClose() }, [stop, onClose]);
  useEscape(close);
  useEffect(() => {
    let alive = true; const reader = new BrowserMultiFormatReader();
    BrowserMultiFormatReader.listVideoInputDevices().then(d => { if (!alive) return; setDevices(d); if (!deviceId) { const back = d.find(x => /back|rear|environment/i.test(x.label)); if (back) setDeviceId(back.deviceId) } }).catch(() => {});
    reader.decodeFromVideoDevice(deviceId || undefined, video.current, r => { if (alive && r?.getText()) { stop(); onCode(r.getText()) } })
      .then(c => { if (!alive) c.stop(); else { controls.current = c; stream.current = video.current?.srcObject } })
      .catch(() => alive && setErr('Camera access denied or unavailable'));
    return () => { alive = false; stop() };
  }, [deviceId]); // eslint-disable-line
  return createPortal(
    <div className="bcx bcx-ov" onMouseDown={e => e.target === e.currentTarget && close()}>
      <div className="bcx-win small" role="dialog" aria-modal="true" aria-label="Camera Barcode Scanner">
        <div className="bcx-head"><span className="bcx-badge"><Ic n="camera" size={17} /></span><div className="bcx-ht"><h3>Camera Barcode Scanner</h3></div><button type="button" className="bcx-ib" aria-label="Close" onClick={close}><Ic n="x" /></button></div>
        <div className="bcx-cam">
          <div><video ref={video} muted playsInline /><u /><s /></div>
          {err && <p className="bcx-err" role="alert">{err}</p>}
          {devices.length > 1 && <select aria-label="Camera" value={deviceId} onChange={e => setDeviceId(e.target.value)}>{devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}</select>}
          <p>Align the red line with the barcode sticker on the product</p>
        </div>
      </div>
    </div>, document.body);
}

// Scan bar for the billing screen: hardware scanner, typed/pasted code, or camera.
export function BarcodeScannerInput({ onItem }) {
  const [val, setVal] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [added, setAdded] = useState(''); const [cam, setCam] = useState(false);
  const timer = useRef();
  const process = useCallback(async raw => {
    const code = normalizeBarcode(raw); if (!code) return;
    setBusy(true); setErr('');
    try {
      const r = await lookup(code);
      if (!r.found) { beep(false); return setErr(`Barcode "${code}" not recognized in ${BRAND} catalog`) }
      const it = r.item;
      const name = `${it.name}${it.size ? ` (${[it.size, it.color !== 'Default' ? it.color : ''].filter(Boolean).join(' / ')})` : ''}`;
      if (!it.sellable) { beep(false); return setErr(`${name} is not on sale`) }
      if (it.stock <= 0) { beep(false); return setErr(`"${name}" is out of stock`) }
      beep(true); setAdded(name); onItem(it); setVal('');
      clearTimeout(timer.current); timer.current = setTimeout(() => setAdded(''), 3500);
    } catch (e) { beep(false); setErr(e.message || 'Failed to scan barcode') } finally { setBusy(false) }
  }, [onItem]);
  useHardwareScanner(process);
  // a scan from another admin page that redirected here
  useEffect(() => { const h = e => process(e.detail); addEventListener(SCAN_EVENT, h); return () => removeEventListener(SCAN_EVENT, h) }, [process]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div className="bcx bcx-scan">
      <form onSubmit={e => { e.preventDefault(); if (val.trim()) process(val) }}>
        <span className="bcx-sico"><Ic n="scanline" size={14} /></span>
        <input value={val} disabled={busy} placeholder="Scan or type a barcode / product code" aria-label="Scan or type a barcode" onChange={e => setVal(e.target.value)} />
        {val && <button className="bcx-sadd" disabled={busy}>{busy ? '...' : 'Add'}</button>}
        <button type="button" className="bcx-scam" title="Scan with camera" aria-label="Scan with camera" onClick={() => setCam(true)}><Ic n="camera" size={13} /><span>Camera</span></button>
      </form>
      {added && <p className="bcx-toast ok" role="status"><Ic n="spark" size={13} />Added: <b>{added}</b> (+1 qty)</p>}
      {err && <p className="bcx-toast bad" role="alert"><Ic n="alert" size={13} />{err}</p>}
      {cam && <CameraScanner onClose={() => setCam(false)} onCode={c => { setCam(false); process(c) }} />}
    </div>
  );
}

// A scan on any admin page other than Billing: offer to jump to Billing and add it there.
export function GlobalScanListener() {
  const nav = useNavigate(); const loc = useLocation();
  const [pending, setPending] = useState(null);
  const onBilling = loc.pathname === '/admin/billing' || loc.pathname.startsWith('/admin/billing') && !loc.pathname.includes('/inventory') && !loc.pathname.includes('/settings');
  useHardwareScanner(code => setPending(code), !onBilling);
  if (!pending) return null;
  const go = () => { const c = pending; setPending(null); nav('/admin/billing'); setTimeout(() => dispatchEvent(new CustomEvent(SCAN_EVENT, { detail: c })), 900) };
  const close = () => setPending(null);
  return createPortal(
    <div className="bcx bcx-ov" onMouseDown={e => e.target === e.currentTarget && close()}>
      <div className="bcx-win tiny" role="dialog" aria-modal="true" aria-label="Barcode Scanned">
        <div className="bcx-head"><span className="bcx-badge"><Ic n="scan" size={20} /></span><div className="bcx-ht"><h3>Barcode Scanned</h3><code>{pending}</code></div><button type="button" className="bcx-ib" aria-label="Close" onClick={close}><Ic n="x" /></button></div>
        <div className="bcx-redir">
          <p className="bcx-amber"><Ic n="alert" size={17} /><span>A barcode was scanned with the hardware reader while you are on another section.</span></p>
          <p>Would you like to switch to the <b>Billing Panel</b> and add this item to the order?</p>
        </div>
        <div className="bcx-foot end"><button type="button" className="bcx-btn" onClick={close}>Cancel</button><button type="button" className="bcx-btn solid" onClick={go}><Ic n="cart" size={14} /> Go to Billing</button></div>
      </div>
    </div>, document.body);
}
