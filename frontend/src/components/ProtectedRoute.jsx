import { Navigate, Outlet, useLocation } from 'react-router-dom';

const readStoredUser = () => {
  if (typeof window === 'undefined') {
    return null;
  }

  const raw = localStorage.getItem('authUser');
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    console.warn('Failed to parse stored auth user:', error);
    return null;
  }
};

const resolveFallbackPath = (role) => {
  if (role === 'admin') {
    return '/dashboard';
  }

  return '/report';
};

function ProtectedRoute({ allowedRoles = [] }) {
  const location = useLocation();
  const token = typeof window === 'undefined' ? null : localStorage.getItem('authToken');
  const user = readStoredUser();
  const role = user?.role ?? null;

  if (!token || !role) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    const fallback = resolveFallbackPath(role);
    return <Navigate to={fallback} replace />;
  }

  return <Outlet />;
}

export default ProtectedRoute;
