import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'signup';
  reasonMessage?: string | null;
  onClose: () => void;
  onAuthSuccess: (message: string, options?: { redirectToFeed?: boolean }) => void;
}

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SEC = 45;

export function AuthModal({
  open,
  initialMode = 'login',
  reasonMessage,
  onClose,
  onAuthSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [email, setEmail] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(
    Array(OTP_LENGTH).fill('')
  );
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Reset transient OTP state when modal opens/closes
  useEffect(() => {
    if (!open) {
      setStep('credentials');
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setErrorMsg(null);
      setInfoMsg(null);
      setResendCooldown(0);
    } else {
      setMode(initialMode);
    }
  }, [open, initialMode]);

  // Resend cooldown ticker
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  // Auto-focus first OTP input when entering verification step
  useEffect(() => {
    if (open && step === 'otp') {
      const id = window.setTimeout(() => {
        otpRefs.current[0]?.focus();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [open, step]);

  if (!open) return null;

  const verifyOtpCode = async (digits: string[]) => {
    const token = digits.join('');
    if (!/^\d{6}$/.test(token)) {
      setErrorMsg('Please enter all 6 digits of your verification code.');
      return;
    }

    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: pendingEmail,
        token,
        type: 'signup',
      });

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      onAuthSuccess('Email verified — welcome to Global Video', {
        redirectToFeed: true,
      });
      onClose();
    } catch {
      setErrorMsg('Network error while verifying code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Please enter your email and password.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        onAuthSuccess('Signed in to Global Video');
        onClose();
      } else {
        const cleanDisplay =
          displayName.trim() || trimmedEmail.split('@')[0] || 'Creator';
        const cleanHandle =
          '@' +
          (handle.trim() || cleanDisplay)
            .replace(/^@/, '')
            .toLowerCase()
            .replace(/[^a-z0-9._]/g, '');

        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              display_name: cleanDisplay,
              handle: cleanHandle,
            },
          },
        });

        if (error) {
          setErrorMsg(error.message);
          return;
        }

        if (data.session) {
          onAuthSuccess('Account created and signed in', {
            redirectToFeed: true,
          });
          onClose();
        } else {
          setPendingEmail(trimmedEmail);
          setOtpDigits(Array(OTP_LENGTH).fill(''));
          setResendCooldown(RESEND_COOLDOWN_SEC);
          setStep('otp');
        }
      }
    } catch {
      setErrorMsg('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, rawValue: string) => {
    const digitsOnly = rawValue.replace(/\D/g, '');
    setErrorMsg(null);

    if (!digitsOnly) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    // Handle multi-digit input (e.g. mobile OS autofill or fast paste)
    if (digitsOnly.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < OTP_LENGTH - index && i < digitsOnly.length; i++) {
        next[index + i] = digitsOnly[i];
      }
      setOtpDigits(next);
      const focusIdx = Math.min(OTP_LENGTH - 1, index + digitsOnly.length);
      otpRefs.current[focusIdx]?.focus();
      if (next.every((d) => d.length === 1)) {
        verifyOtpCode(next);
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = digitsOnly;
    setOtpDigits(next);

    if (index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    } else if (next.every((d) => d.length === 1)) {
      verifyOtpCode(next);
    }
  };

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = '';
        setOtpDigits(next);
      } else if (index > 0) {
        const next = [...otpDigits];
        next[index - 1] = '';
        setOtpDigits(next);
        otpRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault();
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, OTP_LENGTH);
    if (!pasted) return;

    const next = Array(OTP_LENGTH).fill('');
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    setErrorMsg(null);

    const focusIdx = Math.min(OTP_LENGTH - 1, pasted.length);
    otpRefs.current[focusIdx]?.focus();

    if (pasted.length === OTP_LENGTH) {
      verifyOtpCode(next);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0 || resending || !pendingEmail) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: pendingEmail,
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setInfoMsg('A new 6-digit code has been sent to your email.');
      setResendCooldown(RESEND_COOLDOWN_SEC);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      otpRefs.current[0]?.focus();
    } catch {
      setErrorMsg('Could not resend code. Please try again.');
    } finally {
      setResending(false);
    }
  };

  const handleOtpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyOtpCode(otpDigits);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={
        step === 'otp'
          ? 'Verify your email'
          : mode === 'login'
          ? 'Log in'
          : 'Create account'
      }
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#0E1015] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white shadow-2xl"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            {step === 'otp' ? (
              <button
                type="button"
                onClick={() => {
                  setStep('credentials');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                aria-label="Back to sign up"
                className="min-h-[36px] min-w-[36px] -ml-1.5 flex items-center justify-center text-white/75 hover:text-white rounded-full hover:bg-white/5"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <img
                src="/icon.svg"
                alt=""
                aria-hidden="true"
                className="w-7 h-7 rounded-lg"
              />
            )}
            <h2 className="text-lg font-display font-bold tracking-tight">
              {step === 'otp'
                ? 'Verify your email'
                : mode === 'login'
                ? 'Log in to Global Video'
                : 'Create your account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-white/65 hover:text-white rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === 'otp' ? (
          <form onSubmit={handleOtpSubmit} className="space-y-5">
            <div className="flex flex-col items-center text-center pt-1">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#00F2EA]/15 to-[#FF0050]/20 border border-white/15 flex items-center justify-center mb-3 shadow-[0_0_24px_rgba(0,242,234,0.18)]">
                <ShieldCheck className="w-6 h-6 text-[#00F2EA]" />
              </div>
              <p className="text-sm text-white/80 leading-relaxed">
                Enter the 6-digit verification code sent to
              </p>
              <p className="text-sm font-semibold text-white mt-0.5 break-all">
                {pendingEmail}
              </p>
            </div>

            {/* 6-digit OTP input boxes */}
            <div
              className="grid grid-cols-6 gap-2 sm:gap-2.5"
              role="group"
              aria-label="6-digit verification code"
            >
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={6}
                  value={digit}
                  aria-label={`Verification digit ${idx + 1}`}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  onFocus={(e) => e.currentTarget.select()}
                  disabled={loading}
                  className={`h-13 sm:h-14 w-full text-center text-xl font-display font-bold tabular-nums rounded-xl bg-black border text-white transition-all focus:outline-none ${
                    digit
                      ? 'border-[#00F2EA] shadow-[0_0_12px_rgba(0,242,234,0.22)]'
                      : 'border-white/15 focus:border-[#FF0050]'
                  }`}
                />
              ))}
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="text-xs text-[#FF2E54] bg-[#FF2E54]/10 border border-[#FF2E54]/25 rounded-xl px-3 py-2 text-center"
              >
                {errorMsg}
              </p>
            )}

            {infoMsg && (
              <p
                role="status"
                className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2 text-center"
              >
                {infoMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || otpDigits.some((d) => !d)}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF0050] to-[#FF2E54] hover:opacity-95 disabled:opacity-45 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-opacity shadow-lg shadow-[#FF0050]/20"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Verifying...' : 'Verify & Continue'}</span>
            </button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="text-white/50">Didn&apos;t receive the code?</span>
              <button
                type="button"
                onClick={handleResendCode}
                disabled={resendCooldown > 0 || resending}
                className="min-h-[36px] px-2.5 -mr-2 rounded-lg font-semibold text-[#00F2EA] hover:text-white disabled:text-white/40 flex items-center gap-1.5 transition-colors"
              >
                {resending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {!resending && <RefreshCw className="w-3.5 h-3.5" />}
                <span>
                  {resendCooldown > 0
                    ? `Resend Code (${resendCooldown}s)`
                    : 'Resend Code'}
                </span>
              </button>
            </div>
          </form>
        ) : (
          <>
            {reasonMessage && (
              <p className="mb-4 text-xs text-white/75 bg-[#181B22] border border-white/10 rounded-xl px-3.5 py-2.5">
                {reasonMessage}
              </p>
            )}

            {/* Mode switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black border border-white/10 mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-[#181B22] text-white'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-[#181B22] text-white'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                Sign up
              </button>
            </div>

            <form onSubmit={handleSubmitCredentials} className="space-y-3.5">
              {mode === 'signup' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="auth-display-name"
                      className="block text-xs font-medium text-white/70 mb-1"
                    >
                      Display name
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-display-name"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Alex Mercer"
                        className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#FF2E54]"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="auth-handle"
                      className="block text-xs font-medium text-white/70 mb-1"
                    >
                      Handle
                    </label>
                    <input
                      id="auth-handle"
                      type="text"
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder="@alex.mercer"
                      className="w-full h-11 px-3 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#FF2E54]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-white/70 mb-1"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#FF2E54]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-white/70 mb-1"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete={
                      mode === 'login' ? 'current-password' : 'new-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#FF2E54]"
                  />
                </div>
              </div>

              {errorMsg && (
                <p
                  role="alert"
                  className="text-xs text-[#FF2E54] bg-[#FF2E54]/10 border border-[#FF2E54]/25 rounded-xl px-3 py-2"
                >
                  {errorMsg}
                </p>
              )}

              {infoMsg && (
                <p
                  role="status"
                  className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2"
                >
                  {infoMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-[#FF2E54] hover:bg-[#e82449] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors mt-2"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{mode === 'login' ? 'Log in' : 'Create account'}</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
