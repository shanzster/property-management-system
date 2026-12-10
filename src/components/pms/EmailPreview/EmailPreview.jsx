/**
 * One email in a sandboxed frame: a Klaviyo campaign as Klaviyo renders it,
 * or a direct email (HTML Sean pasted, sent by hand from Gmail).
 * Used by the Email marketing page (the preview drawer, where Sean also asks
 * for a go-ahead) and by the CEO Approvals queue (inline, so Yash sees the
 * email he is deciding on). The HTML comes through the Node API
 * (/api/klaviyo/preview), which needs the templates:read scope on the key.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../Icon/Icon';
import { campaignPreview } from '../../../services/klaviyo';
import { copyEmailHtml } from '../../../data/directEmailStore';
import { CAMPAIGN_STATUS } from '../../../data/klaviyo';
import { fmtShort } from '../../../utils/format';
import './EmailPreview.css';

/**
 * { status: loading | none | empty | error | ready, data, error } for a campaign.
 * A direct email carries its HTML, so it is ready at once; a Klaviyo campaign is fetched by message id.
 */
export function useCampaignPreview(campaign, live) {
  const messageId = campaign?.messageId ?? null;
  const html = campaign?.source === 'direct' ? campaign.html ?? '' : null;
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });
  useEffect(() => {
    let on = true;
    if (html != null) { setState(html.trim() ? { status: 'ready', data: { html }, error: '' } : { status: 'empty', data: null, error: '' }); return undefined; }
    if (!live || !messageId) { setState({ status: 'none', data: null, error: '' }); return undefined; }
    setState({ status: 'loading', data: null, error: '' });
    campaignPreview(messageId)
      .then((d) => { if (on) setState({ status: d.html || d.text ? 'ready' : 'empty', data: d, error: '' }); })
      .catch((e) => { if (on) setState({ status: 'error', data: null, error: e.message }); });
    return () => { on = false; };
  }, [messageId, live, html]);
  return state;
}

/** Copies the email's HTML for a Gmail compose and says so for a moment. */
export function CopyHtmlButton({ html, className = 'btn btn--light btn--sm' }) {
  const [done, setDone] = useState('');
  const copy = async () => {
    const how = await copyEmailHtml(html ?? '');
    setDone(how === 'rich' ? 'Copied, paste into Gmail' : 'HTML copied');
    setTimeout(() => setDone(''), 2200);
  };
  return <button type="button" className={className} onClick={copy} disabled={!html}><Icon name="copy" size={12} /> {done || 'Copy for Gmail'}</button>;
}

/**
 * The email's HTML in an iframe that grows to the email's full height, so the
 * whole email is on the page and nothing scrolls inside a small box. The frame
 * is sandboxed with same-origin only: no scripts run, forms cannot submit and
 * links cannot move the page, but the height can be read.
 */
function AutoFrame({ html, title, width }) {
  const ref = useRef(null);
  const [height, setHeight] = useState(600);
  const measure = useCallback(() => {
    const doc = ref.current?.contentDocument;
    const h = doc && Math.max(doc.documentElement?.scrollHeight ?? 0, doc.body?.scrollHeight ?? 0);
    if (h && h > 40) setHeight(h + 24);
  }, []);
  useEffect(() => {
    // Images and web fonts land after load, so measure again a few times.
    const timers = [300, 1000, 2500, 5000].map((ms) => setTimeout(measure, ms));
    return () => timers.forEach(clearTimeout);
  }, [html, width, measure]);
  return <iframe ref={ref} className="email-prev__frame" title={title} sandbox="allow-same-origin" srcDoc={html} onLoad={measure} style={{ height }} scrolling="no" />;
}

/**
 * The email's HTML with its text editable in place: click into the email and type. The frame is
 * seeded once from `html` (re-seeded when `seed` changes) and never reloaded while you type, so the
 * caret stays put; every edit is serialised back through `onChange`. Same-origin sandbox, no scripts.
 */
export function EditableFrame({ html, seed, title, onChange }) {
  const ref = useRef(null);
  const [height, setHeight] = useState(600);
  // The HTML the frame was last loaded with: only a new seed reloads it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seeded = useMemo(() => html, [seed]);
  const measure = useCallback(() => {
    const d = ref.current?.contentDocument;
    const h = d && Math.max(d.documentElement?.scrollHeight ?? 0, d.body?.scrollHeight ?? 0);
    if (h && h > 40) setHeight(h + 24);
  }, []);
  const serialise = useCallback(() => {
    const d = ref.current?.contentDocument;
    if (!d?.documentElement) return;
    const clone = d.documentElement.cloneNode(true);
    clone.querySelector('body')?.removeAttribute('contenteditable');
    clone.querySelector('#nirvana-edit-style')?.remove();
    const doctype = d.doctype ? `<!DOCTYPE ${d.doctype.name}>\n` : '';
    onChange(`${doctype}${clone.outerHTML}`);
    measure();
  }, [onChange, measure]);
  const arm = useCallback(() => {
    const d = ref.current?.contentDocument;
    if (!d?.body) return;
    d.body.setAttribute('contenteditable', 'true');
    if (!d.getElementById('nirvana-edit-style')) {
      const st = d.createElement('style');
      st.id = 'nirvana-edit-style';
      st.textContent = 'body{outline:none;cursor:text}a{cursor:text}';
      d.head?.appendChild(st);
    }
    d.body.addEventListener('input', serialise);
    d.body.addEventListener('blur', serialise);
    // Clicking a link edits its text instead of following it.
    d.body.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); });
    measure();
    [300, 1000, 2500].forEach((ms) => setTimeout(measure, ms));
  }, [serialise, measure]);
  return <iframe key={seed} ref={ref} className="email-prev__frame email-prev__frame--editable" title={title} sandbox="allow-same-origin" srcDoc={seeded} onLoad={arm} style={{ height }} scrolling="no" />;
}

/** The rendered email, or the reason there is none yet. */
export function EmailFrame({ campaign, live, state, width = 'desktop', className = '' }) {
  const d = state.data;
  return (
    <div className={`email-prev__frame-wrap is-${width} ${className}`}>
      {state.status === 'loading' && <div className="empty">Fetching the email from Klaviyo…</div>}
      {state.status === 'none' && <div className="empty">{live ? 'This campaign has no email message yet.' : 'Previews come from Klaviyo. Connect it (KLAVIYO_API_KEY) to see the real email here.'}</div>}
      {state.status === 'empty' && <div className="empty">{campaign.source === 'direct' ? 'No HTML pasted yet. Edit the email and paste the HTML, or write it in the editor.' : 'Klaviyo has no rendered content for this campaign yet. Open it in Klaviyo to finish the design.'}</div>}
      {state.status === 'error' && (
        <div className="empty email-prev__scope">
          {/templates:read/.test(state.error) ? (
            <>
              <strong>The Klaviyo key cannot read templates yet.</strong>
              <span>Previews need the <code>templates:read</code> scope. In Klaviyo go to Settings → API keys → Create private key, tick the read scopes you have now plus <em>Templates: read</em>, then put the new key in <code>.env</code> as <code>KLAVIYO_API_KEY</code> and on Vercel, and restart <code>npm run dev</code>.</span>
            </>
          ) : state.error}
        </div>
      )}
      {state.status === 'ready' && (d.html
        ? <AutoFrame html={d.html} title={`Preview of ${campaign.subject}`} width={width} />
        : <pre className="email-prev__text">{d.text}</pre>)}
    </div>
  );
}

/**
 * The preview drawer. `panel` is an optional block shown under the head, for
 * the approval state and the request form on the Email marketing page.
 */
function EmailPreview({ campaign, live, onClose, panel = null, fullscreen = false, onEdit = null }) {
  const state = useCampaignPreview(campaign, live);
  const [width, setWidth] = useState('desktop');
  const [full, setFull] = useState(fullscreen);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const direct = campaign.source === 'direct';
  const st = direct ? (campaign.status === 'sent' ? { label: 'Sent from Gmail', tone: 'green' } : { label: 'Direct email', tone: 'lilac' }) : CAMPAIGN_STATUS[campaign.status] ?? { label: campaign.status, tone: 'white' };
  const d = state.data;
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className={`drawer email-prev__drawer ${full ? 'is-full' : ''}`} aria-label="Email preview">
        <div className="drawer__head">
          <div style={{ minWidth: 0 }}>
            <div className="eyebrow">{direct ? 'Direct email · Gmail' : 'Email preview · Klaviyo'}</div>
            <h2 className="drawer__title email-prev__title">{d?.subject || campaign.subject}</h2>
            <div className="muted email-prev__sub">
              {(d?.from || campaign.from) && <span>From {d?.from || campaign.from}</span>}
              {campaign.audience && <span>To {campaign.audience}</span>}
              {campaign.sendTime && <span>{campaign.status === 'sent' ? 'Sent' : 'Goes'} {fmtShort(new Date(campaign.sendTime))}</span>}
              <span className={`chip chip--${st.tone}`}>{st.label}</span>
            </div>
            {(d?.preview || campaign.preview) && <div className="email-prev__preview muted">Preview text: {d?.preview || campaign.preview}</div>}
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        {panel && <div className="email-prev__panel">{panel}</div>}
        <div className="email-prev__tools">
          <div className="seg">
            <button type="button" className={`seg__btn ${width === 'desktop' ? 'is-active' : ''}`} onClick={() => setWidth('desktop')}>Desktop</button>
            <button type="button" className={`seg__btn ${width === 'phone' ? 'is-active' : ''}`} onClick={() => setWidth('phone')}>Phone</button>
          </div>
          <span className="muted" style={{ fontSize: '0.72rem' }}>{d?.templateName ? `Template: ${d.templateName}` : ''}</span>
          <button type="button" className="btn btn--light btn--sm" onClick={() => setFull((v) => !v)}><Icon name={full ? 'minimize' : 'maximize'} size={12} /> {full ? 'Exit full screen' : 'Full screen'}</button>
          {direct && onEdit && <button type="button" className="btn btn--sm" onClick={onEdit}><Icon name="edit" size={12} /> Edit email</button>}
          {direct
            ? <CopyHtmlButton html={campaign.html} />
            : <a className="btn btn--light btn--sm" href="https://www.klaviyo.com/campaigns" target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={12} /> Open in Klaviyo</a>}
        </div>
        <EmailFrame campaign={campaign} live={live} state={state} width={width} />
      </aside>
    </>
  );
}

export default EmailPreview;
