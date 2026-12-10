import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, storeAuth, getErrorMessage, getStoredUser } from '../api';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [roleTab, setRoleTab] = useState(searchParams.get('role') === 'ADMIN' ? 'ADMIN' : 'CANDIDATE');
  const [form, setForm] = useState({ fullName: '', email: '', password: '', adminSecretCode: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const user = getStoredUser();
    if (user) navigate(user.role === 'ADMIN' ? '/admin' : '/candidate', { replace: true });
  }, [navigate]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (roleTab === 'ADMIN' && !form.adminSecretCode.trim()) {
      setError('Company Admin Code is required for admin registration.');
      return;
    }
    setLoading(true);
    try {
      const payload = {
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        role: roleTab,
        adminSecretCode: roleTab === 'ADMIN' ? form.adminSecretCode : undefined,
      };
      const res = await api.post('/api/auth/register', payload);
      storeAuth(res.data);
      navigate(res.data.role === 'ADMIN' ? '/admin' : '/candidate');
    } catch (err) {
      setError(getErrorMessage(err, 'Registration failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen pt-28 pb-16 px-6 flex items-center justify-center">
      <div className="w-full max-w-[520px]">
        <div className="text-center mb-8">
          <p className="text-[#22D3EE] font-bold text-xl mb-4">NarsiTech ATS</p>
          <h1 className="text-4xl font-bold text-[#E6EDF7] mb-2">Create your account</h1>
          <p className="text-[#9FB3CE]">Instant access, no email verification.</p>
        </div>

        <div className="glass rounded-[20px] p-7 md:p-8">
          <div className="grid grid-cols-2 gap-2 p-1 bg-white/5 rounded-xl border border-white/10 mb-6">
            <button
              type="button"
              onClick={() => setRoleTab('CANDIDATE')}
              className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-all ${roleTab === 'CANDIDATE' ? 'bg-[#22D3EE]/15 text-[#67E8F9] border border-[#22D3EE]/25' : 'text-[#9FB3CE] border border-transparent hover:text-[#E6EDF7]'}`}
            >
              Candidate
            </button>
            <button
              type="button"
              onClick={() => setRoleTab('ADMIN')}
              className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-all ${roleTab === 'ADMIN' ? 'bg-[#22D3EE]/15 text-[#67E8F9] border border-[#22D3EE]/25' : 'text-[#9FB3CE] border border-transparent hover:text-[#E6EDF7]'}`}
            >
              Company Admin
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm px-4 py-3 rounded-xl">{error}</div>
            )}

            <div>
              <label className="label" htmlFor="fullName">Full name</label>
              <input id="fullName" name="fullName" type="text" required value={form.fullName} onChange={handleChange} className="input-field" placeholder="Your full name" />
            </div>

            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" name="email" type="email" required value={form.email} onChange={handleChange} className="input-field" placeholder="you@example.com" />
            </div>

            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" name="password" type="password" required minLength={6} value={form.password} onChange={handleChange} className="input-field" placeholder="Minimum 6 characters" />
            </div>

            {roleTab === 'ADMIN' && (
              <div>
                <label className="label" htmlFor="adminSecretCode">Company Admin Code (admins only)</label>
                <input id="adminSecretCode" name="adminSecretCode" type="password" value={form.adminSecretCode} onChange={handleChange} className="input-field" placeholder="Enter company admin code" />
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full justify-center !py-3 mt-2">
              {loading ? 'Creating account...' : 'Register'}
            </button>
          </form>

          <p className="mt-6 pt-5 border-t border-white/10 text-center text-sm text-[#9FB3CE]">
            Already have an account? <Link to="/login" className="text-[#22D3EE] hover:underline">Login</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
