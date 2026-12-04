import { useEffect, useState } from 'react';
import { pdfPageUrl } from '../../../services/media';
import './PdfPages.css';

/**
 * A PDF shown as its pages, rendered by Cloudinary as images. Cloudinary blocks
 * raw PDF delivery on most plans (the file itself answers 401, so a browser
 * viewer says "Failed to load PDF document"), but page-to-image transforms are
 * always allowed. Pages load one after another until one fails or `pages`
 * (known from the upload) runs out. Non-Cloudinary URLs fall back to an iframe.
 */
const MAX_PAGES = 40;

function PdfPages({ url, pages = null, title = 'PDF', width = 1400 }) {
  const [count, setCount] = useState(1); // pages we try to show
  const [done, setDone] = useState(false);
  useEffect(() => { setCount(1); setDone(false); }, [url]);
  const first = pdfPageUrl(url, 1, width);
  if (!first) return <iframe className="pdfp__frame" src={`${url}#toolbar=0&view=FitH`} title={title} />;
  const limit = pages ?? MAX_PAGES;
  const more = () => { if (!done && count < limit) setCount((n) => n + 1); else setDone(true); };
  return (
    <div className="pdfp">
      {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
        <img
          key={n}
          className="pdfp__page"
          src={pdfPageUrl(url, n, width)}
          alt={`${title}, page ${n}`}
          loading={n === 1 ? 'eager' : 'lazy'}
          onLoad={() => { if (n === count) more(); }}
          onError={(e) => { if (n > 1) { e.currentTarget.remove(); setDone(true); } else { e.currentTarget.alt = 'This page could not be rendered.'; } }}
        />
      ))}
      <div className="pdfp__foot muted">{done || count >= limit ? `${count} page${count === 1 ? '' : 's'}` : 'Loading pages…'}</div>
    </div>
  );
}

export default PdfPages;
