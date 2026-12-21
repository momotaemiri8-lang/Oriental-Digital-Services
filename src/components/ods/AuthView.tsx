import { SignupFlow } from './SignupFlow';
import { PasswordField } from './AuthFields';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { mediaUrl } from '../../assets/media';
import { apiRequest, setAuthToken } from '../../services/apiClient';
import type { AppRoute, PublicUser, SiteConfig } from '../../types';

interface AuthViewProps {
  siteConfig: SiteConfig;
  adminClaimed: boolean;
  adminSetupCodeRequired: boolean;
  initialMode?: 'login' | 'register' | 'reset';
  onAuthSuccess: (user: PublicUser, adminNowClaimed?: boolean) => void;
  onNavigate: (route: AppRoute) => void;
}

type AuthMode = 'login' | 'register' | 'claim-admin' | 'mfa' | 'forgot' | 'reset';

export function AuthView({
  siteConfig,
  adminClaimed,
  adminSetupCodeRequired,
  initialMode,
  onAuthSuccess,
  onNavigate,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode || 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [setupCode, setSetupCode] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [resetToken, setResetToken] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('reset') || '';
    } catch {
      return '';
    }
  });
  const [newPassword, setNewPassword] = useState('');
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const routeAfterAuth = (u: PublicUser) => {
    onNavigate(u.role === 'admin' ? 'admin' : u.role === 'staff' ? 'staff' : 'dashboard');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfoMsg(null);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{
          token?: string;
          user?: PublicUser;
          mfaRequired?: boolean;
          challengeToken?: string;
        }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        if (res.mfaRequired && res.challengeToken) {
          setChallengeToken(res.challengeToken);
          setMode('mfa');
          setMfaCode('');
          return;
        }
        if (res.token && res.user) {
          setAuthToken(res.token);
          onAuthSuccess(res.user);
          routeAfterAuth(res.user);
        }
      } else if (mode === 'mfa') {
        const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/mfa/challenge', {
          method: 'POST',
          body: JSON.stringify({ challengeToken, code: mfaCode }),
        });
        setAuthToken(res.token);
        onAuthSuccess(res.user);
        routeAfterAuth(res.user);
      } else if (mode === 'claim-admin') {
        const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/claim-admin', {
          method: 'POST',
          body: JSON.stringify({ name, email, phone, password, setupCode }),
        });
        setAuthToken(res.token);
        onAuthSuccess(res.user, true);
        onNavigate('admin');
      } else if (mode === 'forgot') {
        const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setInfoMsg(res.message);
      } else if (mode === 'reset') {
        await apiRequest('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken, newPassword }),
        });
        setInfoMsg('Password reset successfully. Please sign in with your new password.');
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none';

  if ((mode as string) === 'register') {
    return (
      <SignupFlow
        onAuthSuccess={onAuthSuccess}
        onNavigate={onNavigate}
        onSwitchToLogin={() => setMode('login')}
      />
    );
  }

  return (
    <div className="mx-auto grid min-h-[78vh] max-w-[1280px] items-center gap-12 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:px-12">
      <div className="lg:col-span-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
          {siteConfig.slogan}
        </p>
        <h1 className="mt-4 font-display text-[clamp(2.4rem,4.5vw,3.8rem)] font-normal leading-[1.06] text-white">
          Your private workspace for orders, drafts &amp; <span className="italic">revisions</span>.
        </h1>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#A3A3A3]">
          Sign in to monitor graphic design proofs, photo edits, saved PDF documents, payment confirmations, and assisted flight requests. Sessions are protected server-side with optional two-factor authentication.
        </p>

        <div className="mt-8 hidden overflow-hidden border border-[#2A2A2A] bg-[#121212] p-2.5 lg:block lg:max-w-md">
          <img
            src={mediaUrl('obPrintStationery')}
            alt="Oriental Digital Services minimalist stationery layout"
            className="aspect-[16/9] w-full object-cover"
          />
        </div>

        {!adminClaimed && (
          <div className="mt-8 border border-[#D4AF37]/40 bg-[#1C1608] p-5 text-xs text-[#F5D76E]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F5D76E]" />
              <div>
                <p className="font-semibold text-white">First-run owner setup available</p>
                <p className="mt-1 leading-relaxed">
                  No Super Admin account has been claimed yet. Select <strong>Admin setup</strong> to create the protected administrator account for this platform.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-6">
        <div className="border border-[#2A2A2A] bg-[#121212] p-7 sm:p-10">
          <div className="flex flex-wrap gap-5 border-b border-[#2A2A2A]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfoMsg(null);
              }}
              className={`whitespace-nowrap border-b-2 pb-3 text-xs font-medium uppercase tracking-[0.12em] transition ${
                mode === 'login' || mode === 'mfa'
                  ? 'border-[#D4AF37]/60 text-white'
                  : 'border-transparent text-[#A3A3A3] hover:text-white'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setInfoMsg(null);
              }}
              className={`whitespace-nowrap border-b-2 pb-3 text-xs font-medium uppercase tracking-[0.12em] transition ${
                mode === 'register'
                  ? 'border-[#D4AF37]/60 text-white'
                  : 'border-transparent text-[#A3A3A3] hover:text-white'
              }`}
            >
              Create account
            </button>
            {!adminClaimed && (
              <button
                type="button"
                onClick={() => {
                  setMode('claim-admin');
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`whitespace-nowrap border-b-2 pb-3 text-xs font-medium uppercase tracking-[0.12em] transition ${
                  mode === 'claim-admin'
                    ? 'border-[#D4AF37]/60 text-white'
                    : 'border-transparent text-[#F5D76E] hover:text-white'
                }`}
              >
                Admin setup
              </button>
            )}
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-7 space-y-4">
            {mode === 'mfa' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium text-white">
                  <KeyRound className="h-4 w-4" />
                  Two-factor verification required
                </div>
                <p className="text-xs text-[#A3A3A3]">
                  Enter the 6-digit code from your authenticator app or an unused recovery code.
                </p>
                <input
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  autoComplete="one-time-code" placeholder="123456 or ABCD-EF12"
                  className={`${inputClass} font-mono`}
                />
              </div>
            )}

            {(mode === 'register' || mode === 'claim-admin') && (
              <>
                <div>
                  <label
                    htmlFor="auth-name"
                    className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="auth-phone"
                    className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]"
                  >
                    Phone / WhatsApp
                  </label>
                  <input
                    id="auth-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+234..."
                    className={inputClass}
                  />
                </div>
              </>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'claim-admin' || mode === 'forgot') && (
              <div>
                <label
                  htmlFor="auth-email"
                  className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                />
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'claim-admin') && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]"
                >
                  Password
                </label>
                <PasswordField id="auth-password" value={password} onChange={setPassword} required minLength={mode === 'login' ? 1 : mode === 'claim-admin' ? 10 : 8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
              </div>
            )}

            {mode === 'claim-admin' && adminSetupCodeRequired && (
              <div>
                <label
                  htmlFor="auth-code"
                  className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]"
                >
                  Admin Setup Code
                </label>
                <input
                  id="auth-code"
                  type="password"
                  required
                  value={setupCode}
                  onChange={(e) => setSetupCode(e.target.value)}
                  className={inputClass}
                />
              </div>
            )}

            {mode === 'reset' && (
              <>
                <div>
                  <label
                    htmlFor="reset-token"
                    className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]"
                  >
                    Reset Token
                  </label>
                  <input
                    id="reset-token"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    className={`${inputClass} font-mono text-xs`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="reset-pass"
                    className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]"
                  >
                    New Password (min 8 chars)
                  </label>
                  <input
                    id="reset-pass"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </>
            )}

            {error && (
              <p role="alert" className="border border-rose-500/40 bg-[#220D10] px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </p>
            )}
            {infoMsg && (
              <p className="border border-emerald-500/35 bg-[#0A1F14] px-3.5 py-2.5 text-xs text-emerald-300">
                {infoMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full border border-[#FACC15] bg-[#FACC15] py-3 text-xs font-medium uppercase tracking-[0.12em] text-[#0A0A0A] transition hover:bg-[#FDE047] hover:border-[#FDE047] hover:text-[#0A0A0A] disabled:opacity-45"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign in'
                  : mode === 'mfa'
                    ? 'Verify & Sign in'
                    : mode === 'register'
                      ? 'Create customer account'
                      : mode === 'claim-admin'
                        ? 'Claim Super Admin account'
                        : mode === 'forgot'
                          ? 'Request password reset'
                          : 'Set new password'}
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                    setInfoMsg(null);
                  }}
                  className="text-[#A3A3A3] underline underline-offset-4 hover:text-white"
                >
                  Forgot password?
                </button>
              )}
              {(mode === 'forgot' || mode === 'reset' || mode === 'mfa') && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setInfoMsg(null);
                  }}
                  className="text-[#A3A3A3] underline underline-offset-4 hover:text-white"
                >
                  Back to sign in
                </button>
              )}
              {mode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setError(null);
                    setInfoMsg(null);
                  }}
                  className="text-[#A3A3A3] underline underline-offset-4 hover:text-white"
                >
                  Have a reset token?
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
