import { useState } from 'react';
import Icon from '../Icon/Icon';
import { addMonths, isSameDay, isToday, isoWeek, monthGrid, WEEKDAYS_SHORT } from '../../../utils/dates';
import './MiniCalendar.css';

/**
 * Month picker from DESIGN.md: pink month pill between arrows, MO–SU header,
 * ink circle on the selected day, dots on days that carry events, ISO week chips.
 * @param {Date}     value       Selected day
 * @param {Function} onChange    (Date) => void
 * @param {Function} hasEvents   (Date) => boolean | 'yellow' | 'pink' | ...
 * @param {boolean}  showWeeks   Show the W-number column
 */
function MiniCalendar({ value, onChange, hasEvents, showWeeks = true, compact = false }) {
  const [cursor, setCursor] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1));
  const rows = monthGrid(cursor);
  const monthLabel = cursor.toLocaleDateString([], { month: 'short', year: 'numeric' });

  return (
    <div className={`mcal ${compact ? 'mcal--compact' : ''}`}>
      <div className="mcal__nav">
        <button type="button" className="mcal__arrow" aria-label="Previous month" onClick={() => setCursor((c) => addMonths(c, -1))}>
          <Icon name="chevronLeft" size={16} strokeWidth={2.2} />
        </button>
        <span className="chip chip--pink chip--lg">{monthLabel}</span>
        <button type="button" className="mcal__arrow" aria-label="Next month" onClick={() => setCursor((c) => addMonths(c, 1))}>
          <Icon name="chevronRight" size={16} strokeWidth={2.2} />
        </button>
      </div>

      <div className={`mcal__grid ${showWeeks ? 'mcal__grid--weeks' : ''}`} role="grid">
        {WEEKDAYS_SHORT.map((w) => (
          <div key={w} className="mcal__wd" role="columnheader">{w}</div>
        ))}
        {showWeeks && <div className="mcal__wd" />}
        {rows.map((row) => (
          <RowFragment key={row[0].toISOString()} row={row} cursor={cursor} value={value} onChange={onChange} hasEvents={hasEvents} showWeeks={showWeeks} />
        ))}
      </div>
    </div>
  );
}

function RowFragment({ row, cursor, value, onChange, hasEvents, showWeeks }) {
  return (
    <>
      {row.map((d) => {
        const outside = d.getMonth() !== cursor.getMonth();
        const selected = isSameDay(d, value);
        const ev = hasEvents ? hasEvents(d) : false;
        return (
          <button
            type="button"
            key={d.toISOString()}
            role="gridcell"
            aria-selected={selected}
            className={`mcal__day ${outside ? 'is-outside' : ''} ${selected ? 'is-selected' : ''} ${isToday(d) ? 'is-today' : ''}`}
            onClick={() => onChange?.(d)}
          >
            <span>{d.getDate()}</span>
            {ev && <i className={`mcal__dot ${typeof ev === 'string' ? `mcal__dot--${ev}` : ''}`} />}
          </button>
        );
      })}
      {showWeeks && <span className="mcal__week">W{isoWeek(row[0])}</span>}
    </>
  );
}

export default MiniCalendar;
