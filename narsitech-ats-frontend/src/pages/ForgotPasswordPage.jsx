import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, getErrorMessage } from '../api';

const OTP_LENGTH = 6;
const COOLDOWN_SECONDS = 60;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState(typeof location.state?.email === 'string' ? location.state.email : '');
  const [emailError, setEmailError] = useState('');
  const [formError, setFormError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [sending, setSending] = useState(false);

  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [otpError, setOtpError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const otpInputsRef = useRef([]);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState({});
  const [resetting, setResetting] = useState(false);

  const otp = otpDigits.join('');

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step !== 2) return undefined;
    const timer = window.setTimeout(() => otpInputsRef.current[0]?.focus(), 50);
    return () => window.clearTimeout(timer);
  }, [step]);

  const sendResetOtp = async (isResend = false) => {
    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError('Enter a valid registered email address.');
      return;
    }
    setEmailError('');
    if (isResend) {
      setResending(true);
      setOtpError('');
    } else {
      setSending(true);
      setFormError('');
    }
    setInfoMessage('');
    try {
      await api.post('/api/auth/forgot-password/request-otp', { email: trimmedEmail });
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setOtpError('');
      setPasswordErrors({});
      setCooldown(COOLDOWN_SECONDS);
      setInfoMessage(`A 6-digit password reset code has been sent to ${trimmedEmail}. It expires in 10 minutes.`);
      setStep(2);
    } catch (err) {
      const message = getErrorMessage(err, 'Failed to send the reset code. Please try again.');
      if (isResend) setOtpError(message);
      else setFormError(message);
    } finally {
      setSending(false);
      setResending(false);
    }
  };

  const handleSendOtp = (e) => {
    e.preventDefault();
    sendResetOtp(false);
  };

  const handleChangeEmail = () => {
    setStep(1);
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setOtpError('');
    setFormError('');
    setInfoMessage('');
    setCooldown(0);
    setPasswordErrors({});
  };

  const handleOtpChange = (index, raw) => {
    const digits = raw.replace(/\D/g, '');
    const next = [...otpDigits];
    const prev = next[index];

    // Full code pasted or autofilled into a single box.
    if (digits.length >= OTP_LENGTH) {
      const sequence = digits.slice(0, OTP_LENGTH).split('');
      setOtpDigits(Array.from({ length: OTP_LENGTH }, (_, i) => sequence[i] || ''));
      otpInputsRef.current[OTP_LENGTH - 1]?.focus();
      return;
    }

    // Single digit replaces current box; empty clears it.
    if (digits.length <= 1) {
      next[index] = digits;
      setOtpDigits(next);
      if (digits) otpInputsRef.current[Math.min(index + 1, OTP_LENGTH - 1)]?.focus();
      return;
    }

    // Multiple digits typed/autofilled without a paste event.
    if (prev && digits.startsWith(prev)) {
      const sequence = digits.slice(prev.length);
      for (let i = 0; i < sequence.length && index + i < OTP_LENGTH; i++) {
        next[index + i] = sequence[i];
      }
      setOtpDigits(next);
      otpInputsRef.current[Math.min(index + sequence.length, OTP_LENGTH - 1)]?.focus();
      return;
    }
    next[index] = digits.slice(-1);
    setOtpDigits(next);
    otpInputsRef.current[Math.min(index + 1, OTP_LENGTH - 1)]?.focus();
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const next = [...otpDigits];
      if (next[index]) {
        next[index] = '';
        setOtpDigits(next);
      } else if (index > 0) {
        next[index - 1] = '';
        setOtpDigits(next);
        otpInputsRef.current[index - 1]?.focus();
      }
    } else if (e.key === 'Delete') {
      e.preventDefault();
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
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

  const handleReset = async (e) => {
    e.preventDefault();
    setOtpError('');
    const errs = {};
    if (!/^\d{6}$/.test(otp)) errs.otp = 'Please enter the 6-digit code.';
    if (newPassword.length < 6) errs.newPassword = 'Password must be at least 6 characters.';
    if (confirmPassword !== newPassword) errs.confirmPassword = 'Passwords do not match.';
    setPasswordErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setResetting(true);
    try {
      await api.post('/api/auth/forgot-password/reset', {
        email: email.trim(),
        otp,
        newPassword,
      });
      navigate('/login', {
        replace: true,
        state: { successMessage: 'Password reset successfully. Please log in with your new password.' },
      });
    } catch (err) {
      setOtpError(getErrorMessage(err, 'Could not reset your password. Please try again.'));
    } finally {
      setResetting(false);
    }
  };

  return (
    <main className="min-h-screen pt-28 pb-16 px-4 sm:px-6 flex items-center justify-center">
      <div className="w-full max-w-[520px]">
        <div className="text-center mb-8">
          <p className="text-[#22D3EE] font-bold text-xl mb-4">NarsiTech ATS</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#E6EDF7] mb-2">Reset your password</h1>
          <p className="text-[#9FB3CE] text-sm sm:text-base">
            Verify your registered email with a 6-digit code, then set a new password.
          </p>
        </div>

        <div className="glass rounded-[20px] p-5 sm:p-8">
          {step === 1 ? (
            <>
              <div className="mb-6">
                <span className="badge badge-blue mb-3">Step 1 of 2</span>
                <h2 className="text-xl sm:text-2xl font-bold text-[#E6EDF7]">Enter your email</h2>
                <p className="text-[#9FB3CE] text-sm mt-1">
                  We&apos;ll send a 6-digit reset code to your registered email address.
                </p>
              </div>

              <form onSubmit={handleSendOtp} className="space-y-5">
                {formError && (
                  <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm px-4 py-3 rounded-xl break-words">
                    {formError}
                  </div>
                )}

                <div>
                  <label className="label" htmlFor="forgot-email">Registered email</label>
                  <input
                    id="forgot-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailError) setEmailError('');
                    }}
                    className="input-field"
                    placeholder="you@example.com"
                  />
                  {emailError && <p className="text-red-300 text-xs mt-1.5">{emailError}</p>}
                </div>

                <button type="submit" disabled={sending} className="btn-primary w-full justify-center !py-3">
                  {sending ? (
                    <>
                      <span className="w-4 h-4 border-2 border-[#04101F]/40 border-t-[#04101F] rounded-full animate-spin" />
                      Sending code...
                    </>
                  ) : (
                    'Send OTP'
                  )}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="mb-6">
                <span className="badge badge-blue mb-3">Step 2 of 2</span>
                <h2 className="text-xl sm:text-2xl font-bold text-[#E6EDF7]">Verify &amp; set a new password</h2>
                <p className="text-[#9FB3CE] text-sm mt-1 break-words">
                  Enter the 6-digit code sent to <span className="text-[#E6EDF7]">{email.trim()}</span>.
                </p>
              </div>

              {infoMessage && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-sm px-4 py-3 rounded-xl mb-5 break-words">
                  {infoMessage}
                </div>
              )}
              {(otpError || passwordErrors.otp) && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm px-4 py-3 rounded-xl mb-5 break-words">
                  {otpError || passwordErrors.otp}
                </div>
              )}

              <form onSubmit={handleReset} className="space-y-5">
                <div>
                  <label className="label">6-digit reset code</label>
                  <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
                    {Array.from({ length: OTP_LENGTH }, (_, i) => (
                      <input
                        key={i}
                        ref={(el) => { otpInputsRef.current[i] = el; }}
                        className="w-full min-w-0 h-12 sm:h-14 rounded-xl bg-white/5 border border-white/15 text-center text-xl sm:text-2xl font-bold text-[#E6EDF7] outline-none transition focus:border-[#22D3EE] focus:ring-[3px] focus:ring-[#22D3EE]/15"
                        value={otpDigits[i]}
                        inputMode="numeric"
                        autoComplete={i === 0 ? 'one-time-code' : 'off'}
                        disabled={resetting}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => handleOtpChange(i, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(i, e)}
                        onPaste={handleOtpPaste}
                        aria-label={`Digit ${i + 1}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs sm:text-sm text-[#9FB3CE]">
                    {cooldown > 0 ? `Resend available in ${cooldown}s` : 'Didn’t receive the code?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => sendResetOtp(true)}
                    disabled={cooldown > 0 || resending}
                    className="btn-secondary !py-2 !px-3 sm:!px-4 text-xs sm:text-sm"
                  >
                    {cooldown > 0 ? `Resend in ${cooldown}s` : resending ? 'Sending...' : 'Resend OTP'}
                  </button>
                </div>

                <div className="pt-2 border-t border-white/10 space-y-4">
                  <div>
                    <label className="label" htmlFor="reset-new-password">New Password</label>
                    <input
                      id="reset-new-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (passwordErrors.newPassword) setPasswordErrors((p) => ({ ...p, newPassword: '' }));
                      }}
                      className="input-field"
                      placeholder="Minimum 6 characters"
                    />
                    {passwordErrors.newPassword && (
                      <p className="text-red-300 text-xs mt-1.5">{passwordErrors.newPassword}</p>
                    )}
                  </div>

                  <div>
                    <label className="label" htmlFor="reset-confirm-password">Confirm Password</label>
                    <input
                      id="reset-confirm-password"
                      type="password"
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (passwordErrors.confirmPassword) setPasswordErrors((p) => ({ ...p, confirmPassword: '' }));
                      }}
                      className="input-field"
                      placeholder="Re-enter your new password"
                    />
                    {passwordErrors.confirmPassword && (
                      <p className="text-red-300 text-xs mt-1.5">{passwordErrors.confirmPassword}</p>
                    )}
                  </div>
                </div>

                <button type="submit" disabled={resetting} className="btn-primary w-full justify-center !py-3">
                  {resetting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-[#04101F]/40 border-t-[#04101F] rounded-full animate-spin" />
                      Resetting password...
                    </>
                  ) : (
                    'Reset Password'
                  )}
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
                  <button
                    type="button"
                    onClick={handleChangeEmail}
                    className="text-[#22D3EE] hover:underline font-medium"
                  >
                    ← Back / Change email
                  </button>
                  <Link to="/login" className="text-[#9FB3CE] hover:text-[#E6EDF7] hover:underline">
                    Back to login
                  </Link>
                </div>
              </form>
            </>
          )}
        </div>

        <p className="mt-6 pt-5 border-t border-white/10 text-center text-sm text-[#9FB3CE]">
          Remembered your password? <Link to="/login" className="text-[#22D3EE] hover:underline">Login</Link>
        </p>
      </div>
    </main>
  );
}
