import { Link } from 'react-router-dom';
import Panel from '../Panel/Panel';
import { useReports, latestGenerated, metricOf } from '../../../data/reportStore';
import { HEADLINE_KEYS, fmtMetric, compareMetric } from '../../../services/reportBuilder';
import './ReportHighlights.css';

/**
 * The latest generated report's headline numbers, for the dashboards.
 * Bounce rate, social views, reach, open rate, new followers, open inbox items,
 * each as this week next to last week with the change, always shown (so a flat
 * week reads "no change", a first week reads "no last week yet"). Empty state
 * points at the page.
 */
function ReportHighlights({ tone = 'white', compact = false }) {
  const list = useReports();
  const { latest, previous } = latestGenerated(list);
  const day = (d) => d?.toLocaleDateString([], { month: 'short', day: 'numeric' });
  const when = day(latest?.createdAt);

  return (
    <Panel tone={tone} title="Latest report" sub={latest ? `${latest.title} · ${when}${previous ? ` · vs last week ${day(previous.createdAt)}` : ' · first week'}` : 'No report generated yet'} action={<Link to="/pms/reports" className="link" style={{ fontSize: '0.74rem' }}>{latest ? 'All reports' : 'Generate one'}</Link>} className={`rh ${compact ? 'rh--compact' : ''}`}>
      {!latest && <div className="muted" style={{ fontSize: '0.78rem' }}>Open Reports and click Generate to snapshot bounce rate, social views, reach and the rest from the live sources. The numbers then show here.</div>}
      {latest && (
        <div className="rh-grid">
          {HEADLINE_KEYS.map((key) => {
            const mt = metricOf(latest, key);
            if (!mt) return null;
            const last = previous ? metricOf(previous, key) : null;
            const c = compareMetric(mt, last);
            return (
              <div key={key} className="rh-tile">
                <span className="rh-tile__value tabular">{fmtMetric(mt)}</span>
                <span className="rh-tile__label">{mt.label}</span>
                {mt.value == null
                  ? <span className="rh-tile__delta">source {mt.source}</span>
                  : !previous
                    ? <span className="rh-tile__delta">no last week yet</span>
                    : (
                      <span className={`rh-tile__delta ${c.good === true ? 'is-good' : c.good === false ? 'is-bad' : ''}`}>
                        <span className="rh-tile__last tabular">last wk {fmtMetric(last)}</span> · {c.text}{c.rel ? ` (${c.rel})` : ''}
                      </span>
                    )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

export default ReportHighlights;
