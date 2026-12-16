import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { inr } from '../lib/format';
import '../coupon.css';

const dmy = d => d ? String(d).slice(0, 10).split('-').reverse().join('-') : '';

// The public coupon card (/coupon/CODE): what a customer receives on WhatsApp, drawn as a SCOPE 13 invitation pass. "Download image" and
// "Download PDF" save the card exactly as it looks on screen (the page is pictured). ?print=1 downloads the PDF straight away.
export default function CouponCard() {
  const { code } = useParams(); const [copied, setCopied] = useState(false); const [d, setD] = useState(null); const [err, setErr] = useState(); const [busy, setBusy] = useState(''); const page = useRef();
  useEffect(() => { api('/coupon/' + encodeURIComponent(code)).then(setD).catch(e => setErr(e.status === 404 ? 'This coupon could not be found.' : e.message)) }, [code]);
  useEffect(() => { if (d && new URLSearchParams(location.search).get('print') === '1') setTimeout(() => pdfRef.current?.(), 600) }, [d]);
  const pdfRef = useRef();
  if (err) return <div className="pc-page"><p className="pc-foot">{err}</p></div>;
  if (!d) return <div className="pc-page" />;
  const c = d.coupon, percent = c.discountType === 'percent';
  const amount = percent ? `${c.discountValue}%` : inr(c.discountValue);
  const rules = [c.minOrder ? `Valid on purchases of ${inr(c.minOrder)} or more` : 'No minimum purchase', ...(c.sentOnly ? ['Only for the mobile number it was sent to'] : []), 'Discount applies to the item value only'];
  const save = async kind => {
    if (busy || !page.current) return; setBusy(kind);
    try {
      const { toPng } = await import('html-to-image');
      await document.fonts?.ready;
      const el = page.current; el.classList.add('pc-snap'); // the card only: no full-screen height, no buttons
      let img, w, h;
      try {
        w = el.offsetWidth; h = el.offsetHeight;
        await toPng(el, { pixelRatio: 1 }); // first pass warms up fonts and pictures (Safari leaves them out otherwise)
        img = await toPng(el, { pixelRatio: 3 });
      } finally { el.classList.remove('pc-snap') }
      if (kind === 'png') { const a = document.createElement('a'); a.href = img; a.download = `coupon-${c.code}.png`; document.body.appendChild(a); a.click(); a.remove() }
      else {
        const { jsPDF } = await import('jspdf');
        const pdf = new jsPDF({ orientation: w > h ? 'landscape' : 'portrait', unit: 'px', format: [w, h], hotfixes: ['px_scaling'] });
        pdf.addImage(img, 'PNG', 0, 0, w, h, undefined, 'FAST'); pdf.save(`coupon-${c.code}.pdf`);
      }
    } catch { window.print() } finally { setBusy('') }
  };
  pdfRef.current = () => save('pdf');
  const copy = async () => { try { await navigator.clipboard.writeText(c.code); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { window.prompt('Copy this code', c.code) } };
  return (
    <div className="pc-page">
      <div className="pc-wrap" ref={page}>
        <article className="pc-pass">
          <header className="pc-head">
            {d.shop.logo ? <img className="pc-logo" src={d.shop.logo} alt="" crossOrigin="anonymous" onError={e => { e.currentTarget.style.display = 'none' }} /> : <b>{(d.shop.name || 'SCOPE 13').toUpperCase()}</b>}
            <span>Private invitation</span>
          </header>
          <div className="pc-art" aria-hidden="true">
            <i className="pc-ring" />
            <img className="pc-mark" src="/images/scope13-wordmark.webp" alt="" />
            <img className="pc-model" src="/images/scope13-hero-2.webp" alt="" />
            <em>A clothing era</em>
          </div>
          <div className="pc-value">
            <p>A gift for you</p>
            <h1 className={amount.length > 5 ? 'long' : ''}>{amount}<small>OFF</small></h1>
            <span>on your next purchase</span>
          </div>
          <div className="pc-cut" aria-hidden="true" />
          <div className="pc-stub">
            <p className="pc-lab">Your private code</p>
            <div className={`pc-code ${c.code.length > 12 ? 'long' : ''}`}>{c.code}</div>
            <dl>
              <div><dt>Valid till</dt><dd>{c.expiresOn ? dmy(c.expiresOn) : 'No expiry'}</dd></div>
              <div><dt>Redeem</dt><dd>In store &amp; online</dd></div>
            </dl>
            <ul className="pc-rules">{rules.map(r => <li key={r}>{r}</li>)}</ul>
            {!c.active && <p className="pc-warn">This coupon is not active at the moment.</p>}
            <p className="pc-sign">Contemporary menswear · Madurai{d.shop.phone ? ` · ${d.shop.phone}` : ''}</p>
          </div>
        </article>
      </div>
      <div className="pc-acts">
        <button type="button" className="pc-solid" onClick={() => save('png')} disabled={!!busy}>{busy === 'png' ? 'Preparing image…' : 'Download image'}</button>
        <button type="button" onClick={() => save('pdf')} disabled={!!busy}>{busy === 'pdf' ? 'Preparing PDF…' : 'Download PDF'}</button>
        <button type="button" onClick={copy}>{copied ? 'Code copied ✓' : 'Copy code'}</button>
        <a href="/shop">Shop now</a>
      </div>
    </div>
  );
}
