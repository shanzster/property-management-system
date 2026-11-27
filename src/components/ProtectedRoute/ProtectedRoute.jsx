import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * Renders children only when a PMS user is signed in.
 * Otherwise sends the visitor to the login page and remembers where they were going.
 */
function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/pms/login" replace state={{ from: location }} />;
  }

  return children;
}

export default ProtectedRoute;
