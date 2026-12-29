import { useEffect, useRef, useState } from 'react';
import { api, uploadImage } from '../lib/api';
import { useApp } from '../context/App';

// Upload / remove the shop logo: website header and footer, sign-in card, admin menu, browser tab, bills and coupons.
export default function LogoCard() {
  const { toast, loadSite } = useApp();
  const [b, setB] = useState(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState(); const input = useRef();
  useEffect(() => { api('/store').then(s => setB(s.branding)).catch(e => setErr(e.message)) }, []);
  const save = async logo => {
    setBusy(true); setErr();
    try { const out = await api('/admin/settings/branding', { method: 'PUT', body: { ...b, logo } }); setB(out); loadSite(); toast(logo ? 'Logo updated.' : 'Logo removed.') }
    catch (e) { setErr(e.message) } finally { setBusy(false) }
  };
  const pick = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    setBusy(true); setErr();
    try { const up = await uploadImage(f, null, true); await save(up.url) } catch (x) { setErr(x.message); setBusy(false) }
  };
  return (
    <section className="dpos-card"><h2>Logo</h2>
      <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="dpos-logo-prev">{b?.logo ? <img src={b.logo} alt="Current logo" /> : <span className="muted small">No logo</span>}</div>
        <div style={{ display: 'grid', gap: 8 }}>
          <p className="sub" style={{ maxWidth: 440 }}>Your logo shows on bills and coupons, in the website header and footer, on the sign-in page, in this admin menu and on the browser tab. A clear PNG works best.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="dpos-btn" disabled={busy || !b} onClick={() => input.current.click()}>{busy ? 'Saving…' : b?.logo ? 'Replace logo' : 'Upload logo'}</button>
            {b?.logo && <button type="button" className="dpos-btn danger" disabled={busy} onClick={() => confirm('Remove the logo? Bills will print without one, and the website will show the SCOPE 13 lettering.') && save(null)}>Remove</button>}
          </div>
          <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={pick} />
          {err && <p className="dpos-err" role="alert">{err}</p>}
        </div>
      </div>
    </section>
  );
}
