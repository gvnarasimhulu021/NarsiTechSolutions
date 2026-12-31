import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getStoredUser, storeAuth } from '../api';
import AuthOtpFlow from '../components/AuthOtpFlow';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const user = getStoredUser();
    if (user) navigate(user.role === 'ADMIN' ? '/admin' : '/candidate', { replace: true });
  }, [navigate]);

  const validate = (v) => {
    const errors = {};
    if (!v.fullName || !v.fullName.trim()) errors.fullName = 'Full name is required.';
    if (!v.email || !EMAIL_PATTERN.test(v.email.trim())) errors.email = 'Enter a valid email address.';
    if (!v.password) errors.password = 'Password is required.';
    else if (v.password.length < 6) errors.password = 'Password must be at least 6 characters.';
    if (v.role === 'ADMIN' && (!v.adminSecretCode || !v.adminSecretCode.trim())) {
      errors.adminSecretCode = 'Company Admin Code is required for admin registration.';
    }
    return errors;
  };

  return (
    <main className="min-h-screen pt-28 pb-16 px-6 flex items-center justify-center">
      <div className="w-full max-w-[520px]">
        <div className="text-center mb-8">
          <p className="text-[#22D3EE] font-bold text-xl mb-4">NarsiTech ATS</p>
          <h1 className="text-4xl font-bold text-[#E6EDF7] mb-2">Create your account</h1>
          <p className="text-[#9FB3CE]">Register, verify your email with a 6-digit code, then continue.</p>
        </div>

        <AuthOtpFlow
          purpose="REGISTER"
          initialValues={{ fullName: '', email: '', password: '', role: searchParams.get('role') === 'ADMIN' ? 'ADMIN' : 'CANDIDATE', adminSecretCode: '' }}
          validate={validate}
          onAuthenticated={(auth) => {
            storeAuth(auth);
            navigate(auth.role === 'ADMIN' ? '/admin' : '/candidate');
          }}
        />

        <p className="mt-6 pt-5 border-t border-white/10 text-center text-sm text-[#9FB3CE]">
          Already have an account? <Link to="/login" className="text-[#22D3EE] hover:underline">Login</Link>
        </p>
      </div>
    </main>
  );
}
