import { useEffect, useRef, useState } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Camera,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  ensureUserProfile,
  updateUserProfile,
  uploadProfileAvatarToSupabase,
} from '../services/supabaseService';
import type { Creator } from '../types';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'signup';
  reasonMessage?: string | null;
  onClose: () => void;
  onAuthSuccess: (
    message: string,
    options?: { redirectToFeed?: boolean; localProfile?: Creator }
  ) => void;
}

type SignupStep = 'form' | 'otp' | 'profile';

function formatReadableAuthError(raw: string): string {
  const msg = raw.trim();
  if (/invalid login credentials/i.test(msg)) {
    return 'Incorrect email or password. Please try again.';
  }
  if (/user already registered|already exists/i.test(msg)) {
    return 'An account with this email already exists. Switch to Log in.';
  }
  if (/token has expired|invalid.*otp|invalid.*token/i.test(msg)) {
    return 'Invalid or expired 6-digit code. Please check your email or resend.';
  }
  if (/provider is not enabled|unsupported provider/i.test(msg)) {
    return 'Google sign-in needs to be enabled in your Supabase Auth Providers, or use Email Sign Up below.';
  }
  if (/rate limit|too many requests|for security purposes/i.test(msg)) {
    return 'Too many attempts right now. Please wait a moment and try again.';
  }
  return msg || 'Something went wrong. Please try again.';
}

export function AuthModal({
  open,
  initialMode = 'signup',
  reasonMessage,
  onClose,
  onAuthSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'signup' | 'login'>(initialMode);
  const [signupStep, setSignupStep] = useState<SignupStep>('form');

  // Email & Password Sign Up
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');

  // 6-Digit Email OTP Verification
  const [otpCode, setOtpCode] = useState('');
  const [resending, setResending] = useState(false);
  const [resendStatus, setResendStatus] = useState<string | null>(null);

  // Post-signup Profile Info (`profiles` table)
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [verifiedUser, setVerifiedUser] = useState<SupabaseUser | null>(null);
  const [profileFullName, setProfileFullName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileBio, setProfileBio] = useState('');
  const [profileAvatarFile, setProfileAvatarFile] = useState<File | null>(null);
  const [profileAvatarPreview, setProfileAvatarPreview] = useState<string | null>(
    null
  );

  // Returning Log in fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setResendStatus(null);
      setLoading(false);
      setResending(false);
      setGoogleLoading(false);
      setSignupStep('form');
      setOtpCode('');
      setVerifiedUser(null);
      setProfileAvatarFile(null);
      setProfileAvatarPreview(null);
    } else {
      setMode(initialMode);
      setSignupStep('form');
    }
  }, [open, initialMode]);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setGoogleLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (error) {
        setErrorMsg(formatReadableAuthError(error.message));
        setGoogleLoading(false);
      }
    } catch {
      setErrorMsg('Could not start Google sign-in. Please try Email Sign Up below.');
      setGoogleLoading(false);
    }
  };

  const enterProfileSetupStep = (user: SupabaseUser, fallbackEmail?: string) => {
    const meta = user.user_metadata ?? {};
    const suggestedName =
      (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
      (typeof meta.display_name === 'string' && meta.display_name.trim()) ||
      user.email?.split('@')[0] ||
      fallbackEmail?.split('@')[0] ||
      '';
    const metaAvatar =
      (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
      (typeof meta.picture === 'string' && meta.picture.trim()) ||
      null;
    setVerifiedUser(user);
    setProfileFullName(suggestedName);
    setProfilePhone(user.phone || (typeof meta.phone === 'string' ? meta.phone : '') || '');
    setProfileBio('');
    setProfileAvatarFile(null);
    setProfileAvatarPreview(metaAvatar);
    setSignupStep('profile');
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setResendStatus(null);

    const email = signupEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (signupPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password: signupPassword,
      });

      if (error) {
        setErrorMsg(formatReadableAuthError(error.message));
        return;
      }

      if (data.session && data.user) {
        await ensureUserProfile(data.user);
        enterProfileSetupStep(data.user, email);
        return;
      }

      // Show 6-digit email OTP verification screen
      setOtpCode('');
      setSignupStep('otp');
    } catch {
      setErrorMsg('Network error while creating account. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setResendStatus(null);

    const email = signupEmail.trim().toLowerCase();
    const token = otpCode.replace(/\s+/g, '').trim();
    if (token.length !== 6) {
      setErrorMsg('Please enter the 6-digit code sent to your email.');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: 'signup',
      });

      if (error) {
        setErrorMsg(formatReadableAuthError(error.message));
        return;
      }

      if (data.user) {
        await ensureUserProfile(data.user);
        enterProfileSetupStep(data.user, email);
        return;
      }

      onAuthSuccess('Email verified! Welcome to Global Video.', {
        redirectToFeed: true,
      });
      onClose();
    } catch {
      setErrorMsg('Network error while verifying code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    const email = signupEmail.trim().toLowerCase();
    if (!email) return;
    setErrorMsg(null);
    setResendStatus(null);
    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
      });
      if (error) {
        setErrorMsg(formatReadableAuthError(error.message));
      } else {
        setResendStatus(`A new 6-digit code was sent to ${email}.`);
      }
    } catch {
      setErrorMsg('Could not resend verification code. Please try again.');
    } finally {
      setResending(false);
    }
  };

  const handleSaveProfileSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const fullName = profileFullName.trim();
    if (fullName.length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      return;
    }

    setLoading(true);
    try {
      const targetUser =
        verifiedUser || (await supabase.auth.getUser()).data.user;
      if (!targetUser) {
        setErrorMsg('Session not found. Please log in to update your profile.');
        return;
      }

      const meta = targetUser.user_metadata ?? {};
      let avatarUrl: string | null =
        (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
        (typeof meta.picture === 'string' && meta.picture.trim()) ||
        null;

      if (profileAvatarFile) {
        const { publicUrl, error: uploadErr } =
          await uploadProfileAvatarToSupabase(profileAvatarFile, targetUser.id);
        if (uploadErr) {
          setErrorMsg(uploadErr);
          return;
        }
        avatarUrl = publicUrl;
      }

      const { creator, error } = await updateUserProfile(targetUser.id, {
        displayName: fullName,
        phone: profilePhone.trim(),
        bio: profileBio.trim(),
        avatarUrl,
      });

      if (error) {
        setErrorMsg(error);
        return;
      }

      onAuthSuccess(`Welcome, ${fullName}! Your profile is ready.`, {
        redirectToFeed: true,
        localProfile: creator ?? undefined,
      });
      onClose();
    } catch {
      setErrorMsg('Could not save profile info. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const email = loginEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!loginPassword) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: loginPassword,
      });
      if (error) {
        setErrorMsg(formatReadableAuthError(error.message));
        return;
      }
      if (data.user) {
        await ensureUserProfile(data.user);
      }
      onAuthSuccess('Signed in to Global Video', { redirectToFeed: true });
      onClose();
    } catch {
      setErrorMsg('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'signup' ? 'Sign up' : 'Log in'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-[#0D0F14] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white shadow-2xl"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/icon.svg"
              alt=""
              aria-hidden="true"
              className="w-7 h-7 rounded-lg"
            />
            <h2 className="text-lg font-display font-bold tracking-tight">
              {mode === 'signup'
                ? signupStep === 'otp'
                  ? 'Verify Email Code'
                  : signupStep === 'profile'
                  ? 'Complete Profile'
                  : 'Join Global Video'
                : 'Log in'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign up modal"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-white/65 hover:text-white rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {reasonMessage && signupStep === 'form' && (
          <p className="mb-4 text-xs text-white/80 bg-[#161820] border border-white/10 rounded-xl px-3.5 py-2.5">
            {reasonMessage}
          </p>
        )}

        {signupStep === 'form' && (
          <>
            {/* 1-Click Google OAuth */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || loading}
              className="w-full h-11 px-4 rounded-xl bg-white hover:bg-white/95 text-black text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors shadow-sm disabled:opacity-60"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-black" />
              ) : (
                <GoogleLogo />
              )}
              <span>Continue with Google</span>
            </button>

            <div className="my-4 flex items-center gap-3 text-[11px] text-white/40">
              <span className="h-px flex-1 bg-white/10" />
              <span>or use email & password</span>
              <span className="h-px flex-1 bg-white/10" />
            </div>

            {/* Mode switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black border border-white/10 mb-4">
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-[#181B22] text-white'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                Sign Up
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-[#181B22] text-white'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                Log in
              </button>
            </div>
          </>
        )}

        {mode === 'signup' && signupStep === 'form' && (
          <form onSubmit={handleEmailSignUp} className="space-y-3.5">
            <div>
              <label
                htmlFor="signup-email"
                className="block text-xs font-medium text-white/75 mb-1"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="signup-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="signup-password"
                className="block text-xs font-medium text-white/75 mb-1"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="signup-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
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

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF0050] to-[#FF2E54] hover:opacity-95 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-opacity shadow-lg shadow-[#FF0050]/20"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Sending code...' : 'Sign Up with Email'}</span>
            </button>
          </form>
        )}

        {mode === 'signup' && signupStep === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#161820] border border-white/10 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#00F2EA] shrink-0 mt-0.5" />
              <div className="text-xs text-white/80 leading-relaxed">
                Enter the 6-digit verification code sent to{' '}
                <span className="font-semibold text-white">{signupEmail}</span>.
              </div>
            </div>

            <div>
              <label
                htmlFor="signup-otp"
                className="block text-xs font-medium text-white/75 mb-1.5"
              >
                6-Digit Verification Code
              </label>
              <input
                id="signup-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) =>
                  setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="123456"
                className="w-full h-12 px-4 rounded-xl bg-black border border-white/20 text-center text-lg font-mono tracking-[0.45em] text-white placeholder:text-white/25 placeholder:tracking-normal focus:outline-none focus:border-[#00F2EA]"
              />
            </div>

            {resendStatus && (
              <p className="text-xs text-[#00F2EA] bg-[#00F2EA]/10 border border-[#00F2EA]/25 rounded-xl px-3 py-2">
                {resendStatus}
              </p>
            )}

            {errorMsg && (
              <p
                role="alert"
                className="text-xs text-[#FF2E54] bg-[#FF2E54]/10 border border-[#FF2E54]/25 rounded-xl px-3 py-2"
              >
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || otpCode.length < 6}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF0050] to-[#FF2E54] hover:opacity-95 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-opacity shadow-lg shadow-[#FF0050]/20"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Verifying...' : 'Verify'}</span>
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  setSignupStep('form');
                  setErrorMsg(null);
                  setResendStatus(null);
                }}
                className="text-white/55 hover:text-white"
              >
                Change email
              </button>
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resending}
                className="text-[#00F2EA] hover:underline font-medium disabled:opacity-50"
              >
                {resending ? 'Resending...' : 'Resend code'}
              </button>
            </div>
          </form>
        )}

        {mode === 'signup' && signupStep === 'profile' && (
          <form onSubmit={handleSaveProfileSetup} className="space-y-3.5">
            <div className="p-3 rounded-xl bg-[#161820] border border-[#00F2EA]/25 flex items-center gap-2.5 text-xs text-white/85">
              <CheckCircle2 className="w-4 h-4 text-[#00F2EA] shrink-0" />
              <span>Account verified! Add your profile details below.</span>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-full overflow-hidden bg-[#181B22] border border-white/15 flex items-center justify-center shrink-0">
                {profileAvatarPreview ? (
                  <img
                    src={profileAvatarPreview}
                    alt="Profile avatar preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <UserIcon className="w-6 h-6 text-white/45" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setProfileAvatarFile(f);
                    setProfileAvatarPreview(URL.createObjectURL(f));
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="h-9 px-3.5 rounded-lg bg-[#181B22] hover:bg-[#222630] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-[#00F2EA]" />
                  <span>
                    {profileAvatarFile ? 'Change photo' : 'Choose photo'}
                  </span>
                </button>
                <p className="text-[11px] text-white/45 mt-1 truncate">
                  {profileAvatarFile
                    ? profileAvatarFile.name
                    : 'Optional profile picture from device'}
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="setup-full-name"
                className="block text-xs font-medium text-white/75 mb-1"
              >
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="setup-full-name"
                  type="text"
                  required
                  value={profileFullName}
                  onChange={(e) => setProfileFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="setup-phone"
                className="block text-xs font-medium text-white/75 mb-1"
              >
                Phone Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="setup-phone"
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="+1 555 000 0000"
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="setup-bio"
                className="block text-xs font-medium text-white/75 mb-1"
              >
                Bio
              </label>
              <textarea
                id="setup-bio"
                rows={2}
                value={profileBio}
                onChange={(e) => setProfileBio(e.target.value)}
                placeholder="Tell viewers a little about yourself..."
                className="w-full p-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA] resize-none"
              />
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="text-xs text-[#FF2E54] bg-[#FF2E54]/10 border border-[#FF2E54]/25 rounded-xl px-3 py-2"
              >
                {errorMsg}
              </p>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onAuthSuccess('Welcome to Global Video!', {
                    redirectToFeed: true,
                  });
                  onClose();
                }}
                className="h-11 px-4 rounded-xl bg-[#181B22] hover:bg-[#222630] border border-white/10 text-xs font-medium text-white/75"
              >
                Skip
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 h-11 rounded-xl bg-gradient-to-r from-[#FF0050] to-[#FF2E54] hover:opacity-95 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-opacity shadow-lg shadow-[#FF0050]/20"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{loading ? 'Saving profile...' : 'Save & Continue'}</span>
              </button>
            </div>
          </form>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-medium text-white/75 mb-1"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-white/75 mb-1"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Your password"
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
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

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF0050] to-[#FF2E54] hover:opacity-95 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-opacity shadow-lg shadow-[#FF0050]/20"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Signing in...' : 'Log in'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}
