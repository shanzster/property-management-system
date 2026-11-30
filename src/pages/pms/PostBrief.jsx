/**
 * The planning brief a post carries when it came from a monthly calendar
 * spreadsheet (scripts/import-posts.mjs): hook id and type, 4P pillar,
 * objective, B-roll reference, concept and shots, CTA. Read-only; the sheet
 * stays the source and a re-import refreshes it.
 */
export default function PostBrief({ brief, compact = false }) {
  if (!brief) return null;
  const facts = [
    ['Hook', [brief.hookId, brief.hookType].filter(Boolean).join(' · ')],
    ['Pillar', brief.fourP ? `${brief.fourP.charAt(0)}${brief.fourP.slice(1).toLowerCase()}` : ''],
    ['Objective', brief.objective],
    ['B-roll', brief.broll],
    ['Slot', brief.slot],
    ['CTA', brief.cta],
  ].filter(([, v]) => v);
  return (
    <div className="brief">
      <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Brief from the calendar</div>
      {brief.concept && <p className="brief__concept">{brief.concept}</p>}
      <dl className={`facts ${compact ? 'facts--compact' : ''}`}>
        {facts.map(([k, v]) => <Fact key={k} k={k} v={v} />)}
      </dl>
      {brief.source && <div className="muted brief__source">{brief.source}</div>}
    </div>
  );
}

const Fact = ({ k, v }) => <><dt>{k}</dt><dd>{v}</dd></>;
