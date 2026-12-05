import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Globe,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { ALL_COUNTRIES, POPULAR_DIAL_CODES } from '../data/countries';
import { supabase } from '../lib/supabase';
import { ensureUserProfile } from '../services/supabaseService';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'signup';
  reasonMessage?: string | null;
  onClose: () => void;
  onAuthSuccess: (message: string, options?: { redirectToFeed?: boolean }) => void;
}

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SEC = 45;

const GENDER_OPTIONS = [
  'Female',
  'Male',
  'Non-binary',
  'Prefer not to say',
] as const;

function getMaxBirthdayIso(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 13);
  return d.toISOString().split('T')[0] ?? '2012-01-01';
}

function normalizeE164Phone(dialCode: string, localNumber: string): string {
  const cleanDial = dialCode.replace(/[^\d+]/g, '');
  let digits = localNumber.replace(/\D/g, '');
  // Strip leading zero common in local formats (e.g. 0911... -> 911...)
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return `${cleanDial.startsWith('+') ? cleanDial : `+${cleanDial}`}${digits}`;
}

function formatReadableAuthError(raw: string): string {
  const msg = raw.trim();
  if (/invalid login credentials/i.test(msg)) {
    return 'Incorrect email or password. Please double-check and try again.';
  }
  if (/user already registered|already exists/i.test(msg)) {
    return 'An account with this email already exists. Please log in instead.';
  }
  if (/token has expired|otp.*expired|invalid.*token/i.test(msg)) {
    return 'That 6-digit code is invalid or expired. Check your email or tap Resend Code.';
  }
  if (/rate limit|too many requests|for security purposes/i.test(msg)) {
    return 'Too many attempts right now. Please wait a moment and try again.';
  }
  if (/signups not allowed/i.test(msg)) {
    return 'No account found for this email. Switch to Sign up to create your account.';
  }
  return msg || 'Something went wrong. Please try again.';
}

export function AuthModal({
  open,
  initialMode = 'login',
  reasonMessage,
  onClose,
  onAuthSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password');
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [otpFlow, setOtpFlow] = useState<'signup' | 'login'>('signup');

  // Shared credentials
  const [dialCode, setDialCode] = useState('+251');
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [password, setPassword] = useState('');

  // Complete onboarding registration fields
  const [fullName, setFullName] = useState('');
  const [country, setCountry] = useState('Ethiopia');
  const [gender, setGender] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [dialManuallyChanged, setDialManuallyChanged] = useState(false);

  // OTP state
  const [otpDigits, setOtpDigits] = useState<string[]>(
    Array(OTP_LENGTH).fill('')
  );
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const maxBirthday = useMemo(() => getMaxBirthdayIso(), []);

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

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (open && step === 'otp') {
      const id = window.setTimeout(() => {
        otpRefs.current[0]?.focus();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [open, step]);

  if (!open) return null;

  const handleCountryChange = (selectedCountryName: string) => {
    setCountry(selectedCountryName);
    if (!dialManuallyChanged) {
      const match = ALL_COUNTRIES.find((c) => c.name === selectedCountryName);
      if (match) setDialCode(match.dialCode);
    }
  };

  const verifyEmailOtpCode = async (digits: string[]) => {
    const token = digits.join('');
    if (!/^\d{6}$/.test(token)) {
      setErrorMsg('Please enter all 6 digits of your verification code.');
      return;
    }

    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: pendingEmail,
        token,
        type: otpFlow === 'signup' ? 'signup' : 'email',
      });

      if (error) {
        setErrorMsg(formatReadableAuthError(error.message));
        return;
      }

      if (data.user) {
        await ensureUserProfile(data.user);
      }

      onAuthSuccess(
        otpFlow === 'signup'
          ? 'Email verified — welcome to Global Video'
          : 'Signed in to Global Video',
        { redirectToFeed: true }
      );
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

    const trimmedEmail = emailInput.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (mode === 'login') {
      setLoading(true);
      try {
        if (loginMethod === 'otp') {
          const { error } = await supabase.auth.signInWithOtp({
            email: trimmedEmail,
            options: {
              shouldCreateUser: false,
            },
          });
          if (error) {
            setErrorMsg(formatReadableAuthError(error.message));
            return;
          }
          setPendingEmail(trimmedEmail);
          setOtpFlow('login');
          setOtpDigits(Array(OTP_LENGTH).fill(''));
          setResendCooldown(0);
          setInfoMsg('Check your email for your 6-digit login code.');
          setStep('otp');
          return;
        }

        if (!password) {
          setErrorMsg('Please enter your password.');
          setLoading(false);
          return;
        }

        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) {
          if (/email not confirmed/i.test(error.message)) {
            await supabase.auth.resend({
              type: 'signup',
              email: trimmedEmail,
            });
            setPendingEmail(trimmedEmail);
            setOtpFlow('signup');
            setOtpDigits(Array(OTP_LENGTH).fill(''));
            setResendCooldown(0);
            setInfoMsg(
              'Your email is not verified yet. We sent a fresh 6-digit code to your email.'
            );
            setStep('otp');
            return;
          }
          setErrorMsg(formatReadableAuthError(error.message));
          return;
        }
        if (data.user) {
          await ensureUserProfile(data.user);
        }
        onAuthSuccess('Signed in to Global Video', { redirectToFeed: true });
        onClose();
      } catch {
        setErrorMsg('Network error. Please check your connection and try again.');
      } finally {
        setLoading(false);
      }
      return;
    }

    // Sign Up validation: email + password are required; profile details are optional unless filled
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    const trimmedName = fullName.trim();
    const displayName = trimmedName || trimmedEmail.split('@')[0] || 'Creator';

    if (dateOfBirth && dateOfBirth > maxBirthday) {
      setErrorMsg('You must be at least 13 years old to register.');
      return;
    }

    let e164Phone = '';
    if (phoneInput.trim()) {
      e164Phone = normalizeE164Phone(dialCode, phoneInput);
      if (!/^\+\d{7,15}$/.test(e164Phone)) {
        setErrorMsg('Please enter a valid international mobile phone number.');
        return;
      }
    }

    const baseSlug = displayName.toLowerCase().replace(/[^a-z0-9._]/g, '');
    const autoHandle = `@${baseSlug || `user${Date.now().toString().slice(-4)}`}`;

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            full_name: trimmedName || displayName,
            display_name: displayName,
            handle: autoHandle,
            country: country || '',
            gender: gender || '',
            date_of_birth: dateOfBirth || '',
            phone: e164Phone,
          },
        },
      });

      if (error) {
        setErrorMsg(formatReadableAuthError(error.message));
        return;
      }

      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        setErrorMsg(
          'An account with this email already exists. Please log in instead.'
        );
        return;
      }

      if (data.session) {
        if (data.user) {
          await ensureUserProfile(data.user);
        }
        onAuthSuccess('Account created and signed in', {
          redirectToFeed: true,
        });
        onClose();
      } else {
        setPendingEmail(trimmedEmail);
        setOtpFlow('signup');
        setOtpDigits(Array(OTP_LENGTH).fill(''));
        setResendCooldown(0);
        setInfoMsg('We sent a 6-digit verification code to your email.');
        setStep('otp');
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

    if (digitsOnly.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < OTP_LENGTH - index && i < digitsOnly.length; i++) {
        next[index + i] = digitsOnly[i];
      }
      setOtpDigits(next);
      const focusIdx = Math.min(OTP_LENGTH - 1, index + digitsOnly.length);
      otpRefs.current[focusIdx]?.focus();
      if (next.every((d) => d.length === 1)) {
        verifyEmailOtpCode(next);
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = digitsOnly;
    setOtpDigits(next);

    if (index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    } else if (next.every((d) => d.length === 1)) {
      verifyEmailOtpCode(next);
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
      verifyEmailOtpCode(next);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0 || resending || !pendingEmail) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setResending(true);
    try {
      const { error } =
        otpFlow === 'signup'
          ? await supabase.auth.resend({
              type: 'signup',
              email: pendingEmail,
            })
          : await supabase.auth.signInWithOtp({
              email: pendingEmail,
              options: {
                shouldCreateUser: false,
              },
            });
      if (error) {
        setErrorMsg(formatReadableAuthError(error.message));
        return;
      }
      setInfoMsg('A new 6-digit verification code has been sent to your email.');
      setResendCooldown(RESEND_COOLDOWN_SEC);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      otpRefs.current[0]?.focus();
    } catch {
      setErrorMsg('Could not resend verification code. Please try again.');
    } finally {
      setResending(false);
    }
  };

  const handleOtpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyEmailOtpCode(otpDigits);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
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
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-[#0D0F14] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white shadow-2xl"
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
                aria-label={
                  otpFlow === 'signup' ? 'Back to sign up' : 'Back to log in'
                }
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
                ? 'Verify 6-Digit Code'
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
                Enter the 6-digit code sent to
              </p>
              <p className="text-sm font-semibold text-white mt-0.5 break-all">
                {pendingEmail}
              </p>
            </div>

            <div
              className="grid grid-cols-6 gap-2 sm:gap-2.5"
              role="group"
              aria-label="6-digit email verification code"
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
                  maxLength={idx === 0 ? OTP_LENGTH : 1}
                  value={digit}
                  aria-label={`Verification digit ${idx + 1} of ${OTP_LENGTH}`}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  onFocus={(e) => e.currentTarget.select()}
                  disabled={loading}
                  className={`h-13 sm:h-14 w-full text-center text-xl font-display font-bold tabular-nums rounded-xl bg-black border text-white transition-all focus:outline-none focus:ring-2 focus:ring-[#00F2EA]/25 ${
                    digit
                      ? 'border-[#00F2EA] shadow-[0_0_12px_rgba(0,242,234,0.22)]'
                      : 'border-white/15 focus:border-[#00F2EA]'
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
              <p className="mb-4 text-xs text-white/75 bg-[#161820] border border-white/10 rounded-xl px-3.5 py-2.5">
                {reasonMessage}
              </p>
            )}

            {/* Mode switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black border border-white/10 mb-4">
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

            <form onSubmit={handleSubmitCredentials} className="space-y-3">
              {mode === 'login' && (
                <div className="flex items-center justify-end gap-2 text-[11px]">
                  <span className="text-white/45">Sign in with:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('password');
                      setErrorMsg(null);
                    }}
                    className={`font-semibold px-2 py-1 rounded-md ${
                      loginMethod === 'password'
                        ? 'text-[#00F2EA] bg-[#00F2EA]/10'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('otp');
                      setErrorMsg(null);
                    }}
                    className={`font-semibold px-2 py-1 rounded-md ${
                      loginMethod === 'otp'
                        ? 'text-[#00F2EA] bg-[#00F2EA]/10'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    Email Code
                  </button>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-white/75 mb-1"
                >
                  Email Address <span className="text-[#FF0050]">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
                  />
                </div>
              </div>

              {(mode === 'signup' || loginMethod === 'password') && (
                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-white/75 mb-1"
                  >
                    Password <span className="text-[#FF0050]">*</span>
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
                      className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
                    />
                  </div>
                </div>
              )}

              {mode === 'signup' && (
                <div className="pt-2 border-t border-white/10 space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
                    Profile Details (optional)
                  </p>

                  <div>
                    <label
                      htmlFor="auth-full-name"
                      className="block text-xs font-medium text-white/75 mb-1"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-full-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Abebe Bikila"
                        className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-phone"
                      className="block text-xs font-medium text-white/75 mb-1"
                    >
                      Mobile Phone Number
                    </label>
                    <div className="flex gap-2">
                      <select
                        aria-label="Country dial code"
                        value={dialCode}
                        onChange={(e) => {
                          setDialCode(e.target.value);
                          setDialManuallyChanged(true);
                        }}
                        className="w-[116px] shrink-0 h-11 px-2.5 rounded-xl bg-black border border-white/15 text-xs font-semibold text-white focus:outline-none focus:border-[#00F2EA]"
                      >
                        <optgroup label="Popular" className="bg-[#0D0F14] text-white">
                          {POPULAR_DIAL_CODES.map((c) => (
                            <option
                              key={`pop-${c.code}`}
                              value={c.dialCode}
                              className="bg-[#0D0F14] text-white"
                            >
                              {c.flag} {c.dialCode} {c.code}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="All Countries" className="bg-[#0D0F14] text-white">
                          {ALL_COUNTRIES.map((c) => (
                            <option
                              key={`all-${c.code}`}
                              value={c.dialCode}
                              className="bg-[#0D0F14] text-white"
                            >
                              {c.flag} {c.dialCode} {c.name}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                      <div className="relative flex-1 min-w-0">
                        <Phone className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="auth-phone"
                          type="tel"
                          autoComplete="tel-national"
                          value={phoneInput}
                          onChange={(e) => setPhoneInput(e.target.value)}
                          placeholder="911 234 567"
                          className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA] tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-country"
                      className="block text-xs font-medium text-white/75 mb-1"
                    >
                      Country
                    </label>
                    <div className="relative">
                      <Globe className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        id="auth-country"
                        value={country}
                        onChange={(e) => handleCountryChange(e.target.value)}
                        className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white focus:outline-none focus:border-[#00F2EA]"
                      >
                        <option value="">Select your country</option>
                        {ALL_COUNTRIES.map((c) => (
                          <option key={c.code} value={c.name} className="bg-[#0D0F14] text-white">
                            {c.flag} {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="auth-gender"
                        className="block text-xs font-medium text-white/75 mb-1"
                      >
                        Gender
                      </label>
                      <select
                        id="auth-gender"
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-black border border-white/15 text-sm text-white focus:outline-none focus:border-[#00F2EA]"
                      >
                        <option value="">Select gender</option>
                        {GENDER_OPTIONS.map((g) => (
                          <option key={g} value={g} className="bg-[#0D0F14] text-white">
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="auth-dob"
                        className="block text-xs font-medium text-white/75 mb-1"
                      >
                        Birthday
                      </label>
                      <div className="relative">
                        <Calendar className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="auth-dob"
                          type="date"
                          max={maxBirthday}
                          min="1920-01-01"
                          value={dateOfBirth}
                          onChange={(e) => setDateOfBirth(e.target.value)}
                          className="w-full h-11 pl-9 pr-2 rounded-xl bg-black border border-white/15 text-sm text-white focus:outline-none focus:border-[#00F2EA] [color-scheme:dark]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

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
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF0050] to-[#FF2E54] hover:opacity-95 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-opacity mt-2 shadow-lg shadow-[#FF0050]/20"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {mode === 'login'
                    ? loginMethod === 'otp'
                      ? 'Send Login Code'
                      : 'Log in'
                    : 'Sign Up & Get 6-Digit Code'}
                </span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
