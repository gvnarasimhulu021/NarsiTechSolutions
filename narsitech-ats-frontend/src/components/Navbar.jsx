import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { getStoredUser, clearAuth } from '../api';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const user = getStoredUser();
  const isAdmin = user?.role === 'ADMIN';

  const logout = () => {
    clearAuth();
    setOpen(false);
    navigate('/');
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
    <header className="fixed top-0 left-0 right-0 z-50 bg-[#060B18]/80 backdrop-blur-md border-b border-white/5">
      <nav className="max-w-[1280px] mx-auto px-6 py-4 flex items-center justify-between">
        <Link to="/" className="text-xl font-bold text-[#22D3EE] tracking-tight">NarsiTech ATS</Link>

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
            <>
              <a href="/#jobs" onClick={() => setOpen(false)} className="text-sm text-[#9FB3CE]">Jobs</a>
              <Link to="/login" onClick={() => setOpen(false)} className="btn-secondary !py-2 justify-center">Login</Link>
              <Link to="/register" onClick={() => setOpen(false)} className="btn-primary !py-2 justify-center">Get Started</Link>
            </>
          )}
          {user && !isAdmin && candidateLinks}
          {user && isAdmin && <div className="flex flex-col gap-3">{adminLinks}</div>}
          {user && (
            <button onClick={logout} className="text-left text-sm text-[#9FB3CE] hover:text-white inline-flex items-center gap-1.5 pt-2 border-t border-white/10">
              <LogOut size={15} /> Logout
            </button>
          )}
        </div>
      )}
    </header>
  );
}
