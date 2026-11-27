import { Link } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { BASELANE, BILLS, RECEIPTS, SPEND_LOG, AMAZON_CARDS, PRICING, PRICING_REQUESTS } from '../../data/admin';
import { money, ago, fmtShort, pct } from '../../utils/format';
import './Finance.css';

const BILL_TONE = { 'Needs approval': 'yellow', 'Ready to pay': 'green', Disputed: 'coral', Paid: 'ink' };
const PROP_TONE = { A22: 'yellow', SAM: 'pink' };

function Finance() {
  return (
    <div className="page fin">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Finance &amp; pricing</h1>
          <p className="page-head__lede">Bills, receipts and the spend log under the $200 rule, plus the PriceLabs read view. Baselane is visible to the CEO only; Kim never files or archives Baselane mail.</p>
        </div>
        <div className="page-head__tools">
          <button type="button" className="btn btn--light"><Icon name="file" size={14} /> Upload receipt</button>
          <Link to="/pms/approvals" className="btn">Open approvals</Link>
        </div>
      </div>

      <div className="fin-top">
        <Panel tone="ink" shape="blob" className="fin-baselane">
          <div className="spread" style={{ marginBottom: '0.8rem' }}>
            <h2 className="panel__title">Baselane</h2>
            <span className="chip chip--yellow">CEO only</span>
          </div>
          <div className="stat-row">
            <div className="stat"><span className="stat__value">{money(BASELANE.payouts7d)}</span><span className="stat__label">Payouts received, 7d</span></div>
            <div className="stat"><span className="stat__value">{BASELANE.billsToPay}</span><span className="stat__label">Bills to pay · {money(BASELANE.billsAmount)}</span></div>
            <div className="stat"><span className="stat__value">{BASELANE.receiptsFiled}<small>/{BASELANE.receiptsFiled + BASELANE.receiptsUnmatched}</small></span><span className="stat__label">Receipts matched</span></div>
          </div>
          <div className="panel__sub">Access method is an open question: CSV import until the API is confirmed.</div>
        </Panel>

        <Panel tone="beige" title="Amazon cards" sub="One card per property; the order form picks the right one">
          <div className="fin-cards">
            {AMAZON_CARDS.map((c) => (
              <div key={c.ending} className={`fin-card fin-card--${c.tone}`}>
                <span className="fin-card__num">•••• {c.ending}</span>
                <span className="fin-card__use">{c.use}</span>
              </div>
            ))}
          </div>
          <div className="muted" style={{ fontSize: '0.7rem', marginTop: '0.6rem' }}>Under $200 routine: Kim pays with the virtual card. Over $200 or non-routine: approval first. Disputed invoices are never paid until reviewed.</div>
        </Panel>
      </div>

      <Panel tone="white" title="Bills to pay" sub="From the Gmail label 04_Finance/Bills_To_Pay">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Vendor</th><th>Property</th><th className="num">Amount</th><th>Due</th><th>Status</th><th /></tr></thead>
            <tbody>
              {BILLS.map((b) => (
                <tr key={b.id}>
                  <td>{b.vendor}</td>
                  <td><span className={`chip chip--${PROP_TONE[b.property]}`}>{b.property}</span></td>
                  <td className="num">{money(b.amount)}{b.amount > 200 && b.status !== 'Paid' && <span className="sub">Over $200</span>}</td>
                  <td className={b.due < new Date() && b.status !== 'Paid' ? 'text-2' : ''}>{fmtShort(b.due)}</td>
                  <td><span className={`chip chip--${BILL_TONE[b.status]}`}>{b.status}</span></td>
                  <td className="num">
                    {b.status === 'Needs approval' && <Link to="/pms/approvals" className="btn btn--light btn--sm">Approve</Link>}
                    {b.status === 'Ready to pay' && <button type="button" className="btn btn--sm">Mark paid</button>}
                    {b.status === 'Disputed' && <span className="muted" style={{ fontSize: '0.7rem' }}>Hold until reviewed</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid-split grid-split--wide">
        <Panel tone="white" title="Receipts" sub="Filed to Receipts > [Property | General Business] > Year > Type > Vendor">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Generated filename</th><th className="num">Amount</th><th>Drive match</th></tr></thead>
              <tbody>
                {RECEIPTS.map((r) => (
                  <tr key={r.id}>
                    <td><code className="fin-filename">{r.filename}</code></td>
                    <td className="num">{money(r.amount, 2)}</td>
                    <td>{r.matched ? <span className="chip chip--green">Matched</span> : <span className="chip chip--yellow">Unmatched</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel tone="white" title="Spend log" sub="Everything charged to the virtual cards">
          <ul className="rows">
            {SPEND_LOG.map((s) => (
              <li key={s.id} className="row row--static">
                <span className={`row__icon row__icon--${PROP_TONE[s.property]}`}><Icon name="dollar" size={15} /></span>
                <span className="row__main">
                  <span className="row__title">{s.what}</span>
                  <span className="row__meta">{s.who} · {s.property} · card {s.card} · {ago(s.at)} ago{s.approval ? ` · ${s.approval}` : ''}</span>
                </span>
                <span className={`chip ${s.amount > 200 ? 'chip--yellow' : 'chip--white'}`}>{money(s.amount, 2)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="section-head"><h2>Pricing</h2><span className="muted" style={{ fontSize: '0.76rem' }}>PriceLabs read view · changes go through Approvals</span></div>
      <div className="grid-3">
        {PRICING.map((p) => {
          const diff = (p.actual - p.recommended) / p.recommended;
          return (
            <Panel key={p.id} tone={PROP_TONE[p.id === 'a22' ? 'A22' : 'SAM']} shape={p.anomaly ? 'triangle' : 'blob'}>
              <div className="spread"><h3 className="panel__title">{p.name}</h3>{p.anomaly && <span className="chip chip--coral">Anomaly</span>}</div>
              <div className="stat-row" style={{ marginTop: '0.6rem' }}>
                <div className="stat"><span className="stat__value">{money(p.actual)}</span><span className="stat__label">Actual tonight</span></div>
                <div className="stat"><span className="stat__value">{money(p.recommended)}</span><span className="stat__label">Recommended</span></div>
                <div className="stat"><span className="stat__value">{diff >= 0 ? '+' : ''}{pct(diff, 0)}</span><span className="stat__label">vs rec.</span></div>
              </div>
              <dl className="facts">
                <dt>Min / max</dt><dd>{money(p.min)} – {money(p.max)}</dd>
                <dt>Min stay</dt><dd>{p.minStay} nights</dd>
                <dt>Occupancy 30d</dt><dd>{pct(p.occupancy30, 0)}</dd>
              </dl>
              {p.anomaly && <div className="chip chip--white" style={{ marginTop: '0.6rem' }}>{p.anomaly} · flagged to the revenue team</div>}
            </Panel>
          );
        })}
      </div>

      <Panel tone="white" title="Pricing change requests" sub="Written approval before anything changes in PriceLabs">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Ref</th><th>Property</th><th>Change</th><th>Requested by</th><th>Age</th><th>Status</th></tr></thead>
            <tbody>
              {PRICING_REQUESTS.map((r) => (
                <tr key={r.id}>
                  <td>{r.ref}</td>
                  <td><span className={`chip chip--${PROP_TONE[r.property]}`}>{r.property}</span></td>
                  <td style={{ whiteSpace: 'normal' }}>{r.change}</td>
                  <td>{r.requestedBy}</td>
                  <td>{r.age}</td>
                  <td>{r.status === 'Waiting' ? <Link to="/pms/approvals" className="chip chip--yellow">Waiting · decide</Link> : <span className="chip chip--green">{r.status}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

export default Finance;
