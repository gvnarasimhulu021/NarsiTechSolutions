import { Navigate } from 'react-router-dom';
import { getStoredUser } from '../api';

export default function ProtectedRoute({ children, role }) {
  const user = getStoredUser();
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) {
    return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/candidate'} replace />;
  }
  return children;
}
