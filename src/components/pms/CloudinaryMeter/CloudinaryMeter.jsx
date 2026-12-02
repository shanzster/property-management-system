import { useEffect, useState } from 'react';
import Panel from '../Panel/Panel';
import { mediaUsage } from '../../../services/media';
import './CloudinaryMeter.css';

const mb = (n) => (n == null ? '—' : `${Math.round(n / 1048576)} MB`);
const gb = (n) => (n == null ? '—' : n < 0.1 ? `${Math.round(n * 1024)} MB` : `${n.toFixed(2)} GB`);

/**
 * How much of the Cloudinary plan this month has used, and the per-file caps
 * that refuse an upload. Green under 70% of the credits, yellow to 90%, coral
 * after. `compact` is the one-line version for the photo library panel.
 */
export default function CloudinaryMeter({ compact = false }) {
  const [u, setU] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    mediaUsage().then((d) => alive && setU(d)).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, []);
  if (err) return compact ? <div className="muted cm-line">Cloudinary usage unavailable: {err}</div> : <Panel tone="beige" title="Cloudinary"><div className="muted" style={{ fontSize: '0.78rem' }}>{err}</div></Panel>;
  if (!u) return compact ? <div className="muted cm-line">Checking the Cloudinary plan…</div> : <Panel tone="white" title="Cloudinary"><div className="muted" style={{ fontSize: '0.78rem' }}>Checking the plan…</div></Panel>;
  const pct = u.credits.pct ?? 0;
  const tone = pct >= 90 ? 'coral' : pct >= 70 ? 'yellow' : 'green';
  const bar = (
    <span className="cm-bar" title={`${pct.toFixed(1)}% of this month's credits`}>
      <span className={`cm-bar__fill cm-bar__fill--${tone}`} style={{ width: `${Math.min(100, pct)}%` }} />
    </span>
  );
  if (compact) {
    return (
      <div className="cm-line">
        <span className={`dot dot--${tone}`} /> Cloudinary {u.plan ? `${u.plan} plan` : ''} · {u.credits.used?.toFixed(1)} of {u.credits.limit} credits this month {bar} <span className="muted">· {gb(u.storageGb)} stored · photos up to {mb(u.limits.imageBytes)}, videos up to {mb(u.limits.videoBytes)}</span>
      </div>
    );
  }
  return (
    <Panel tone={tone === 'green' ? 'white' : tone} className="set-int" title={`Cloudinary · ${u.plan ?? ''} plan`} sub="Live from the account · credits reset monthly">
      <div className="cm-big"><strong className="tabular">{u.credits.used?.toFixed(1)}</strong><span className="muted"> of {u.credits.limit} credits · {pct.toFixed(0)}%</span></div>
      {bar}
      <dl className="facts set-int__facts" style={{ marginTop: '0.6rem' }}>
        <dt>Stored</dt><dd>{gb(u.storageGb)}{u.resources != null ? ` · ${u.resources.toLocaleString()} files` : ''}</dd>
        <dt>Served</dt><dd>{gb(u.bandwidthGb)} this month</dd>
        <dt>Transformations</dt><dd>{u.transformations != null ? u.transformations.toLocaleString() : '—'}</dd>
        <dt>Per-file caps</dt><dd>photo {mb(u.limits.imageBytes)}{u.limits.imagePx ? ` or ${(u.limits.imagePx / 1e6).toFixed(0)} MP` : ''} · video {mb(u.limits.videoBytes)}</dd>
      </dl>
      <div className="muted" style={{ fontSize: '0.7rem', marginTop: '0.5rem' }}>One credit is 1 GB stored, 1 GB served or 1,000 transformations. {tone === 'green' ? 'Plenty of room.' : tone === 'yellow' ? 'Getting close: the plan refuses uploads at 100%.' : 'Nearly out: upgrade the plan or move originals to Cloudflare R2.'}</div>
    </Panel>
  );
}
