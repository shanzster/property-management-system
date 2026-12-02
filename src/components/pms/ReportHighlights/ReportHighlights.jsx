import { Link } from 'react-router-dom';
import Panel from '../Panel/Panel';
import { useReports, latestGenerated, metricOf, deltaOf } from '../../../data/reportStore';
import { HEADLINE_KEYS, fmtMetric, fmtDelta, LOWER_IS_BETTER } from '../../../services/reportBuilder';
import './ReportHighlights.css';

/**
 * The latest generated report's headline numbers, for the dashboards.
 * Bounce rate, social views, reach, open rate, new followers, open inbox items,
 * each with the change since the report before. Empty state points at the page.
 */
function ReportHighlights({ tone = 'white', compact = false }) {
  const list = useReports();
  const { latest, previous } = latestGenerated(list);
  const when = latest?.createdAt ? latest.createdAt.toLocaleDateString([], { month: 'short', day: 'numeric' }) : null;

  return (
    <Panel tone={tone} title="Latest report" sub={latest ? `${latest.title} · ${when}` : 'No report generated yet'} action={<Link to="/pms/reports" className="link" style={{ fontSize: '0.74rem' }}>{latest ? 'All reports' : 'Generate one'}</Link>} className={`rh ${compact ? 'rh--compact' : ''}`}>
      {!latest && <div className="muted" style={{ fontSize: '0.78rem' }}>Open Reports and click Generate to snapshot bounce rate, social views, reach and the rest from the live sources. The numbers then show here.</div>}
      {latest && (
        <div className="rh-grid">
          {HEADLINE_KEYS.map((key) => {
            const mt = metricOf(latest, key);
            if (!mt) return null;
            const d = previous ? deltaOf(latest, previous, key) : null;
            const good = d == null || d === 0 ? null : (LOWER_IS_BETTER.has(key) ? d < 0 : d > 0);
            return (
              <div key={key} className="rh-tile">
                <span className="rh-tile__value tabular">{fmtMetric(mt)}</span>
                <span className="rh-tile__label">{mt.label}</span>
                {d != null && d !== 0 && <span className={`rh-tile__delta ${good ? 'is-good' : 'is-bad'}`}>{fmtDelta(mt, d)} vs last</span>}
                {mt.value == null && <span className="rh-tile__delta">source {mt.source}</span>}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

export default ReportHighlights;
