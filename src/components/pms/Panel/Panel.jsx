/**
 * Pastel panel from DESIGN.md section 6.
 * @param {'beige'|'white'|'yellow'|'pink'|'green'|'blue'|'coral'|'lilac'|'ink'} tone
 * @param {'cross'|'heart'|'triangle'|'star'|'blob'} shape  Faint decorative shape in the top-right corner
 */
function Panel({ tone = 'beige', shape, title, sub, action, flush = false, className = '', as: Tag = 'section', children, ...rest }) {
  return (
    <Tag className={`panel panel--${tone} ${flush ? 'panel--flush' : ''} ${className}`.trim()} {...rest}>
      {shape && <Shape kind={shape} />}
      {(title || action) && (
        <header className="panel__head">
          <div>
            {title && <h2 className="panel__title">{title}</h2>}
            {sub && <div className="panel__sub">{sub}</div>}
          </div>
          {action && <div className="panel__action">{action}</div>}
        </header>
      )}
      {children}
    </Tag>
  );
}

export function Shape({ kind }) {
  const paths = {
    cross: <path d="M35 10h30v25h25v30H65v25H35V65H10V35h25z" />,
    heart: <path d="M50 92S8 64 8 36C8 22 19 11 32 11c8 0 14 4 18 10 4-6 10-10 18-10 13 0 24 11 24 25 0 28-42 56-42 56z" />,
    triangle: <path d="M50 8 96 90H4z" />,
    star: <path d="m50 4 11 30 32 2-25 20 9 31-27-18-27 18 9-31L7 36l32-2z" />,
    blob: <path d="M70 12c18 6 28 28 22 48S64 96 42 90 6 64 10 42 52 6 70 12z" />,
  };
  return (
    <svg className="panel__shape" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
      {paths[kind] ?? paths.blob}
    </svg>
  );
}

export default Panel;
