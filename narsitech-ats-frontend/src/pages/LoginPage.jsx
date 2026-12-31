import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getStoredUser, storeAuth } from '../api';
import AuthOtpFlow from '../components/AuthOtpFlow';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const user = getStoredUser();
    if (user) navigate(user.role === 'ADMIN' ? '/admin' : '/candidate', { replace: true });
  }, [navigate]);

  const validate = (v) => {
    const errors = {};
    if (!v.email || !EMAIL_PATTERN.test(v.email.trim())) errors.email = 'Enter a valid email address.';
    if (!v.password) errors.password = 'Password is required.';
    return errors;
  };

  return (
    <main className="min-h-screen pt-28 pb-16 px-6 flex items-center justify-center">
      <div className="w-full max-w-[520px]">
        <div className="text-center mb-8">
          <p className="text-[#22D3EE] font-bold text-xl mb-4">NarsiTech ATS</p>
          <h1 className="text-4xl font-bold text-[#E6EDF7] mb-2">Welcome back</h1>
          <p className="text-[#9FB3CE]">Sign in to continue. Verify your email with a 6-digit code.</p>
        </div>

        <AuthOtpFlow
          purpose="LOGIN"
          initialValues={{ email: '', password: '' }}
          validate={validate}
          onAuthenticated={(auth) => {
            storeAuth(auth);
            navigate(auth.role === 'ADMIN' ? '/admin' : '/candidate');
          }}
        />

        <p className="mt-6 pt-5 border-t border-white/10 text-center text-sm text-[#9FB3CE]">
          Don&apos;t have an account? <Link to="/register" className="text-[#22D3EE] hover:underline">Register</Link>
        </p>
      </div>
    </main>
  );
}
