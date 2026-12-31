import { useEffect, useRef, useState } from 'react';
import { api, getErrorMessage } from '../api';

const OTP_LENGTH = 6;
const COOLDOWN_SECONDS = 60;

export default function AuthOtpFlow({ purpose, initialValues, validate, onAuthenticated }) {
  const isLogin = purpose === 'LOGIN';
  const [step, setStep] = useState('details');
  const [values, setValues] = useState({ ...initialValues });
  const [roleTab, setRoleTab] = useState(initialValues.role === 'ADMIN' ? 'ADMIN' : 'CANDIDATE');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(''));
  const otp = otpDigits.join('');
  const [otpError, setOtpError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const otpInputsRef = useRef([]);

  // 60 second resend cooldown countdown
  useEffect(() => {
    if (step !== 'otp' || cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [step, cooldown]);

  // Auto-focus the first OTP box when the verify step is shown
  useEffect(() => {
    if (step === 'otp') {
      const first = otpInputsRef.current[0];
      if (first && typeof first.focus === 'function') first.focus();
    }
  }, [step]);

  const showToast = (type, text) => {
    setToast({ type, text });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  };

  const handleChange = (e) => {
    const name = e.target.name;
    setValues((prev) => ({ ...prev, [name]: e.target.value }));
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleRoleTab = (tab) => {
    setRoleTab(tab);
    setValues((prev) => ({ ...prev, role: tab }));
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setFormError('');
    const v = validate(values) || {};
    setErrors(v);
    if (Object.keys(v).length > 0) return;
    setSendingOtp(true);
    try {
      await api.post('/api/auth/request-otp', { email: values.email.trim(), purpose });
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setOtpError('');
      setStep('otp');
      setCooldown(COOLDOWN_SECONDS);
      showToast('success', 'Verification code sent. Check your email.');
    } catch (err) {
      const message = getErrorMessage(err, 'Failed to send the verification code. Please try again.');
      setFormError(message);
      showToast('error', message);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    try {
      await api.post('/api/auth/request-otp', { email: values.email.trim(), purpose });
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setOtpError('');
      setCooldown(COOLDOWN_SECONDS);
      showToast('success', 'A new verification code has been sent.');
    } catch (err) {
      const message = getErrorMessage(err, 'Failed to resend the code. Please try again.');
      setOtpError(message);
      showToast('error', message);
    } finally {
      setResending(false);
    }
  };

  const handleChangeEmail = () => {
    setStep('details');
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setOtpError('');
    setFormError('');
    setCooldown(0);
  };

  const handleOtpChange = (index, raw) => {
    const digits = raw.replace(/\D/g, '');
    const next = [...otpDigits];
    if (digits.length <= 1) {
      // Single digit replaces the current box; empty string clears it.
      next[index] = digits;
      setOtpDigits(next);
      if (digits) {
        otpInputsRef.current[Math.min(index + 1, OTP_LENGTH - 1)]?.focus();
      }
      return;
    }
    // Multiple digits (paste / autofill) fill consecutive boxes from this index.
    for (let i = 0; i < digits.length && index + i < OTP_LENGTH; i++) {
      next[index + i] = digits[i];
    }
    setOtpDigits(next);
    otpInputsRef.current[Math.min(index + digits.length, OTP_LENGTH - 1)]?.focus();
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const next = [...otpDigits];
      if (next[index]) {
        // Current box has a digit: clear it and stay focused here.
        next[index] = '';
        setOtpDigits(next);
      } else if (index > 0) {
        // Current box is empty: move to the previous box and clear it.
        next[index - 1] = '';
        setOtpDigits(next);
        otpInputsRef.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpInputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault();
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const text = e.clipboardData ? e.clipboardData.getData('text') : '';
    const digits = text.replace(/\D/g, '').slice(0, OTP_LENGTH).split('');
    if (digits.length === 0) return;
    setOtpDigits(Array.from({ length: OTP_LENGTH }, (_, i) => digits[i] || ''));
    otpInputsRef.current[Math.min(digits.length, OTP_LENGTH - 1)]?.focus();
  };

  const handleVerify = async () => {
    setOtpError('');
    if (!/^\d{6}$/.test(otp)) {
      setOtpError('Please enter the 6-digit code.');
      return;
    }
    setVerifying(true);
    try {
      const res = await api.post('/api/auth/verify-otp', { email: values.email.trim(), otp, purpose });
      const verificationToken = res.data && res.data.verificationToken;
      if (!verificationToken) {
        throw new Error('Verification token missing.');
      }
      let payload;
      if (isLogin) {
        payload = { email: values.email.trim(), password: values.password, verificationToken };
      } else {
        payload = {
          fullName: (values.fullName || '').trim(),
          email: values.email.trim(),
          password: values.password,
          role: roleTab,
          verificationToken,
        };
        if (roleTab === 'ADMIN') payload.adminSecretCode = (values.adminSecretCode || '').trim();
      }
      const authRes = await api.post(isLogin ? '/api/auth/login' : '/api/auth/register', payload);
      onAuthenticated(authRes.data);
    } catch (err) {
      setOtpError(getErrorMessage(err, 'Verification failed. Please try again.'));
    } finally {
      setVerifying(false);
    }
  };

  const renderStepOne = () => (
    <div className="glass rounded-[20px] p-7 md:p-8">
      <div className="mb-6">
        <span className="badge badge-blue mb-3">Step 1 of 2</span>
        <h2 className="text-2xl font-bold text-[#E6EDF7]">Enter your details</h2>
        <p className="text-[#9FB3CE] text-sm mt-1">We&apos;ll email a 6-digit code to verify your email.</p>
      </div>

      <form onSubmit={handleSendOtp} className="space-y-5">
        {formError && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm px-4 py-3 rounded-xl">{formError}</div>
        )}

        <div>
          <label className="label" htmlFor="auth-email">Email</label>
          <input id="auth-email" name="email" type="email" required value={values.email || ''} onChange={handleChange} className="input-field" placeholder="you@example.com" />
          {errors.email && <p className="text-red-300 text-xs mt-1.5">{errors.email}</p>}
        </div>

        {!isLogin && (
          <div>
            <label className="label" htmlFor="auth-fullname">Full name</label>
            <input id="auth-fullname" name="fullName" type="text" required value={values.fullName || ''} onChange={handleChange} className="input-field" placeholder="Your full name" />
            {errors.fullName && <p className="text-red-300 text-xs mt-1.5">{errors.fullName}</p>}
          </div>
        )}

        <div>
          <label className="label" htmlFor="auth-password">Password</label>
          <input id="auth-password" name="password" type="password" required minLength={isLogin ? undefined : 6} value={values.password || ''} onChange={handleChange} className="input-field" placeholder={isLogin ? 'Enter your password' : 'Minimum 6 characters'} />
          {errors.password && <p className="text-red-300 text-xs mt-1.5">{errors.password}</p>}
        </div>

        {!isLogin && (
          <div>
            <label className="label">Account type</label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-white/5 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => handleRoleTab('CANDIDATE')}
                className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-all ${roleTab === 'CANDIDATE' ? 'bg-[#22D3EE]/15 text-[#67E8F9] border border-[#22D3EE]/25' : 'text-[#9FB3CE] border border-transparent hover:text-[#E6EDF7]'}`}
              >
                Candidate
              </button>
              <button
                type="button"
                onClick={() => handleRoleTab('ADMIN')}
                className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-all ${roleTab === 'ADMIN' ? 'bg-[#22D3EE]/15 text-[#67E8F9] border border-[#22D3EE]/25' : 'text-[#9FB3CE] border border-transparent hover:text-[#E6EDF7]'}`}
              >
                Company Admin
              </button>
            </div>
          </div>
        )}

        {!isLogin && roleTab === 'ADMIN' && (
          <div>
            <label className="label" htmlFor="auth-admin">Company Admin Code</label>
            <input id="auth-admin" name="adminSecretCode" type="password" value={values.adminSecretCode || ''} onChange={handleChange} className="input-field" placeholder="Enter company admin code" />
            {errors.adminSecretCode && <p className="text-red-300 text-xs mt-1.5">{errors.adminSecretCode}</p>}
          </div>
        )}

        <button type="submit" disabled={sendingOtp} className="btn-primary w-full justify-center !py-3 mt-2">
          {sendingOtp ? (
            <>
              <span className="w-4 h-4 border-2 border-[#04101F]/40 border-t-[#04101F] rounded-full animate-spin" />
              Sending code...
            </>
          ) : (
            'Send OTP'
          )}
        </button>
      </form>
    </div>
  );

  const renderStepTwo = () => (
    <div className="glass rounded-[20px] p-7 md:p-8">
      <div className="mb-6">
        <span className="badge badge-blue mb-3">Step 2 of 2</span>
        <h2 className="text-2xl font-bold text-[#E6EDF7]">Verify your email</h2>
        <p className="text-[#9FB3CE] text-sm mt-1">Enter the 6-digit code sent to {values.email}.</p>
      </div>

      {otpError && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm px-4 py-3 rounded-xl mb-5">{otpError}</div>
      )}

      <div className="flex justify-center gap-2 mb-6">
        {Array.from({ length: OTP_LENGTH }, (_, i) => (
          <input
            key={i}
            ref={(el) => { otpInputsRef.current[i] = el; }}
            className="input-field text-center text-xl font-bold w-12 h-12 md:w-14 md:h-14"
            value={otpDigits[i]}
            inputMode="numeric"
            disabled={verifying}
            onFocus={(e) => e.target.select()}
            onChange={(e) => handleOtpChange(i, e.target.value)}
            onKeyDown={(e) => handleOtpKeyDown(i, e)}
            onPaste={handleOtpPaste}
            aria-label={`Digit ${i + 1}`}
          />
        ))}
      </div>

      <div className="flex items-center justify-between mb-6">
        <span className="text-sm text-[#9FB3CE]">
          {cooldown > 0 ? `Resend available in ${cooldown}s` : 'Resend code available'}
        </span>
        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0 || resending}
          className="btn-secondary !py-2 !px-4 text-sm"
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : resending ? 'Sending...' : 'Resend code'}
        </button>
      </div>

      <button
        type="button"
        onClick={handleVerify}
        disabled={verifying || !/^\d{6}$/.test(otp)}
        className="btn-primary w-full justify-center !py-3"
      >
        {verifying ? 'Verifying...' : 'Verify & Continue'}
      </button>

      <button type="button" onClick={handleChangeEmail} className="btn-secondary w-full justify-center mt-3">
        Change Email
      </button>
    </div>
  );

  return (
    <>
      {step === 'details' ? renderStepOne() : renderStepTwo()}

      {toast && (
        <div className={`fixed top-24 right-6 z-[80] px-4 py-3 rounded-xl border shadow-xl text-sm max-w-sm ${
          toast.type === 'success'
            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
            : 'bg-red-500/15 border-red-500/30 text-red-200'
        }`}>
          {toast.text}
        </div>
      )}
    </>
  );
}
