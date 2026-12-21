import { ArrowLeft, Check, RefreshCw, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiRequest, setAuthToken } from '../../services/apiClient';
import type { AppRoute, PublicUser } from '../../types';
import { OtpInput, PasswordField, fieldClass } from './AuthFields';

type Step = 'details' | 'puzzle' | 'code';
type Shape = 'circle' | 'square' | 'triangle' | 'diamond' | 'star' | 'hexagon';
type Colour = 'gold' | 'ivory' | 'slate' | 'emerald' | 'rose' | 'sky';

interface Tile {
  index: number;
  shape: Shape;
  colour: Colour;
}
interface Puzzle {
  challengeId: string;
  prompt: string;
  tiles: Tile[];
}
interface StartResponse {
  pendingId: string;
  expiresInSeconds: number;
  resendInSeconds: number;
}

interface SignupFlowProps {
  onAuthSuccess: (user: PublicUser) => void;
  onNavigate: (route: AppRoute) => void;
  onSwitchToLogin: () => void;
}

const COLOUR_HEX: Record<Colour, string> = {
  gold: '#D4AF37',
  ivory: '#F5F5DC',
  slate: '#94A3B8',
  emerald: '#10B981',
  rose: '#F43F5E',
  sky: '#38BDF8',
};

function points(list: Array<[number, number]>): string {
  return list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

function regular(sides: number, radius: number): Array<[number, number]> {
  return Array.from({ length: sides }, (_, k) => {
    const a = -Math.PI / 2 + (2 * Math.PI * k) / sides;
    return [32 + radius * Math.cos(a), 32 + radius * Math.sin(a)] as [number, number];
  });
}

function star(): Array<[number, number]> {
  return Array.from({ length: 10 }, (_, k) => {
    const r = k % 2 === 0 ? 20 : 8;
    const a = -Math.PI / 2 + (Math.PI * k) / 5;
    return [32 + r * Math.cos(a), 32 + r * Math.sin(a)] as [number, number];
  });
}

function TileShape({ tile }: { tile: Tile }) {
  const fill = COLOUR_HEX[tile.colour];
  switch (tile.shape) {
    case 'circle':
      return <circle cx="32" cy="32" r="18" fill={fill} />;
    case 'square':
      return <rect x="15" y="15" width="34" height="34" rx="3" fill={fill} />;
    case 'triangle':
      return <polygon points={points([[32, 13], [50, 48], [14, 48]])} fill={fill} />;
    case 'diamond':
      return <polygon points={points([[32, 10], [52, 32], [32, 54], [12, 32]])} fill={fill} />;
    case 'star':
      return <polygon points={points(star())} fill={fill} />;
    case 'hexagon':
      return <polygon points={points(regular(6, 20))} fill={fill} />;
    default:
      return null;
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Include at least one letter and one number.';
  return null;
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

export function SignupFlow({ onAuthSuccess, onNavigate, onSwitchToLogin }: SignupFlowProps) {
  const [step, setStep] = useState<Step>('details');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [isResend, setIsResend] = useState(false);

  const [pendingId, setPendingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const maskedEmail = useMemo(() => {
    const [local, domain] = email.trim().split('@');
    return local && domain ? `${local.slice(0, 2)}•••@${domain}` : 'your email';
  }, [email]);

  const loadPuzzle = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await apiRequest<Puzzle>('/api/auth/puzzle');
      setPuzzle(next);
      setSelected([]);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const submitDetails = (e: FormEvent) => {
    e.preventDefault();
    const problems: Record<string, string> = {};
    if (name.trim().length < 2) problems.name = 'Enter your full name.';
    if (!EMAIL_PATTERN.test(email.trim())) problems.email = 'Enter a valid email address.';
    const pw = passwordProblem(password);
    if (pw) problems.password = pw;
    if (confirm !== password) problems.confirm = 'Passwords do not match.';
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0) return;
    setError(null);
    setIsResend(false);
    setStep('puzzle');
    void loadPuzzle();
  };

  const toggleTile = (index: number) =>
    setSelected((current) =>
      current.includes(index) ? current.filter((i) => i !== index) : [...current, index]
    );

  const submitPuzzle = async () => {
    if (!puzzle || selected.length === 0) {
      setError('Select the matching tiles to continue.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (isResend && pendingId) {
        const res = await apiRequest<StartResponse>('/api/auth/signup/resend', {
          method: 'POST',
          body: JSON.stringify({ pendingId, challengeId: puzzle.challengeId, selected }),
        });
        setCooldown(res.resendInSeconds);
        setInfo('A new code has been sent.');
      } else {
        const res = await apiRequest<StartResponse>('/api/auth/signup/start', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            password,
            challengeId: puzzle.challengeId,
            selected,
          }),
        });
        setPendingId(res.pendingId);
        setCooldown(res.resendInSeconds);
        setInfo(`We sent a 6-digit code to ${maskedEmail}.`);
      }
      setIsResend(false);
      setCode('');
      setStep('code');
    } catch (err) {
      setError(messageOf(err));
      await loadPuzzle();
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingId || code.length !== 6) {
      setError('Enter the 6-digit code.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/signup/verify', {
        method: 'POST',
        body: JSON.stringify({ pendingId, code }),
      });
      setAuthToken(res.token);
      onAuthSuccess(res.user);
      onNavigate('dashboard');
    } catch (err) {
      setError(messageOf(err));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const requestNewCode = () => {
    setIsResend(true);
    setInfo(null);
    setError(null);
    setStep('puzzle');
    void loadPuzzle();
  };

  const stepIndex = step === 'details' ? 0 : step === 'puzzle' ? 1 : 2;
  const stepLabels = ['Details', 'Verify you are human', 'Confirm email'];

  return (
    <div className="mx-auto w-full max-w-md">
      <ol className="mb-8 flex items-center gap-2" aria-label="Sign-up progress">
        {stepLabels.map((label, i) => (
          <li key={label} className="flex flex-1 items-center gap-2">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] ${
                i < stepIndex
                  ? 'bg-[#FACC15] text-[#0A0A0A]'
                  : i === stepIndex
                    ? 'border border-[#FACC15] text-[#FACC15]'
                    : 'border border-[#2A2A2A] text-[#5C5C5C]'
              }`}
              aria-current={i === stepIndex ? 'step' : undefined}
            >
              {i < stepIndex ? <Check className="h-3 w-3" aria-hidden="true" /> : i + 1}
            </span>
            <span className={`hidden text-[11px] uppercase tracking-[0.1em] sm:block ${i === stepIndex ? 'text-white' : 'text-[#5C5C5C]'}`}>
              {label}
            </span>
          </li>
        ))}
      </ol>

      {error && (
        <div role="alert" className="mb-5 border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {info && !error && (
        <div role="status" className="mb-5 border border-[#D4AF37]/30 bg-[#1C1608] px-4 py-3 text-xs text-[#F5D76E]">
          {info}
        </div>
      )}

      {step === 'details' && (
        <form onSubmit={submitDetails} className="space-y-5" noValidate>
          <div>
            <h2 className="font-display text-2xl text-white">Create your account</h2>
            <p className="mt-1 text-sm text-[#A3A3A3]">Takes under a minute. We verify every new account.</p>
          </div>
          <Field id="signup-name" label="Full name" error={fieldErrors.name}>
            <input id="signup-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={fieldClass} aria-invalid={Boolean(fieldErrors.name) || undefined} />
          </Field>
          <Field id="signup-email" label="Email address" error={fieldErrors.email}>
            <input id="signup-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={fieldClass} aria-invalid={Boolean(fieldErrors.email) || undefined} />
          </Field>
          <Field id="signup-phone" label="Phone (optional)">
            <input id="signup-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" className={fieldClass} />
          </Field>
          <Field id="signup-password" label="Password" error={fieldErrors.password} hint="At least 8 characters, with a letter and a number.">
            <PasswordField id="signup-password" value={password} onChange={setPassword} autoComplete="new-password" showStrength invalid={Boolean(fieldErrors.password)} />
          </Field>
          <Field id="signup-confirm" label="Confirm password" error={fieldErrors.confirm}>
            <PasswordField id="signup-confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" invalid={Boolean(fieldErrors.confirm)} />
          </Field>
          <PrimaryButton busy={busy}>Continue</PrimaryButton>
          <p className="text-center text-xs text-[#A3A3A3]">
            Already registered?{' '}
            <button type="button" onClick={onSwitchToLogin} className="font-semibold text-[#F5D76E] hover:text-white">
              Sign in
            </button>
          </p>
        </form>
      )}

      {step === 'puzzle' && (
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-2xl text-white">Quick verification</h2>
            <p className="mt-1 text-sm text-[#A3A3A3]">{puzzle ? puzzle.prompt + '. Tap every matching tile.' : 'Loading a new puzzle…'}</p>
          </div>
          {puzzle && (
            <div className="grid grid-cols-3 gap-3" role="group" aria-label="Verification puzzle">
              {puzzle.tiles.map((tile) => {
                const on = selected.includes(tile.index);
                return (
                  <button
                    key={tile.index}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${tile.colour} ${tile.shape}`}
                    onClick={() => toggleTile(tile.index)}
                    disabled={busy}
                    className={`flex aspect-square items-center justify-center border transition ${
                      on ? 'border-[#FACC15] bg-[#1C1608]' : 'border-[#2A2A2A] bg-[#0A0A0A] hover:border-[#D4AF37]/50'
                    }`}
                  >
                    <svg viewBox="0 0 64 64" className="h-3/5 w-3/5" aria-hidden="true">
                      <TileShape tile={tile} />
                    </svg>
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => (isResend ? setStep('code') : setStep('details'))}
              className="inline-flex min-h-[44px] items-center gap-2 text-xs text-[#A3A3A3] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {isResend ? 'Back' : 'Edit details'}
            </button>
            <button
              type="button"
              onClick={() => void loadPuzzle()}
              disabled={busy}
              className="inline-flex min-h-[44px] items-center gap-2 text-xs text-[#A3A3A3] hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              New puzzle
            </button>
          </div>
          <PrimaryButton busy={busy} onClick={() => void submitPuzzle()} type="button" disabled={!puzzle}>
            {isResend ? 'Send new code' : 'Verify and send code'}
          </PrimaryButton>
        </div>
      )}

      {step === 'code' && (
        <form onSubmit={submitCode} className="space-y-6">
          <div>
            <h2 className="font-display text-2xl text-white">Enter your code</h2>
            <p className="mt-1 text-sm text-[#A3A3A3]">Check {maskedEmail} for a 6-digit code. It expires in 10 minutes.</p>
          </div>
          <OtpInput value={code} onChange={setCode} disabled={busy} autoFocus />
          <PrimaryButton busy={busy} disabled={code.length !== 6}>
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Create account
          </PrimaryButton>
          <div className="flex items-center justify-between text-xs">
            <button type="button" onClick={() => setStep('details')} className="min-h-[44px] text-[#A3A3A3] hover:text-white">
              Change details
            </button>
            <button
              type="button"
              onClick={requestNewCode}
              disabled={cooldown > 0 || busy}
              className="min-h-[44px] font-semibold text-[#F5D76E] hover:text-white disabled:text-[#5C5C5C]"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-[11px] text-[#5C5C5C]">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1.5 text-[11px] text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}

function PrimaryButton({
  children,
  busy,
  disabled,
  onClick,
  type = 'submit',
}: {
  children: React.ReactNode;
  busy?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  type?: 'submit' | 'button';
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy || disabled}
      className="flex min-h-[48px] w-full items-center justify-center gap-2 bg-[#FACC15] px-6 font-mono text-[12px] font-bold uppercase tracking-[0.12em] text-[#0A0A0A] transition hover:bg-[#FDE047] disabled:cursor-not-allowed disabled:opacity-50"
    >
      {busy ? 'Please wait…' : children}
    </button>
  );
}
