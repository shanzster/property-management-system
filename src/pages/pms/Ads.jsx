import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { AD_TARGETS } from '../../data/marketing';
import { money, num, pct } from '../../utils/format';
import { useMeta } from '../../services/meta';
import './Ads.css';

const PLATFORM_LABEL = { google: 'Google Ads', meta: 'Meta Ads' };
const PLATFORM_TONE = { google: 'blue', meta: 'pink' };

function derive(c) {
  const ctr = c.impressions ? c.clicks / c.impressions : 0;
  const cpb = c.conversions ? c.spend / c.conversions : null;
  const roas = c.spend ? c.revenue / c.spend : null;
  let score = 'Watch';
  if (c.status === 'Needs approval') score = 'Pending';
  else if (cpb !== null && cpb <= AD_TARGETS.costPerBooking && roas >= AD_TARGETS.roas) score = 'Winner';
  else if (cpb === null || cpb > AD_TARGETS.costPerBooking * 1.5 || roas < AD_TARGETS.roas * 0.5) score = 'Loser';
  return { ...c, ctr, cpb, roas, score };
}

const SCORE_TONE = { Winner: 'green', Watch: 'yellow', Loser: 'coral', Pending: 'white' };

function Ads() {
  const [platform, setPlatform] = useState('all');
  const meta = useMeta();
  const ads = meta.status === 'live' && meta.data ? meta.data.ads : null;
  const metaLive = Boolean(ads?.enabled);
  // Meta campaigns come from the ad account when the System User can see it. Google Ads is not connected yet, so there are no Google rows: nothing on this page is sample.
  const rows = useMemo(() => (metaLive ? ads.campaigns.map(derive) : []), [metaLive, ads]);
  const shown = rows.filter((r) => platform === 'all' || r.platform === platform);

  const live = rows.filter((r) => r.status !== 'Needs approval');
  const spend = live.reduce((s, r) => s + r.spend, 0);
  const revenue = live.reduce((s, r) => s + r.revenue, 0);
  const bookings = live.reduce((s, r) => s + r.conversions, 0);
  const blendedRoas = spend ? revenue / spend : 0;
  const blendedCpb = bookings ? spend / bookings : 0;
  const winners = rows.filter((r) => r.score === 'Winner');
  const losers = rows.filter((r) => r.score === 'Loser');

  return (
    <div className="page ads">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Ads</h1>
          <p className="page-head__lede">Google Ads and Meta Ads in one table, scored against the targets in Settings. {metaLive ? `Meta campaigns are live from the ${ads.account.name} ad account (${ads.period}). Google Ads is not connected yet, so it has no rows here.` : 'Nothing is connected yet: Meta needs the ad account assigned to the PMS system user, and Google Ads has no integration. The table fills in from the real accounts, never from placeholders.'}</p>
        </div>
        <div className="page-head__tools">
          {metaLive ? <span className="chip chip--green"><span className="dot dot--live" /> Meta live</span> : <span className="chip chip--yellow" title={ads?.reason ?? meta.note}>Not connected</span>}
          <span className="chip chip--white chip--lg">Targets: {money(AD_TARGETS.costPerBooking)} per booking · {AD_TARGETS.roas}x ROAS</span>
          <Link to="/pms/approvals" className="btn btn--light">Request paid social launch</Link>
          <button type="button" className="btn btn--icon btn--light" aria-label="Sync now" title="Ask Meta again" onClick={meta.reload} disabled={meta.status === 'loading'}><Icon name="refresh" size={15} /></button>
        </div>
      </div>

      {meta.status === 'live' && ads && !ads.enabled && (
        <Panel tone="yellow" shape="cross">
          <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Meta Ads is not reading live yet</div>
          <div style={{ fontSize: '0.84rem', marginTop: 4 }}>{ads.reason}</div>
          <div className="muted" style={{ fontSize: '0.74rem', marginTop: 6 }}>Business settings → Users → System users → nirvana-pms → Assign assets → Ad accounts. The page picks it up on the next refresh.</div>
        </Panel>
      )}
      {(meta.status === 'off' || meta.status === 'error') && (
        <Panel tone="yellow" shape="cross">
          <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>The API is not answering, so no campaigns</div>
          <div style={{ fontSize: '0.84rem', marginTop: 4 }}>{meta.note}</div>
        </Panel>
      )}

      <div className="grid-4">
        <Panel tone="yellow" shape="cross"><div className="stat"><span className="stat__value">{money(spend)}</span><span className="stat__label">Blended spend MTD</span></div></Panel>
        <Panel tone="pink" shape="heart"><div className="stat"><span className="stat__value">{blendedRoas.toFixed(1)}x</span><span className="stat__label">Blended ROAS · target {AD_TARGETS.roas}x</span></div></Panel>
        <Panel tone={blendedCpb <= AD_TARGETS.costPerBooking ? 'green' : 'coral'} shape="triangle"><div className="stat"><span className="stat__value">{money(blendedCpb)}</span><span className="stat__label">Cost per booking · target {money(AD_TARGETS.costPerBooking)}</span></div></Panel>
        <Panel tone="blue" shape="star"><div className="stat"><span className="stat__value">{bookings}</span><span className="stat__label">Direct bookings attributed</span></div></Panel>
      </div>

      <Panel
        tone="white"
        title="Campaigns"
        sub={metaLive ? 'Meta live, month to date · Google Ads not connected' : 'Month to date, once an ad account is connected'}
        action={
          <div className="seg">
            {[['all', 'Both'], ['google', 'Google'], ['meta', 'Meta']].map(([k, l]) => (
              <button type="button" key={k} className={`seg__btn ${platform === k ? 'is-active' : ''}`} onClick={() => setPlatform(k)}>{l}</button>
            ))}
          </div>
        }
      >
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Campaign</th><th>Platform</th><th>Status</th><th className="num">Spend MTD</th><th className="num">Impr.</th><th className="num">Clicks</th><th className="num">CTR</th><th className="num">Conv.</th><th className="num">Cost / booking</th><th className="num">ROAS</th><th>vs target</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}<span className="sub">{r.property}</span></td>
                  <td><span className={`chip chip--${PLATFORM_TONE[r.platform]}`}>{PLATFORM_LABEL[r.platform]}</span></td>
                  <td><span className={`chip ${r.status === 'Active' ? 'chip--green' : r.status === 'Needs approval' ? 'chip--yellow' : 'chip--white'}`}>{r.status}</span></td>
                  <td className="num">{r.status === 'Needs approval' ? <span className="muted">budget {money(r.budget)}</span> : <>{money(r.spend)}{r.budget && r.budgetKind ? <span className="sub">{money(r.budget)}/{r.budgetKind === 'daily' ? 'day' : 'total'}</span> : null}</>}</td>
                  <td className="num">{num(r.impressions)}</td>
                  <td className="num">{num(r.clicks)}</td>
                  <td className="num">{pct(r.ctr)}</td>
                  <td className="num">{r.conversions}{r.conversionKind ? <span className="sub">{r.conversionKind}</span> : null}</td>
                  <td className="num">{r.cpb === null ? '—' : money(r.cpb)}</td>
                  <td className="num">{r.roas === null ? '—' : `${r.roas.toFixed(1)}x`}</td>
                  <td><span className={`chip chip--${SCORE_TONE[r.score]}`}>{r.score}</span></td>
                </tr>
              ))}
              {shown.length === 0 && <tr><td colSpan={11} className="empty">{platform === 'google' ? 'Google Ads is not connected.' : metaLive ? 'No campaigns in this period.' : 'No ad account connected yet.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid-split">
        <Panel tone="green" shape="heart" title="What's working" sub="Under target cost per booking and above target ROAS">
          <ul className="rows">
            {winners.map((r) => (
              <li key={r.id} className="row row--static">
                <span className="row__icon"><Icon name="trend" size={15} /></span>
                <span className="row__main"><span className="row__title">{r.name}</span><span className="row__meta">{PLATFORM_LABEL[r.platform]} · {money(r.cpb)} per booking · {r.roas.toFixed(1)}x</span></span>
                <span className="chip chip--white">Scale?</span>
              </li>
            ))}
            {winners.length === 0 && <li className="empty">Nothing above target yet.</li>}
          </ul>
        </Panel>
        <Panel tone="coral" shape="triangle" title="What's not" sub="Over 1.5x target cost per booking or under half the target ROAS">
          <ul className="rows">
            {losers.map((r) => (
              <li key={r.id} className="row row--static">
                <span className="row__icon"><Icon name="alert" size={15} /></span>
                <span className="row__main"><span className="row__title">{r.name}</span><span className="row__meta">{PLATFORM_LABEL[r.platform]} · {r.cpb === null ? 'no bookings yet' : `${money(r.cpb)} per booking`} · {r.roas === null ? '—' : `${r.roas.toFixed(1)}x`}</span></span>
                <span className="chip chip--white">{r.status === 'Paused' ? 'Paused' : 'Review'}</span>
              </li>
            ))}
            {losers.length === 0 && <li className="empty">Nothing below target.</li>}
          </ul>
        </Panel>
      </div>

      <Panel tone="beige" title="Google Ads" sub="Search campaigns, search terms and negatives">
        <p className="muted" style={{ margin: 0, fontSize: '0.8rem', lineHeight: 1.5 }}>Not connected. When the Google Ads API is wired, the campaigns join the table above and the search terms list returns here with the add-as-negative queue. Until then this section stays empty rather than showing placeholder rows.</p>
      </Panel>
    </div>
  );
}

export default Ads;
