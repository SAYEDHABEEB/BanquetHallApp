// src/components/ProtectedRoute.jsx — guard routes by auth + permission
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute({ children, perm }) {
  const { user, loading, can } = useAuth();
  if (loading) return <div className="p-8 text-slate-500">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (perm && !can(user.role, perm)) {
    return (
      <div className="p-8 text-center">
        <h2 className="text-2xl font-bold text-slate-700 mb-2">403 — Forbidden</h2>
        <p className="text-slate-500">Your role ({user.role}) doesn't have access to this page.</p>
      </div>
    );
  }
  return children;
}
