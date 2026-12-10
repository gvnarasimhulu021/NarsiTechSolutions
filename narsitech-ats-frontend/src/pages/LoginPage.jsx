import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, storeAuth, getErrorMessage, getStoredUser } from '../api';

export default function LoginPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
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
    setLoading(true);
    try {
      const res = await api.post('/api/auth/login', form);
      storeAuth(res.data);
      const role = res.data.role;
      navigate(role === 'ADMIN' ? '/admin' : '/candidate');
    } catch (err) {
      setError(getErrorMessage(err, 'Login failed. Please check your credentials.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen pt-28 pb-16 px-6 flex items-center justify-center">
      <div className="w-full max-w-[480px]">
        <div className="text-center mb-8">
          <p className="text-[#22D3EE] font-bold text-xl mb-4">NarsiTech ATS</p>
          <h1 className="text-4xl font-bold text-[#E6EDF7] mb-2">Welcome back</h1>
          <p className="text-[#9FB3CE]">Sign in to continue.</p>
        </div>

        <div className="glass rounded-[20px] p-7 md:p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm px-4 py-3 rounded-xl">{error}</div>
            )}

            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" name="email" type="email" required value={form.email} onChange={handleChange} className="input-field" placeholder="you@example.com" />
            </div>

            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" name="password" type="password" required value={form.password} onChange={handleChange} className="input-field" placeholder="Enter your password" />
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full justify-center !py-3 mt-2">
              {loading ? 'Signing in...' : 'Login'}
            </button>
          </form>

          <p className="mt-6 pt-5 border-t border-white/10 text-center text-sm text-[#9FB3CE]">
            Don&apos;t have an account? <Link to="/register" className="text-[#22D3EE] hover:underline">Register</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
