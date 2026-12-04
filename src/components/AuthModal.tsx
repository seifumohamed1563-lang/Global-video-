import { useState } from 'react';
import { Loader2, Lock, Mail, User as UserIcon, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'signup';
  reasonMessage?: string | null;
  onClose: () => void;
  onAuthSuccess: (message: string) => void;
}

export function AuthModal({
  open,
  initialMode = 'login',
  reasonMessage,
  onClose,
  onAuthSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg('Please enter your email and password.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        onAuthSuccess('Signed in to global video');
        onClose();
      } else {
        const cleanDisplay =
          displayName.trim() || email.trim().split('@')[0] || 'Creator';
        const cleanHandle =
          '@' +
          (handle.trim() || cleanDisplay)
            .replace(/^@/, '')
            .toLowerCase()
            .replace(/[^a-z0-9._]/g, '');

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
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
          onAuthSuccess('Account created and signed in');
          onClose();
        } else {
          setInfoMsg(
            'Account created! Check your email inbox to confirm your address, then log in.'
          );
          setMode('login');
        }
      }
    } catch {
      setErrorMsg('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'login' ? 'Log in' : 'Create account'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#111318] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white shadow-2xl"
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
              {mode === 'login' ? 'Log in to Global Video' : 'Create your account'}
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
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
      </div>
    </div>
  );
}
