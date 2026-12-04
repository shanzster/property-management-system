import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../Icon/Icon';
import PdfPages from './PdfPages';
import './PdfPages.css';

/** Full-screen reader for a PDF: the pages as images, large, with the original file as a download link. */
function PdfLightbox({ url, pages, title = 'PDF', onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return createPortal(
    <div className="pdflb" role="dialog" aria-label={title}>
      <div className="pdflb__bar">
        <span className="pdflb__title">{title}</span>
        <a className="btn btn--light btn--sm" href={url} target="_blank" rel="noreferrer" title="Needs “PDF and ZIP files delivery” enabled in Cloudinary, Settings › Security"><Icon name="download" size={12} /> Original file</a>
        <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
      </div>
      <div className="pdflb__body" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="pdflb__sheet"><PdfPages url={url} pages={pages} title={title} width={2000} /></div>
      </div>
    </div>,
    document.body,
  );
}

export default PdfLightbox;
