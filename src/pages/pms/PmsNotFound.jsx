import { Link } from 'react-router-dom';

function PmsNotFound() {
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Not found</h1>
          <p className="page-head__lede">That section does not exist. <Link className="link" to="/pms">Back to the dashboard</Link>.</p>
        </div>
      </div>
    </div>
  );
}

export default PmsNotFound;
