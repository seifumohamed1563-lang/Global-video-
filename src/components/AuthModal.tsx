import { useEffect, useState } from 'react';
import {
  Loader2,
  Lock,
  Mail,
  Phone,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { ALL_COUNTRIES, POPULAR_DIAL_CODES } from '../data/countries';
import { supabase } from '../lib/supabase';
import { registerQuickLocalProfile } from '../services/guestSession';
import { ensureUserProfile } from '../services/supabaseService';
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

function generateInstantPassword(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `Gv!${rand.replace(/-/g, '').slice(0, 18)}`;
}

function normalizeE164Phone(dialCode: string, localNumber: string): string {
  const trimmed = localNumber.trim();
  if (trimmed.startsWith('+')) {
    return `+${trimmed.slice(1).replace(/\D/g, '')}`;
  }
  const cleanDial = dialCode.replace(/[^\d+]/g, '');
  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return `${cleanDial.startsWith('+') ? cleanDial : `+${cleanDial}`}${digits}`;
}

function looksLikePhoneInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('@')) return false;
  return /^[+\d][\d\s()-]{2,}$/.test(trimmed);
}

function formatReadableAuthError(raw: string): string {
  const msg = raw.trim();
  if (/invalid login credentials/i.test(msg)) {
    return 'Incorrect email or password. Please try again.';
  }
  if (/user already registered|already exists/i.test(msg)) {
    return 'An account with this email already exists. Switch to Log in.';
  }
  if (/provider is not enabled|unsupported provider/i.test(msg)) {
    return 'Google sign-in needs to be enabled in your Supabase Auth Providers, or use Quick Sign Up below.';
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

  // Ultra-easy 1-step Sign Up: only Name/Username + Email or Phone
  const [nameOrUsername, setNameOrUsername] = useState('');
  const [contactInput, setContactInput] = useState('');
  const [dialCode, setDialCode] = useState('+251');

  // Returning Log in fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setLoading(false);
      setGoogleLoading(false);
    } else {
      setMode(initialMode);
    }
  }, [open, initialMode]);

  if (!open) return null;

  const isPhoneMode = looksLikePhoneInput(contactInput);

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
      setErrorMsg('Could not start Google sign-in. Please try Quick Sign Up below.');
      setGoogleLoading(false);
    }
  };

  const handleQuickSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const rawName = nameOrUsername.trim();
    if (rawName.length < 2) {
      setErrorMsg('Enter your name or @username (at least 2 characters).');
      return;
    }

    const displayName = rawName.startsWith('@')
      ? rawName.slice(1)
      : rawName;
    const cleanHandle = `@${
      displayName.toLowerCase().replace(/[^a-z0-9._]/g, '') ||
      `user${Date.now().toString().slice(-4)}`
    }`;

    const contact = contactInput.trim();
    if (!contact) {
      setErrorMsg('Enter your email address or phone number.');
      return;
    }

    setLoading(true);
    try {
      if (contact.includes('@')) {
        const email = contact.toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          setErrorMsg('Please enter a valid email address.');
          setLoading(false);
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password: generateInstantPassword(),
          options: {
            data: {
              full_name: displayName,
              display_name: displayName,
              handle: cleanHandle,
            },
          },
        });

        if (error) {
          if (/already registered|already exists/i.test(error.message)) {
            setErrorMsg(
              'This email already has an account. Switch to Log in or continue with Google.'
            );
            setLoading(false);
            return;
          }
          // Non-blocking fallback so onboarding stays instant
        }

        if (data?.session && data.user) {
          await ensureUserProfile(data.user);
          onAuthSuccess(`Welcome, ${displayName}! Your account is ready.`, {
            redirectToFeed: true,
          });
          onClose();
          return;
        }

        // Instant local + anonymous activation with zero slow OTP barrier
        const quickProfile = registerQuickLocalProfile({
          displayName,
          handle: cleanHandle,
          email,
        });
        await supabase.auth
          .signInAnonymously({
            options: {
              data: {
                full_name: displayName,
                display_name: displayName,
                handle: cleanHandle,
              },
            },
          })
          .catch(() => {});

        onAuthSuccess(`Welcome, ${displayName}! Profile & activity linked.`, {
          redirectToFeed: true,
          localProfile: quickProfile,
        });
        onClose();
        return;
      }

      // Phone quick sign-up (instant, no OTP delay)
      const e164Phone = normalizeE164Phone(dialCode, contact);
      if (!/^\+\d{7,15}$/.test(e164Phone)) {
        setErrorMsg('Please enter a valid email address or mobile number.');
        setLoading(false);
        return;
      }

      const quickProfile = registerQuickLocalProfile({
        displayName,
        handle: cleanHandle,
        phone: e164Phone,
      });

      await supabase.auth
        .signInAnonymously({
          options: {
            data: {
              full_name: displayName,
              display_name: displayName,
              handle: cleanHandle,
              phone: e164Phone,
            },
          },
        })
        .catch(() => {});

      onAuthSuccess(`Welcome, ${displayName}! Profile & activity linked.`, {
        redirectToFeed: true,
        localProfile: quickProfile,
      });
      onClose();
    } catch {
      setErrorMsg('Network error. Please try again.');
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
      aria-label={mode === 'signup' ? 'Instant Sign Up' : 'Log in'}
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
              {mode === 'signup' ? 'Join Global Video' : 'Log in'}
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

        {reasonMessage && (
          <p className="mb-4 text-xs text-white/80 bg-[#161820] border border-white/10 rounded-xl px-3.5 py-2.5">
            {reasonMessage}
          </p>
        )}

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
          <span>or 1-step instant sign up</span>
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
            Quick Sign Up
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

        {mode === 'signup' ? (
          <form onSubmit={handleQuickSignUp} className="space-y-3.5">
            <div>
              <label
                htmlFor="quick-name"
                className="block text-xs font-medium text-white/75 mb-1"
              >
                Name or @Username
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="quick-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={nameOrUsername}
                  onChange={(e) => setNameOrUsername(e.target.value)}
                  placeholder="Abebe Bikila or @abebe"
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="quick-contact"
                className="block text-xs font-medium text-white/75 mb-1"
              >
                Email or Phone
              </label>
              <div className="flex gap-2">
                {isPhoneMode && !contactInput.trim().startsWith('+') && (
                  <select
                    aria-label="Country dial code"
                    value={dialCode}
                    onChange={(e) => setDialCode(e.target.value)}
                    className="w-[104px] shrink-0 h-11 px-2 rounded-xl bg-black border border-white/15 text-xs font-semibold text-white focus:outline-none focus:border-[#00F2EA]"
                  >
                    <optgroup label="Popular" className="bg-[#0D0F14] text-white">
                      {POPULAR_DIAL_CODES.map((c) => (
                        <option
                          key={`qpop-${c.code}`}
                          value={c.dialCode}
                          className="bg-[#0D0F14] text-white"
                        >
                          {c.flag} {c.dialCode}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="All" className="bg-[#0D0F14] text-white">
                      {ALL_COUNTRIES.map((c) => (
                        <option
                          key={`qall-${c.code}`}
                          value={c.dialCode}
                          className="bg-[#0D0F14] text-white"
                        >
                          {c.flag} {c.dialCode} {c.code}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                )}
                <div className="relative flex-1 min-w-0">
                  {isPhoneMode ? (
                    <Phone className="w-4 h-4 text-[#00F2EA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  ) : (
                    <Mail className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  )}
                  <input
                    id="quick-contact"
                    type="text"
                    required
                    autoComplete="email"
                    value={contactInput}
                    onChange={(e) => setContactInput(e.target.value)}
                    placeholder="you@example.com or +251 911 234 567"
                    className="w-full h-11 pl-9 pr-3 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#00F2EA]"
                  />
                </div>
              </div>
              <p className="mt-1.5 text-[11px] text-white/50">
                Your guest likes and uploaded videos automatically stay linked.
              </p>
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
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{loading ? 'Creating profile...' : 'Continue Instantly'}</span>
            </button>
          </form>
        ) : (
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
