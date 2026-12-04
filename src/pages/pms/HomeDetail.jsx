import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { BRANDS, BRAND_LIST } from '../../data/brand';
import { memberFor } from '../../data/team';
import { useBrandLinks, useBrandLinkSync, addBrandLink, removeBrandLink, updateBrandLink, kindOf, KIND_LABEL } from '../../data/brandLinkStore';
import { PROPERTIES } from '../../data/pms';
import { PROFILES } from '../../data/ops';
import { PLACES, seasonFor } from '../../data/places';
import { useHomeLive } from '../../services/hospitable';
import { useWeather, describeWeather, localTime } from '../../hooks/useWeather';
import { fmtShort, money } from '../../utils/format';
import { useMedia, thumbUrl, isVideo, uploadMedia } from '../../services/media';
import PdfPages from '../../components/pms/PdfPages/PdfPages';
import PdfLightbox from '../../components/pms/PdfPages/PdfLightbox';
import { publicIdOf, uploadPdfOriginal, pdfFileUrl, deleteMedia } from '../../services/media';
import { useAuth } from '../../context/AuthContext';
import CloudinaryMeter from '../../components/pms/CloudinaryMeter/CloudinaryMeter';
import './brand-fonts.css';
import './HomeDetail.css';

function readSkin() {
  try { return localStorage.getItem('nirvana:pms-skin') === 'cream' ? 'light' : 'dark'; } catch { return 'dark'; }
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Small "Copy" button that confirms for a second. */
function CopyBtn({ text, label = 'Copy' }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn--light btn--sm"
      onClick={async () => { if (await copyText(text)) { setDone(true); setTimeout(() => setDone(false), 1200); } }}
    >
      <Icon name={done ? 'check' : 'copy'} size={12} /> {done ? 'Copied' : label}
    </button>
  );
}

const GLYPH = {
  peak: <path d="M4 40 20 12l8 13 6-8 10 23z" />,
  sun: <><circle cx="24" cy="26" r="9" /><path d="M6 40h36" /></>,
  wave: <path d="M4 30c5-8 10-8 15 0s10 8 15 0 10-8 14 0" />,
};

/** The wordmark, drawn as SVG so it can be downloaded. */
function Wordmark({ brand, fg, bg, size = 'md', withMark = true, svgRef }) {
  const w = size === 'lg' ? 420 : 300;
  const h = size === 'lg' ? 140 : 100;
  const fs = size === 'lg' ? 46 : 34;
  return (
    <svg ref={svgRef} viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={`${brand.mark.text} wordmark`} xmlns="http://www.w3.org/2000/svg">
      <rect width={w} height={h} rx="14" fill={bg} />
      {withMark && (
        <g transform={`translate(24 ${h / 2 - 24}) scale(1)`} fill="none" stroke={fg} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
          {GLYPH[brand.mark.glyph]}
        </g>
      )}
      <text x={withMark ? 86 : 28} y={h / 2 + fs * 0.35} fill={fg} fontFamily={`'${brand.mark.font}', serif`} fontSize={fs} fontWeight={brand.mark.weight} letterSpacing={brand.mark.tracking}>
        {brand.mark.text}
      </text>
    </svg>
  );
}

function downloadSvg(svgEl, name) {
  if (!svgEl) return;
  const xml = new XMLSerializer().serializeToString(svgEl);
  const blob = new Blob([xml], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function LogoVariant({ brand, fg, bg, label }) {
  const ref = useRef(null);
  return (
    <div className="hd-logo">
      <Wordmark brand={brand} fg={fg} bg={bg} svgRef={ref} />
      <div className="hd-logo__foot">
        <span className="muted">{label}</span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => downloadSvg(ref.current, `${brand.id}-wordmark-${label.toLowerCase().replace(/\s+/g, '-')}`)}>
          <Icon name="download" size={12} /> SVG
        </button>
      </div>
    </div>
  );
}

/** The real logo suite: every lockup, in any brand colour, with SVG and PNG downloads. */
function LogoSuite({ brand }) {
  const a = brand.assets;
  const [color, setColor] = useState('black');
  const [bg, setBg] = useState('bone');
  const bgHex = bg === 'bone' ? '#E4DFD6' : bg === 'ink' ? '#141814' : '#FFFFFF';
  const dl = (href) => href.split('/').pop();
  return (
    <Panel tone="white" title="Logo suite" sub={`${a.logos.length} lockups · ${a.colors.length} colours · from ${a.source}`} action={
      <div className="hstack">
        <div className="seg seg--white">
          {[['bone', 'Bone'], ['ink', 'Ink'], ['white', 'White']].map(([id, label]) => <button type="button" key={id} className={`seg__btn ${bg === id ? 'is-active' : ''}`} onClick={() => setBg(id)}>{label}</button>)}
        </div>
      </div>
    }>
      <div className="hd-colors" role="radiogroup" aria-label="Logo colour">
        {a.colors.map((c) => (
          <button type="button" key={c.id} role="radio" aria-checked={color === c.id} className={`hd-color ${color === c.id ? 'is-active' : ''}`} style={{ background: c.hex }} title={c.label} onClick={() => setColor(c.id)} />
        ))}
        <span className="muted" style={{ fontSize: '0.7rem' }}>{a.colors.find((c) => c.id === color)?.label}</span>
      </div>
      <div className="hd-suite">
        {a.logos.map((l) => (
          <div key={l.id} className="hd-lockup">
            <div className="hd-lockup__art" style={{ background: bgHex }}>
              <img src={a.logoFile(l.id, color)} alt={`${brand.mark.text} ${l.label.toLowerCase()}`} style={{ aspectRatio: l.ratio }} />
            </div>
            <div className="hd-lockup__foot">
              <span><strong>{l.label}</strong><br /><span className="muted">{l.use}</span></span>
              <span className="hstack" style={{ gap: '0.25rem', flexShrink: 0 }}>
                <a className="btn btn--ghost btn--sm" href={a.logoFile(l.id, color, 'svg')} download={dl(a.logoFile(l.id, color, 'svg'))}><Icon name="download" size={12} /> SVG</a>
                <a className="btn btn--ghost btn--sm" href={a.logoFile(l.id, color, 'png')} download={dl(a.logoFile(l.id, color, 'png'))}><Icon name="download" size={12} /> PNG</a>
              </span>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function FontFiles({ brand }) {
  const a = brand.assets;
  return (
    <div className="hd-fonts">
      {a.fonts.map((f) => (
        <div key={f.family} className="hd-font">
          <span className="hd-font__sample" style={{ fontFamily: `'${f.family}', serif` }}>{f.family === 'Higed' ? 'ALTITUDE 22' : 'Nineteen beds. One mountain.'}</span>
          <span className="hd-font__meta"><strong>{f.family}</strong> · {f.role}<br /><span className="muted">{f.note}</span></span>
          <span className="hstack" style={{ gap: '0.25rem' }}>
            {f.files.map((href) => <a key={href} className="btn btn--ghost btn--sm" href={href} download={href.split('/').pop()}><Icon name="download" size={12} /> {href.split('.').pop().toUpperCase()}</a>)}
          </span>
        </div>
      ))}
    </div>
  );
}

function Illustrations({ brand }) {
  const a = brand.assets;
  const [color, setColor] = useState('black');
  const dl = (href) => href.split('/').pop();
  return (
    <Panel tone="white" title="Illustrations" sub="The cast, the objects and the add-on icons. Click to download the SVG." action={
      <div className="hd-colors" style={{ margin: 0 }}>
        {a.colors.map((c) => <button type="button" key={c.id} className={`hd-color hd-color--sm ${color === c.id ? 'is-active' : ''}`} style={{ background: c.hex }} title={`Objects in ${c.label.toLowerCase()}`} onClick={() => setColor(c.id)} />)}
      </div>
    }>
      <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Types of people</div>
      <div className="hd-illos hd-illos--people">
        {a.people.map((p) => <a key={p.id} href={p.file} download={dl(p.file)} className="hd-illo" title={`Download ${p.label}`}><img src={p.file} alt={p.label} loading="lazy" /><span>{p.label}</span></a>)}
      </div>
      <div className="eyebrow" style={{ margin: '0.8rem 0 0.3rem' }}>Objects</div>
      <div className="hd-illos">
        {a.objects.map((o) => <a key={o.id} href={a.objectFile(o.id, color)} download={dl(a.objectFile(o.id, color))} className="hd-illo" title={`Download ${o.label}`}><img src={a.objectFile(o.id, color)} alt={o.label} loading="lazy" /><span>{o.label}</span></a>)}
      </div>
      <div className="eyebrow" style={{ margin: '0.8rem 0 0.3rem' }}>Add-on icons</div>
      <div className="hd-illos hd-illos--addons">
        {a.addons.map((o) => <a key={o.id} href={o.file} download={dl(o.file)} className="hd-illo" title={`Download ${o.label}`}><img src={o.file} alt={o.label} loading="lazy" /><span>{o.label}</span></a>)}
      </div>
    </Panel>
  );
}

function Swatch({ c }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="hd-swatch" onClick={async () => { if (await copyText(c.hex)) { setDone(true); setTimeout(() => setDone(false), 1200); } }} title={`Copy ${c.hex}`}>
      <span className="hd-swatch__chip" style={{ background: c.hex }} />
      <span className="hd-swatch__main">
        <span className="hd-swatch__name">{c.name}</span>
        <span className="muted">{done ? 'Copied' : c.hex} · {c.use}</span>
      </span>
    </button>
  );
}

/** Interactive 3D floor plan in an iframe, themed to match the skin. */
function FloorPlan({ brand }) {
  const frame = useRef(null);
  const [skin, setSkin] = useState(readSkin);
  useEffect(() => {
    const on = (e) => setSkin(e.detail === 'cream' ? 'light' : 'dark');
    window.addEventListener('nirvana:skin', on);
    return () => window.removeEventListener('nirvana:skin', on);
  }, []);
  useEffect(() => {
    frame.current?.contentWindow?.postMessage({ type: 'theme', value: skin }, '*');
  }, [skin]);
  return (
    <iframe
      ref={frame}
      className="hd-plan"
      src={`${brand.floorplan.src}?embed=1&theme=${skin}`}
      title={`${brand.mark.text} 3D floor plan`}
      loading="lazy"
      allow="fullscreen"
    />
  );
}

/* ---------- shared with the CEOs: Claude artifacts, PDFs, links ---------- */

const fmtBytes = (n) => (n == null ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const fmtDate = (d) => d?.toLocaleDateString([], { month: 'short', day: 'numeric' }) ?? '';
const KIND_ICON = { artifact: 'sparkle', pdf: 'file', link: 'link' };
const KIND_TONE = { artifact: 'lilac', pdf: 'coral', link: 'blue' };

function SharedCard({ l, canEdit, open, onToggle, onRemove, onNote }) {
  const [note, setNote] = useState(l.note ?? '');
  useEffect(() => setNote(l.note ?? ''), [l.id, l.note]);
  const previewable = l.kind === 'pdf';
  const [reader, setReader] = useState(false);
  const hosted = previewable && Boolean(publicIdOf(l.url));
  return (
    <article className={`hd-share ${open ? 'is-open' : ''}`}>
      <div className="hd-share__head">
        <span className={`hd-share__icon hd-share__icon--${l.kind}`}><Icon name={KIND_ICON[l.kind] ?? 'link'} size={15} /></span>
        <div className="hd-share__main">
          {hosted
            ? <button type="button" className="hd-share__title hd-share__title--btn" onClick={() => setReader(true)}>{l.title}</button>
            : <a className="hd-share__title" href={l.url} target="_blank" rel="noreferrer">{l.title}</a>}
          <span className="hd-share__meta muted">{KIND_LABEL[l.kind] ?? 'Link'}{l.bytes ? ` · ${fmtBytes(l.bytes)}` : ''} · {fmtDate(l.createdAt)}{l.createdBy ? ` · ${l.createdBy}` : ''}</span>
        </div>
        <div className="hstack hd-share__tools">
          {previewable && <button type="button" className="btn btn--light btn--sm" onClick={onToggle}>{open ? 'Hide' : 'Preview'}</button>}
          {hosted
            ? <button type="button" className="btn btn--sm" onClick={() => setReader(true)}><Icon name="arrowUpRight" size={12} /> Open</button>
            : <a className="btn btn--sm" href={l.url} target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={12} /> Open</a>}
          {canEdit && <button type="button" className="btn btn--ghost btn--sm" onClick={onRemove} aria-label={`Remove ${l.title}`}><Icon name="x" size={12} /></button>}
        </div>
      </div>
      {canEdit
        ? <input className="input hd-share__note" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note !== (l.note ?? '')) onNote(note); }} placeholder="One line for Yash: what this is, what to look at" />
        : l.note && <p className="hd-share__note-ro">{l.note}</p>}
      {open && previewable && <PdfPages url={l.url} pages={l.pages} title={l.title} />}
      {reader && <PdfLightbox url={l.url} pages={l.pages} title={l.title} original={pdfFileUrl(l.raw, `${l.title}.pdf`)} onClose={() => setReader(false)} />}
    </article>
  );
}

/** Links and PDFs Sean puts here for Yash and Khush: Claude artifacts, decks, brand docs. */
function SharedLinks({ brand, me, canEdit }) {
  const all = useBrandLinks();
  const sync = useBrandLinkSync();
  const list = all.filter((l) => l.property === brand.id);
  const [form, setForm] = useState({ title: '', url: '', note: '' });
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef(null);
  const kind = form.url.trim() ? kindOf(form.url) : null;
  const valid = /^https?:\/\//i.test(form.url.trim());

  const add = (e) => {
    e.preventDefault();
    if (!valid) return;
    const made = addBrandLink({ property: brand.id, title: form.title, url: form.url, note: form.note, createdBy: me?.name ?? null });
    if (!made) return;
    setForm({ title: '', url: '', note: '' });
    setMsg(`Added “${made.title}”.`);
  };
  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true); setMsg('');
    try {
      const pdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name);
      const [up, raw] = await Promise.all([uploadMedia(file, `${brand.id}/shared`, { caption: form.title || file.name }), pdf ? uploadPdfOriginal(file, `${brand.id}/shared`, { caption: form.title || file.name }) : null]);
      const made = addBrandLink({ property: brand.id, title: form.title || file.name.replace(/\.pdf$/i, ''), url: up.secure_url ?? up.url, kind: pdf ? 'pdf' : 'link', note: form.note, bytes: file.size, pages: up.pages ?? null, raw, createdBy: me?.name ?? null });
      setForm({ title: '', url: '', note: '' });
      setMsg(`Uploaded “${made?.title ?? file.name}”.`);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const sub = list.length
    ? `${list.length} item${list.length === 1 ? '' : 's'} · ${sync.mode === 'firebase' && sync.status === 'live' ? 'shared live, Yash sees the same list' : 'saved on this device until Firebase connects'}`
    : canEdit ? 'Paste a Claude artifact link or upload a PDF, and it shows here for Yash' : 'Nothing shared here yet';

  return (
    <Panel tone="white" title="Shared with the CEOs" sub={sub} className="hd-shared" action={<span className="chip chip--lilac"><Icon name="sparkle" size={11} /> For Yash</span>}>
      {canEdit && (
        <form className="hd-share__form" onSubmit={add}>
          <input className="input" value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))} placeholder="https://claude.ai/public/artifacts/… or any link" aria-label="Link" />
          <input className="input" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Title, e.g. Winter campaign plan" aria-label="Title" />
          <input className="input" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="Note for Yash (optional)" aria-label="Note" />
          <div className="hstack hd-share__actions">
            {kind && <span className={`chip chip--${KIND_TONE[kind]}`}>{KIND_LABEL[kind]}</span>}
            <button type="submit" className="btn btn--sm" disabled={!valid}><Icon name="plus" size={12} strokeWidth={2.6} /> Add link</button>
            <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={onFile} />
            <button type="button" className="btn btn--light btn--sm" onClick={() => fileRef.current?.click()} disabled={busy}><Icon name="file" size={12} /> {busy ? 'Uploading…' : 'Upload PDF'}</button>
          </div>
        </form>
      )}
      {msg && <div className="muted" style={{ fontSize: '0.72rem', margin: '0 0 0.6rem' }}>{msg}</div>}
      {list.length === 0
        ? <div className="empty">{canEdit ? 'Nothing shared yet. Claude artifact links open in a new tab; PDFs can be previewed right here.' : 'Sean has not shared anything for this home yet.'}</div>
        : <div className="hd-share__list">{list.map((l) => <SharedCard key={l.id} l={l} canEdit={canEdit} open={open === l.id} onToggle={() => setOpen(open === l.id ? null : l.id)} onRemove={() => { if (window.confirm(`Remove “${l.title}” from the shared list?`)) { removeBrandLink(l.id); if (l.raw) { deleteMedia(publicIdOf(l.url)); deleteMedia(l.raw, 'raw'); } } }} onNote={(note) => updateBrandLink(l.id, { note })} />)}</div>}
    </Panel>
  );
}

/** One home: brand kit, facts, photos, copy, and the house in 3D. */
/** The home's Cloudinary folder when the API and keys are up; the sample frames otherwise. */
function PhotoLibrary({ brand }) {
  const media = useMedia(brand.id);
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const live = media.status === 'live';
  const photos = live
    ? media.items.map((i) => ({ key: i.id, src: thumbUrl(i), full: i.url, video: isVideo(i), caption: i.caption || i.id.split('/').pop(), use: `${i.width}×${i.height} · ${i.format}` }))
    : brand.photos.map((p) => ({ key: p.src, src: p.src, caption: p.caption, use: p.use }));

  const onFiles = async (e) => {
    const files = e.target.files;
    if (!files?.length) return;
    setBusy(true);
    setNote('');
    try {
      const n = await media.upload(files);
      setNote(`${n} file${n === 1 ? '' : 's'} uploaded to ${brand.id}.`);
    } catch (err) {
      setNote(err.message);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const sub = live
    ? `Cloudinary · ${media.items.length} in the ${brand.id} folder`
    : media.status === 'loading' ? 'Checking the media library…' : `Sample frames. ${media.note}`;

  return (
    <Panel
      tone="white"
      title="Photo library"
      sub={sub}
      action={live
        ? (
          <>
            <input ref={inputRef} type="file" accept="image/*,video/*" multiple hidden onChange={onFiles} />
            <button type="button" className="btn btn--light btn--sm" onClick={() => inputRef.current?.click()} disabled={busy}>
              <Icon name="plus" size={12} strokeWidth={2.6} /> {busy ? 'Uploading…' : 'Upload'}
            </button>
          </>
        )
        : <span className="muted" style={{ fontSize: '0.72rem' }}>{photos.length} frames</span>}
    >
      {live && <CloudinaryMeter compact />}
      {live && photos.length === 0 && <div className="empty">Nothing in this folder yet. Upload the first frames.</div>}
      <div className="hd-photos">
        {photos.map((p) => (
          <figure key={p.key} className="hd-photo">
            {p.full ? <a href={p.full} target="_blank" rel="noreferrer" className="hd-photo__link"><img src={p.src} alt={p.caption} loading="lazy" />{p.video && <span className="hd-photo__video"><Icon name="video" size={11} /> video</span>}</a> : <img src={p.src} alt={p.caption} loading="lazy" />}
            <figcaption>
              <span className="hd-photo__cap">{p.caption}</span>
              <span className="spread"><span className="muted">{p.use}</span>{p.full && <CopyBtn text={p.full} />}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      {note && <div className="muted" style={{ fontSize: '0.72rem', marginTop: '0.5rem' }}>{note}</div>}
    </Panel>
  );
}

function HomeDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const ops = user?.role === 'ops'; // Kim: no photo library, the frames are Sean's to manage
  const ceo = user?.role === 'ceo'; // Yash and Khush read the shared list; Sean curates it
  const me = memberFor(user);
  const weather = useWeather();
  const hl = useHomeLive(id);
  const brand = BRANDS[id];
  if (!brand) return <Navigate to="/pms/homes/a22" replace />;

  const prop = PROPERTIES.find((p) => p.id === id);
  const prof = PROFILES[id];
  const place = PLACES[id];
  const live = hl.live;
  const next = hl.next;
  const w = weather.byId[id];
  const wd = describeWeather(w.code);
  const season = seasonFor(place);
  const ink = brand.palette.find((c) => /ink|night|charcoal/i.test(c.name))?.hex ?? '#141414';
  const canvas = brand.palette.find((c) => /bone|sand|linen/i.test(c.name))?.hex ?? '#f3eee4';
  const accent = brand.palette.find((c) => /copper|terracotta|pool/i.test(c.name))?.hex ?? ink;
  const listingHref = (c) => (c.label === 'Airbnb' ? `https://www.airbnb.com/rooms/${c.id}` : c.label === 'VRBO' ? `https://www.vrbo.com/${c.id}` : `https://${c.id}`);

  return (
    <div className="page hd">
      <div className="page-head">
        <div>
          <div className="seg hd-tabs">
            {BRAND_LIST.map((b) => (
              <Link key={b.id} to={`/pms/homes/${b.id}`} className={`seg__btn ${b.id === id ? 'is-active' : ''}`}>{b.mark.short}</Link>
            ))}
          </div>
          <h1 className="page-head__title" style={{ fontFamily: `'${brand.mark.font}', serif`, fontWeight: brand.mark.weight, textTransform: brand.assets ? 'uppercase' : undefined, fontSize: brand.assets ? '3rem' : undefined, letterSpacing: brand.mark.tracking }}>{prop.name}</h1>
          <p className="page-head__lede">{brand.descriptor} {prop.location} · sleeps {prop.capacity} · {prof.bedrooms} bd / {prof.baths} ba.</p>
        </div>
        <div className="page-head__tools">
          {prof.channels.map((c) => (
            <a key={c.label} href={listingHref(c)} target="_blank" rel="noreferrer" className="btn btn--light btn--sm">{c.label} <Icon name="arrowUpRight" size={12} /></a>
          ))}
          <Link to={`/pms/globe?home=${id}`} className="btn btn--sm"><Icon name="planet" size={13} /> Globe</Link>
        </div>
      </div>

      {/* hero strip */}
      <div className="hd-hero">
        <div className="hd-hero__img" style={{ backgroundImage: `url(${brand.photos[0].src})` }}>
          <span className="hd-hero__tag" style={{ background: canvas, color: ink }}>{brand.tagline}</span>
        </div>
        <Panel tone={prop.tone} className="hd-now">
          <div className="hd-now__row">
            <span className={`chip chip--${live.tone === 'muted' ? 'white' : live.tone}`}><span className={`status__led status__led--${live.tone}`} /> {live.label}</span>
            <span className="chip chip--white"><Icon name={wd.icon} size={12} /> {w.temp}° {wd.label}</span>
            <span className="chip chip--white">{localTime(place.tz)} local</span>
            <span className={`chip chip--${season.tone === 'muted' ? 'white' : season.tone}`}>{season.label}</span>
            {hl.source === 'hospitable' ? <span className="chip chip--green"><span className="dot dot--live" /> Hospitable</span> : <span className="chip chip--white">{hl.source === 'missing' ? 'Not in Hospitable' : hl.source === 'loading' ? 'Loading…' : 'Sample numbers'}</span>}
          </div>
          <div className="hd-now__stats">
            <div><span className="stat__value">{hl.occupancy30 == null ? '—' : `${Math.round(hl.occupancy30 * 100)}%`}</span><span className="stat__label">Occ. 30d</span></div>
            <div><span className="stat__value">{hl.revenueMtd == null ? '—' : money(hl.revenueMtd)}</span><span className="stat__label">Rev. MTD</span></div>
            <div><span className="stat__value">{next ? fmtShort(next.checkIn) : '—'}</span><span className="stat__label">Next arrival{next ? ` · ${next.guests}` : ''}</span></div>
          </div>
          <dl className="facts hd-facts">
            <dt>Check-in / out</dt><dd>{prof.checkIn} / {prof.checkOut}</dd>
            <dt>Parking</dt><dd>{prof.parking}</dd>
            <dt>Getting there</dt><dd>{place.airport} · {place.drive}</dd>
            <dt>Rules, short</dt><dd>{prof.rules}</dd>
          </dl>
          <div className="hstack" style={{ marginTop: '0.6rem' }}>
            {prof.amenities.map((a) => <span key={a} className="chip chip--ghost">{a}</span>)}
          </div>
        </Panel>
      </div>

      {/* brand kit */}
      <div className="section-head">
        <h2>Brand kit</h2>
        <span className="hstack" style={{ fontSize: '0.74rem' }}>
          {brand.assets ? (
            <>
              <a className="btn btn--light btn--sm" href={brand.assets.guide} target="_blank" rel="noreferrer"><Icon name="image" size={12} /> Quick brand guide</a>
              <a className="btn btn--light btn--sm" href={brand.assets.guidelines} target="_blank" rel="noreferrer"><Icon name="book" size={12} /> Brand guidelines PDF</a>
            </>
          ) : <span className="muted">Click a swatch or a caption to copy it</span>}
        </span>
      </div>
      {brand.assets && <LogoSuite brand={brand} />}
      <div className="hd-kit">
        <div className="stack">
        {!brand.assets && (
        <Panel tone="white" title="Wordmark" sub={`${brand.mark.font} · the ${brand.mark.glyph} mark`}>
          <div className="hd-logos">
            <LogoVariant brand={brand} fg={ink} bg={canvas} label="On canvas" />
            <LogoVariant brand={brand} fg={canvas} bg={ink} label="On ink" />
            <LogoVariant brand={brand} fg={canvas} bg={accent} label="On accent" />
          </div>
        </Panel>
        )}

        <Panel tone="white" title="Type" sub={brand.assets ? 'The real files. Download to install.' : undefined}>
          {brand.assets && <FontFiles brand={brand} />}
          <div className="hd-type" style={brand.assets ? { marginTop: '0.9rem', paddingTop: '0.9rem', borderTop: '1px solid var(--cc-line)' } : undefined}>
            {brand.type.map((t) => (
              <div key={t.role} className="hd-type__row">
                <span className="hd-type__sample" style={{ fontFamily: `'${t.family}', serif`, fontWeight: t.family === brand.mark.font ? brand.mark.weight : 400 }}>{t.sample}</span>
                <span className="hd-type__meta"><strong>{t.family}</strong> · {t.role}<br /><span className="muted">{t.note}</span></span>
              </div>
            ))}
          </div>
        </Panel>
        </div>

        <div className="stack">
        <Panel tone="white" title="Palette" sub="Hex copies on click">
          <div className="hd-swatches">
            {brand.palette.map((c) => <Swatch key={c.hex} c={c} />)}
          </div>
        </Panel>


        <Panel tone="beige" title="Voice" sub={brand.tagline}>
          <ul className="hd-rules">
            {brand.voice.rules.map((r) => <li key={r}>{r}</li>)}
          </ul>
          <div className="hd-words">
            <div><span className="eyebrow">Say</span><div className="hstack">{brand.voice.do.map((x) => <span key={x} className="chip chip--green">{x}</span>)}</div></div>
            <div><span className="eyebrow">Never</span><div className="hstack">{brand.voice.dont.map((x) => <span key={x} className="chip chip--coral">{x}</span>)}</div></div>
          </div>
        </Panel>
        </div>
      </div>

      <SharedLinks brand={brand} me={me} canEdit={!ceo && !ops} />

      {brand.assets && <Illustrations brand={brand} />}

      <div className={`hd-kit ${ops ? 'hd-kit--one' : 'hd-kit--two'}`}>
        {!ops && <PhotoLibrary brand={brand} />}

        <Panel tone="white" title="Copy" sub="Listing title, description, caption starters, hashtags">
          <div className="hd-copy">
            <div className="hd-copy__block">
              <div className="spread"><span className="eyebrow">Listing title</span><CopyBtn text={brand.copy.title} /></div>
              <p>{brand.copy.title}</p>
            </div>
            <div className="hd-copy__block">
              <div className="spread"><span className="eyebrow">Description</span><CopyBtn text={brand.copy.description} /></div>
              <p>{brand.copy.description}</p>
            </div>
            <div className="hd-copy__block">
              <span className="eyebrow">Caption starters</span>
              {brand.copy.captions.map((c) => (
                <div key={c} className="hd-copy__caption"><span>{c}</span><CopyBtn text={c} /></div>
              ))}
            </div>
            <div className="hd-copy__block">
              <div className="spread"><span className="eyebrow">Hashtags</span><CopyBtn text={brand.hashtags.join(' ')} label="Copy all" /></div>
              <div className="hstack">{brand.hashtags.map((h) => <span key={h} className="chip chip--white">{h}</span>)}</div>
            </div>
          </div>
        </Panel>
      </div>

      {/* the house in 3D */}
      <div className="section-head"><h2>The house</h2><span className="muted" style={{ fontSize: '0.74rem' }}>{brand.floorplan ? brand.floorplan.note : '3D plan not drawn yet'}</span></div>
      <div className="hd-house">
        <Panel tone="white" flush className="hd-house__plan">
          {brand.floorplan ? <FloorPlan brand={brand} /> : (
            <div className="hd-plan hd-plan--empty">
              <Icon name="home" size={28} />
              <p>No 3D plan for {prop.name} yet. Drop the floor plan file into <code>public/floorplans/</code> and point <code>floorplan.src</code> at it in <code>src/data/brand.js</code>.</p>
            </div>
          )}
        </Panel>
        <div className="stack">
          {brand.floors.map((f) => (
            <Panel key={f.n} tone="beige" title={f.title}>
              <ul className="hd-rooms">{f.rooms.map((r, i) => <li key={`${r}-${i}`}>{r}</li>)}</ul>
            </Panel>
          ))}
        </div>
      </div>
    </div>
  );
}

export default HomeDetail;
