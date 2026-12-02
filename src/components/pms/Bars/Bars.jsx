import { useState } from 'react';
import { num } from '../../../utils/format';
import './Bars.css';

const fmtDay = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' });

/**
 * One series of daily values as bars. `series` is [{ date: 'YYYY-MM-DD', value }], oldest first.
 * Hover a bar for the value and date; the others dim. Text stays in text tokens.
 */
export function DailyBars({ series, label, tone = 'green', height = 120, fmt = num }) {
  const [hover, setHover] = useState(null);
  if (!series?.length) return <div className="empty">No daily values yet.</div>;
  const max = Math.max(1, ...series.map((d) => d.value));
  const total = series.reduce((s, d) => s + d.value, 0);
  return (
    <div className="sa-bars" onMouseLeave={() => setHover(null)}>
      <div className="sa-bars__plot" style={{ height }}>
        {series.map((d, i) => (
          <span key={d.date} className={`sa-bars__col ${hover === i ? 'is-hover' : ''}`} onMouseEnter={() => setHover(i)}>
            <span className={`sa-bars__bar sa-bars__bar--${tone}`} style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }} />
          </span>
        ))}
      </div>
      <div className="sa-bars__axis">
        <span>{fmtDay(series[0].date)}</span>
        <span className="sa-bars__tip">{hover != null ? <><strong className="tabular">{fmt(series[hover].value)}</strong> {label} · {fmtDay(series[hover].date)}</> : <span className="muted">{fmt(total)} {label} · {series.length} days · hover a bar</span>}</span>
        <span>{fmtDay(series[series.length - 1].date)}</span>
      </div>
    </div>
  );
}

/** Horizontal bars for a breakdown: [{ key, label?, value }], one hue, value and share on the right. */
export function HBars({ rows, label, total, tone = 'pink', fmt = num }) {
  if (!rows?.length) return <div className="empty">Nothing to break down yet.</div>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  const sum = total ?? rows.reduce((s, r) => s + r.value, 0);
  return (
    <ul className="sa-hbars">
      {rows.map((r) => (
        <li key={r.key} className="sa-hbar" title={`${fmt(r.value)} ${label}`}>
          <span className="sa-hbar__label">{r.label ?? r.key}</span>
          <span className="sa-hbar__track"><span className={`sa-hbar__fill sa-hbar__fill--${tone}`} style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="sa-hbar__value tabular">{fmt(r.value)}<small>{sum ? ` · ${Math.round((r.value / sum) * 100)}%` : ''}</small></span>
        </li>
      ))}
    </ul>
  );
}
