import { lazy, Suspense } from 'react';

const Brain3D = lazy(() => import('../../components/pms/Brain3D/Brain3D'));

/** The Business Brain full screen: every file in 01_BUSINESS BRAIN as the brain it is. */
function BusinessBrain() {
  return (
    <div className="page" style={{ gap: '0.6rem' }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-head__title">Business Brain</h1>
          <p className="page-head__lede">Every file in 01_BUSINESS BRAIN and how they link, as the brain it is. The control files sit in the middle and route every session to its folder. Drag to turn, scroll to zoom, click a file to see what it points to and what points to it, or pick a project to see what it loads.</p>
        </div>
      </div>
      <Suspense fallback={<div className="empty" style={{ height: 'calc(100vh - 190px)' }}>Waking the brain…</div>}><Brain3D height="calc(100vh - 190px)" /></Suspense>
    </div>
  );
}

export default BusinessBrain;
