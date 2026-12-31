import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { getStoredUser, clearAuth } from '../api';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const navigate = useNavigate();
  useLocation(); // keep stored auth state fresh when routes change
  const user = getStoredUser();
  const isAdmin = user?.role === 'ADMIN';

  const logout = () => {
    clearAuth();
    setOpen(false);
    navigate('/');
  };

  const openDeleteModal = () => {
    setDeleteError('');
    setShowDeleteModal(true);
  };

  const closeDeleteModal = () => {
    setShowDeleteModal(false);
    setDeleteError('');
  };

  const confirmDelete = async () => {
    setDeleteError('');
    setDeleting(true);
    try {
      const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080';
      const token = localStorage.getItem('nt_token');
      const res = await fetch(`${baseUrl}/api/auth/me`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        let message = 'Could not delete your account. Please try again.';
        try {
          const data = await res.json();
          message = data?.message || data?.error || message;
        } catch {
          // ignore non-JSON error responses
        }
        throw new Error(message);
      }
      clearAuth();
      closeDeleteModal();
      setOpen(false);
      navigate('/login');
    } catch (err) {
      const backendMessage = err?.response?.data?.message || err?.response?.data?.error;
      setDeleteError(backendMessage || err?.message || 'Could not delete your account. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const linkBase = 'text-sm font-medium transition-colors';
  const linkClass = ({ isActive }) => `${linkBase} ${isActive ? 'text-cyan-300' : 'text-[#9FB3CE] hover:text-[#E6EDF7]'}`;

  const candidateLinks = (
    <NavLink to="/candidate/jobs" className={linkClass} onClick={() => setOpen(false)}>Job Board</NavLink>
  );

  const adminLinks = (
    <>
      <NavLink to="/admin/dashboard" className={linkClass} onClick={() => setOpen(false)}>Dashboard</NavLink>
      <NavLink to="/admin/jobs" className={linkClass} onClick={() => setOpen(false)}>Jobs</NavLink>
      <NavLink to="/admin/applicants" className={linkClass} onClick={() => setOpen(false)}>Applicants</NavLink>
    </>
  );

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 bg-[#060B18]/80 backdrop-blur-md border-b border-white/5">
        <nav className="max-w-[1280px] mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <Link to="/" className="text-base sm:text-xl font-bold text-[#22D3EE] tracking-tight whitespace-nowrap">NarsiTech ATS</Link>
            {!user && (
              <div className="flex md:hidden items-center gap-1.5 shrink-0">
                <Link to="/login" className="btn-secondary !py-1.5 !px-2 text-[11px] sm:text-xs whitespace-nowrap">Login</Link>
                <Link to="/register" className="btn-primary !py-1.5 !px-2 text-[11px] sm:text-xs whitespace-nowrap">Sign Up</Link>
              </div>
            )}
          </div>

          <div className="hidden md:flex items-center gap-6">
            {!user && (
              <>
                <a href="/#jobs" className="text-sm font-medium text-[#9FB3CE] hover:text-[#E6EDF7]">Jobs</a>
                <Link to="/login" className="btn-secondary !py-2 !px-4 text-sm">Login</Link>
                <Link to="/register" className="btn-primary !py-2 !px-4 text-sm">Get Started</Link>
              </>
            )}
            {user && !isAdmin && candidateLinks}
            {user && isAdmin && adminLinks}
            {user && (
              <div className="flex items-center gap-4 pl-2">
                <span className="text-sm text-[#9FB3CE]">{isAdmin ? <span className="text-[#E6EDF7] font-medium">ADMIN</span> : user.fullName?.split(' ')[0]}</span>
                <button onClick={logout} className="text-sm text-[#9FB3CE] hover:text-white inline-flex items-center gap-1.5">
                  <LogOut size={15} /> Logout
                </button>
                <button onClick={openDeleteModal} className="text-sm text-red-400 hover:text-red-300 inline-flex items-center gap-1.5">
                  <Trash2 size={15} /> Delete Account
                </button>
              </div>
            )}
          </div>

          <button className="md:hidden p-2 text-[#9FB3CE] hover:text-white" onClick={() => setOpen(!open)} aria-label="Toggle menu">
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </nav>

        {open && (
          <div className="md:hidden border-t border-white/10 bg-[#060B18]/95 px-6 py-4 flex flex-col gap-3">
            {!user && (
              <a href="/#jobs" onClick={() => setOpen(false)} className="text-sm font-medium text-[#9FB3CE]">Jobs</a>
            )}
            {user && !isAdmin && candidateLinks}
            {user && isAdmin && <div className="flex flex-col gap-3">{adminLinks}</div>}
            {user && (
              <>
                <button onClick={logout} className="text-left text-sm text-[#9FB3CE] hover:text-white inline-flex items-center gap-1.5 pt-2 border-t border-white/10">
                  <LogOut size={15} /> Logout
                </button>
                <button onClick={openDeleteModal} className="text-left text-sm text-red-400 hover:text-red-300 inline-flex items-center gap-1.5">
                  <Trash2 size={15} /> Delete Account
                </button>
              </>
            )}
          </div>
        )}
      </header>

      {showDeleteModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center px-4 bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Delete account confirmation">
          <div className="glass-strong rounded-[20px] p-6 md:p-7 w-full max-w-md border border-red-500/30 shadow-2xl">
            <div className="flex items-center gap-3 mb-3">
              <span className="w-10 h-10 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                <Trash2 size={18} />
              </span>
              <h3 className="text-lg font-bold text-[#E6EDF7]">Delete your account?</h3>
            </div>
            <p className="text-sm text-[#9FB3CE] leading-6">
              This will permanently delete your account, applications, and uploaded resumes.
            </p>
            {deleteError && (
              <div className="mt-4 bg-red-500/10 border border-red-500/30 text-red-300 text-sm px-3 py-2 rounded-xl">{deleteError}</div>
            )}
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={deleting}
                className="btn-secondary flex-1 justify-center !py-2.5 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="flex-1 justify-center !py-2.5 !px-4 rounded-xl text-sm font-bold bg-red-600 hover:bg-red-500 text-white transition-colors disabled:opacity-60 inline-flex items-center gap-2"
              >
                {deleting ? 'Deleting...' : 'Yes, Delete My Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
